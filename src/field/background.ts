import { allowedPage, captureUrl } from './url';
import { Ledger } from './ledger';

export const MAX_HTML_BYTES = 1_000_000;
const CONTENT_FILE = 'content/index.js';
const FETCH_TIMEOUT_MS = 12_000;
type Reply = { ok: true; [key: string]: unknown } | { ok: false; error: string };

function safeUrl(value: unknown): value is string {
  return typeof value === 'string' && allowedPage(value);
}
function permissionPattern(origin: string): string {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}
function normalTab(tab: chrome.tabs.Tab): boolean {
  return tab.id !== undefined && tab.id >= 0 && !tab.incognito && safeUrl(tab.url);
}
function errorText(error: unknown): string { return error instanceof Error ? error.message : 'Opération indisponible.'; }

// Only these locally constructed failures may expose their fixed wording.
class FetchFailure extends Error {}
const tooLarge = 'La réponse dépasse la limite de 1 000 000 octets ; aucune mesure extraite.';

async function boundedHtml(response: Response): Promise<string> {
  if (!response.ok) throw new FetchFailure(`Réponse HTTP ${response.status} non OK ; aucune mesure extraite.`);
  const type = response.headers.get('content-type') || '';
  if (!/^text\/html(?:\s*;|\s*$)/i.test(type)) throw new FetchFailure('Le type de la réponse n’est pas HTML ; aucune mesure extraite.');
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(type)?.[1]?.toLowerCase();
  if (charset && !['utf-8', 'utf8', 'us-ascii'].includes(charset)) throw new FetchFailure('L’encodage de la réponse n’est pas pris en charge ; aucune mesure extraite.');
  const declared = response.headers.get('content-length');
  if (declared && !/^\d+$/.test(declared)) throw new FetchFailure('La taille annoncée de la réponse est invalide ; aucune mesure extraite.');
  if (declared && Number(declared) > MAX_HTML_BYTES) throw new FetchFailure(tooLarge);
  if (!response.body) throw new FetchFailure('La réponse est vide ; aucune mesure extraite.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let html = '';
  const decode = (chunk?: Uint8Array) => {
    try { return decoder.decode(chunk, { stream: chunk !== undefined }); }
    catch { throw new FetchFailure('La réponse contient du texte UTF-8 invalide ; aucune mesure extraite.'); }
  };
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_HTML_BYTES) throw new FetchFailure(tooLarge);
      html += decode(chunk.value);
    }
    html += decode();
    if (!bytes) throw new FetchFailure('La réponse est vide ; aucune mesure extraite.');
    return html;
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally { reader.releaseLock(); }
}

export function createFieldWorker(api: typeof chrome, ledger: Ledger, request: typeof fetch = globalThis.fetch) {
  let controls: Promise<unknown> = Promise.resolve();
  let generation = 0;
  const inFlight = new Set<AbortController>();
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = controls.then(operation);
    controls = result.catch(() => undefined);
    return result;
  }
  function privileged(sender: chrome.runtime.MessageSender): boolean {
    if (sender.id !== api.runtime.id || sender.tab?.incognito) return false;
    const prefix = api.runtime.getURL('');
    return !!sender.url?.startsWith(prefix) && (!sender.origin || `${sender.origin}/` === prefix);
  }
  async function granted(origin: string): Promise<boolean> {
    return api.permissions.contains({ origins: [permissionPattern(origin)] });
  }
  async function registered(origin: string): Promise<boolean> {
    return (await ledger.origins()).includes(origin) && await granted(origin);
  }
  async function reconcileNow(): Promise<void> {
    const origins = await ledger.origins();
    const allowed: string[] = [];
    for (const origin of origins) if (safeUrl(`${origin}/`) && await granted(origin)) allowed.push(origin);
    await ledger.retainOrigins(allowed);
    const scripts = await api.scripting.getRegisteredContentScripts();
    const wanted = allowed.map(origin => ({
      id: `pt_${Array.from(new TextEncoder().encode(origin), b => b.toString(16).padStart(2, '0')).join('')}`,
      matches: [`${origin}/*`], js: [CONTENT_FILE], allFrames: false,
      persistAcrossSessions: true, runAt: 'document_idle' as const, world: 'ISOLATED' as const,
    }));
    const stale = scripts.filter(s => s.id.startsWith('pt_') && !wanted.some(w => w.id === s.id)).map(s => s.id);
    if (stale.length) await api.scripting.unregisterContentScripts({ ids: stale });
    for (const script of wanted) {
      if (scripts.some(s => s.id === script.id)) await api.scripting.updateContentScripts([script]);
      else await api.scripting.registerContentScripts([script]);
    }
  }
  async function enable(tabId: number, expectedUrl?: string): Promise<void> {
    const tab = await api.tabs.get(tabId);
    if (!normalTab(tab) || !tab.active || (expectedUrl && captureUrl(tab.url!) !== expectedUrl)) throw new Error('Onglet modifié, inactif, privé ou exclu.');
    const origin = new URL(tab.url!).origin;
    if (!await granted(origin)) throw new Error('Permission de cette boutique non accordée.');
    await ledger.consent(origin);
    await reconcileNow();
    const current = await api.tabs.get(tabId);
    if (!normalTab(current) || !current.active || current.url !== tab.url || !await granted(origin)) throw new Error('Onglet modifié ou permission retirée.');
    // The content entry is idempotent: a navigation can race this immediate injection.
    await api.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: [CONTENT_FILE] });
  }
  async function completePending(): Promise<void> {
    const pending = await ledger.pendingActivation();
    if (!pending) return;
    if (Date.now() - pending.at > 120_000 || Date.now() < pending.at) { await ledger.prepare(null); return; }
    let tab: chrome.tabs.Tab;
    try { tab = await api.tabs.get(pending.tabId); } catch { await ledger.prepare(null); return; }
    if (!normalTab(tab) || !tab.active || captureUrl(tab.url!) !== pending.url || new URL(tab.url!).origin !== pending.origin) { await ledger.prepare(null); return; }
    if (!await granted(pending.origin)) return;
    await enable(pending.tabId, pending.url);
    await ledger.prepare(null);
  }
  async function capture(sender: chrome.runtime.MessageSender, measures: unknown): Promise<Reply> {
    if (sender.id !== api.runtime.id || sender.frameId !== 0 || !sender.tab || !normalTab(sender.tab)
      || sender.url !== sender.tab.url || (sender.documentLifecycle && sender.documentLifecycle !== 'active')) throw new Error('Capture non autorisée.');
    const url = captureUrl(sender.tab.url!)!;
    if (sender.origin && sender.origin !== new URL(url).origin) throw new Error('Origine de capture invalide.');
    // Chrome attests the sender context at send time. An engagement may already
    // have navigated this tab by the time the worker processes the message.
    if (!await registered(new URL(url).origin)) throw new Error('Page non consentie.');
    const record = await ledger.capture(url, measures);
    return { ok: true, id: record.id };
  }
  async function fetchRecord(id: string): Promise<Reply> {
    const row = await ledger.beginFetch(id);
    const started = generation;
    const controller = new AbortController();
    inFlight.add(controller);
    let httpStatus: number | undefined;
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      if (captureUrl(row.url) !== row.url || !await registered(new URL(row.url).origin) || controller.signal.aborted) throw new FetchFailure('Page exclue ou permission retirée ; aucune requête envoyée.');
      const response = await request(row.url, {
        method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store',
        referrer: '', referrerPolicy: 'no-referrer', headers: { Accept: 'text/html' }, signal: controller.signal,
      });
      if (response.status >= 100 && response.status <= 599) httpStatus = response.status;
      if (response.redirected || response.url !== row.url) throw new FetchFailure('La réponse ne correspond pas à la page exacte ; aucune mesure extraite.');
      const html = await boundedHtml(response);
      if (generation !== started || controller.signal.aborted || !await registered(new URL(row.url).origin)) throw new FetchFailure('Vérification interrompue ; aucun constat disponible.');
      await ledger.finishFetch(id, httpStatus);
      return { ok: true, html };
    } catch (error) {
      const reason = error instanceof FetchFailure ? error.message
        : controller.signal.aborted ? 'Vérification interrompue ; aucun constat disponible.'
        : 'Échec de la requête ; cause réseau inconnue.';
      controller.abort();
      // Never retain remote error text, headers or URLs from a rejected request.
      await ledger.failFetch(id, reason, httpStatus).catch(() => undefined); // A concurrent clear must stay empty.
      return { ok: false, error: reason };
    } finally { clearTimeout(timeout); inFlight.delete(controller); }
  }
  function interrupt(): void {
    generation++;
    for (const controller of inFlight) controller.abort();
  }
  async function handle(message: unknown, sender: chrome.runtime.MessageSender): Promise<Reply> {
    try {
      if (!message || typeof message !== 'object') throw new Error('Message invalide.');
      const msg = message as Record<string, unknown>;
      if (msg.type === 'PT_CAPTURE') return await serial(() => capture(sender, msg.measures));
      if (!privileged(sender)) throw new Error('Commande réservée aux pages de cette extension.');
      switch (msg.type) {
        case 'PT_PREPARE':
        case 'PT_ENABLE': {
          if (!Number.isInteger(msg.tabId) || (msg.tabId as number) < 0) throw new Error('Onglet invalide.');
          return await serial(async () => {
            if (msg.type === 'PT_ENABLE') await enable(msg.tabId as number);
            else {
              const tab = await api.tabs.get(msg.tabId as number);
              if (!normalTab(tab) || !tab.active) throw new Error('Onglet inactif, privé ou exclu.');
              await ledger.prepare({ tabId: msg.tabId as number, url: captureUrl(tab.url!)!, origin: new URL(tab.url!).origin, at: Date.now() });
              await completePending();
            }
            return { ok: true };
          });
        }
        case 'PT_LIST': return await serial(async () => {
          await reconcileNow();
          return { ok: true, records: await ledger.list(), origins: await ledger.origins() };
        });
        case 'PT_FETCH':
          if (typeof msg.id !== 'string') throw new Error('Promesse invalide.');
          return await fetchRecord(msg.id);
        case 'PT_CHECK': {
          if (typeof msg.id !== 'string') throw new Error('Promesse invalide.');
          const row = (await ledger.list()).find(r => r.id === msg.id);
          if (!row || !safeUrl(row.url) || !await registered(new URL(row.url).origin)) throw new Error('Promesse exclue ou permission retirée.');
          await ledger.check(msg.id, msg.measures);
          return { ok: true };
        }
        case 'PT_CLEAR': return await serial(async () => {
          interrupt();
          const pending = await ledger.pendingActivation();
          if (pending) await ledger.prepare(null);
          await ledger.clear();
          await reconcileNow();
          return { ok: true };
        });
        default: throw new Error('Commande inconnue.');
      }
    } catch (error) { return { ok: false, error: errorText(error) }; }
  }
  return {
    handle,
    reconcile: () => serial(reconcileNow),
    resume: () => serial(async () => { await reconcileNow(); await completePending(); }),
    permissionsAdded: () => serial(async () => { await completePending(); await reconcileNow(); }),
    permissionsRemoved: () => { interrupt(); return serial(async () => {
      if (await ledger.pendingActivation()) await ledger.prepare(null);
      await reconcileNow();
    }); },
  };
}

// Dedicated MV3 entry. No old background services or automatic network activity.
if (typeof chrome !== 'undefined' && chrome.runtime?.onInstalled) {
  const ledger = new Ledger(chrome.storage.local, Date.now, chrome.storage.session);
  const worker = createFieldWorker(chrome, ledger);
  const reportFailure = () => { /* Keep runtime errors out of browsing logs; commands return errors to the carnet. */ };
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    void worker.handle(message, sender).then(respond);
    return true;
  });
  chrome.permissions.onAdded.addListener(() => { void worker.permissionsAdded().catch(reportFailure); });
  chrome.permissions.onRemoved.addListener(() => { void worker.permissionsRemoved().catch(reportFailure); });
  chrome.runtime.onStartup.addListener(() => { void worker.resume().catch(reportFailure); });
  chrome.runtime.onInstalled.addListener(() => { void worker.resume().catch(reportFailure); });
  void worker.resume().catch(reportFailure);
}
