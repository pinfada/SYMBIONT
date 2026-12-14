/* Manual field probe; deliberately outside the automated suites.
 * Bilan: fiches publiques et mesures agrégées seulement. Copies et journaux
 * restent sous /tmp. The operator chooses the ZIP; no candidate is hardcoded.
 * No source URLs or browsing evidence belong in this repository.
 * Run only after the owner identifies the candidate archive:
 * node tests/field/merchant-probe.cjs --archive /absolute/candidate.zip \
 *   --sources /tmp/sources.json --out /tmp/unique-run
 * Needs an isolated X display: DISPLAY must equal FIELD_DISPLAY.
 * No extraction imports, capture messages or storage writes. Replay uses only the notebook button.
 */
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function stopMerchant(message) {
  const error = new Error(message);
  error.stopMerchant = true;
  return error;
}
function replayUrlFor(sourceUrl, visitedUrl, recordUrl) {
  let source, visited, record;
  try { source = new URL(sourceUrl); visited = new URL(visitedUrl); record = new URL(recordUrl); }
  catch { throw stopMerchant('URL de rejeu invalide : aucun clic.'); }
  if (record.origin !== source.origin || visited.origin !== source.origin
    || record.username || record.password || record.hash
    || recordUrl !== visitedUrl || visitedUrl.replace(/\/$/, '') !== sourceUrl.replace(/\/$/, ''))
    throw stopMerchant('URL du relevé non attestée par la fiche visitée : aucun clic de rejeu.');
  return recordUrl; // Keep exact bytes; never normalize the URL sent by the worker.
}
function assertIsolated(gate, isolation) {
  if (!isolation || gate.audit.errors?.length || gate.audit.pending.size || gate.audit.allowed.length !== isolation.allowedBeforeClick)
    throw stopMerchant('Invariant réseau violé après isolation : arrêt de la boutique sans passe de secours.');
}
function mayRunStatic(active) {
  return !active.stopMerchant && !active.initialRefusal && active.httpStatus === 200 && !!active.responseSha256;
}

function safeCanonicalRedirect(source, from, to, status) {
  return [301, 308].includes(status) && from === source && to !== source
    && new URL(to).origin === new URL(source).origin
    && to.replace(/\/$/, '') === source.replace(/\/$/, '');
}
function currentCopySource(source, active, jsDir) {
  return { ...source, url: active.finalUrl, copyDir: jsDir, sourceResponseSha256: active.responseSha256 };
}

function networkDecision(state, request) {
  if (state.phase !== 'loading' || request.method !== 'GET') return false;
  if (state.javascript && request.type !== 'document') return !/[?&](?:add-to-cart|action)=(?:\d+|add|checkout)|\/(?:checkout|commande|order|cart\/add)(?:[/?]|$)/i.test(request.url);
  if (request.type === 'document') return !state.documentUsed && request.url === state.source;
  return ['image', 'stylesheet', 'font'].includes(request.type)
    && (state.copy || new URL(request.url).origin === new URL(state.source).origin);
}
function validateSources(sources) {
  if (!Array.isArray(sources) || sources.length !== 10) throw Error('Dix boutiques distinctes requises.');
  const hosts = new Set();
  for (const source of sources) {
    const url = new URL(source.url);
    if (!source.name || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw Error('Fiche HTTPS publique, sans identifiant, paramètres ou fragment requise.');
    hosts.add(url.hostname.replace(/^www\./, ''));
  }
  if (hosts.size !== sources.length) throw Error('Une seule fiche par boutique.');
}
function safeZipEntries(entries) {
  return entries.every(name => name && !name.startsWith('/') && !name.includes('\\') && !name.split('/').includes('..'));
}
async function prepareProfile(profile) {
  await fs.mkdir(path.join(profile, 'Default'), { recursive: true });
  await fs.writeFile(path.join(profile, 'Default', 'Preferences'), JSON.stringify({
    profile: { default_content_setting_values: { notifications: 2, geolocation: 2 } },
  }));
}
async function installGate(context, source, copyDir, archiveDir, javascript = false) {
  const state = { phase: 'loading', source, documentUsed: false, javascript, copy: !!copyDir, replayUrl: null, canonicalTarget: null, canonicalRouted: false };
  const audit = { allowed: [], blocked: [], webSockets: 0, redirects: [], errors: [], pending: new Set() };
  const assetTasks = [];
  const assets = [];
  if (archiveDir) {
    await fs.mkdir(path.join(archiveDir, 'response-resources'));
    context.on('response', response => {
      const request = response.request();
      if (!['stylesheet', 'image', 'font'].includes(request.resourceType())) return;
      assetTasks.push((async () => {
        const entry = { url: response.url(), type: request.resourceType(), status: response.status(), contentType: response.headers()['content-type'] };
        try {
          const bytes = await response.body();
          entry.sha256 = sha(bytes);
          entry.file = 'response-resources/' + entry.sha256;
          await fs.writeFile(path.join(archiveDir, entry.file), bytes);
        } catch (error) { entry.error = error.message; }
        assets.push(entry);
      })());
    });
  }
  const resources = copyDir ? JSON.parse(await fs.readFile(path.join(copyDir, 'resources.json'), 'utf8')) : null;
  if (copyDir) await context.setOffline(true);
  // Disable execution before the initial document. Unlike profile preferences,
  // this survives Playwright's browser defaults; isolated-world handlers work.
  // Do not disable the extension's own subsequently opened notebook page.
  for (const page of context.pages()) {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setScriptExecutionDisabled', { value: !javascript });
    // Playwright automatically follows redirects without invoking route again.
    // Inspect the document response before Chromium can follow its Location.
    session.on('Fetch.requestPaused', async event => {
      try {
        const status = event.responseStatusCode;
        let blocked = false;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = event.responseHeaders?.find(h => h.name.toLowerCase() === 'location')?.value;
          const to = location ? new URL(location, event.request.url).href : null;
          const allowed = state.phase === 'loading' && !state.canonicalTarget && to
            && safeCanonicalRedirect(source, event.request.url, to, status);
          audit.redirects.push({ from: event.request.url, to, status, allowed: !!allowed });
          if (allowed) state.canonicalTarget = to;
          else { blocked = true; audit.errors.push('Redirection non canonique arrêtée avant suivi.'); }
        }
        await session.send(blocked ? 'Fetch.failRequest' : 'Fetch.continueRequest', {
          requestId: event.requestId, ...(blocked ? { errorReason: 'BlockedByClient' } : {}),
        });
      } catch (error) { audit.errors.push(error.message); }
    });
    await session.send('Fetch.enable', { patterns: [{ resourceType: 'Document', requestStage: 'Response' }] });
    // Keep the session attached: detaching can restore emulation defaults.
  }
  context.on('request', request => audit.pending.add(request));
  context.on('requestfinished', request => audit.pending.delete(request));
  context.on('requestfailed', request => audit.pending.delete(request));
  context.on('page', page => page.on('websocket', () => audit.webSockets++));
  for (const page of context.pages()) page.on('websocket', () => audit.webSockets++);
  await context.routeWebSocket('**/*', socket => { audit.webSockets++; socket.close(); });
  await context.route('**/*', async route => {
    const request = route.request();
    const item = { url: request.url(), method: request.method(), type: request.resourceType(), at: new Date().toISOString() };
    if (!/^https?:/.test(item.url)) return route.continue();
    if (state.phase === 'replay' && request.serviceWorker() && item.url === state.replayUrl && item.method === 'GET') return route.continue();
    const canonicalRedirect = state.phase === 'loading' && !state.canonicalRouted
      && item.type === 'document' && item.method === 'GET' && item.url === state.canonicalTarget
      && request.redirectedFrom()?.url() === source;
    if (canonicalRedirect) state.canonicalRouted = true;
    if (canonicalRedirect || networkDecision(state, item)) {
      if (item.type === 'document') state.documentUsed = true;
      if (copyDir) {
        const resource = item.type === 'document' ? { file: 'received.html', type: 'text/html; charset=utf-8' } : resources[item.url];
        if (!resource) { audit.blocked.push({ ...item, reason: 'Resource absent from original capture' }); return route.abort('blockedbyclient'); }
        const file = path.resolve(copyDir, resource.file);
        if (!file.startsWith(path.resolve(copyDir) + path.sep)) throw Error('Ressource hors copie.');
        audit.allowed.push({ ...item, transport: 'local-original-copy' });
        return route.fulfill({ status: 200, contentType: resource.type, body: await fs.readFile(file) });
      }
      audit.allowed.push(item);
      await route.continue();
    } else {
      audit.blocked.push(item);
      await route.abort('blockedbyclient');
    }
  });
  return {
    audit,
    async onlineForWorker(recordUrl) {
      if (state.phase !== 'closed' || state.replayUrl) throw stopMerchant('Ouverture réseau de rejeu déjà utilisée ou non isolée.');
      if (new URL(recordUrl).origin !== new URL(source).origin) throw stopMerchant('Origine de rejeu différente.');
      state.replayUrl = recordUrl; state.phase = 'replay'; await context.setOffline(false);
    },
    async saveResources() {
      await Promise.all(assetTasks);
      if (archiveDir) {
        await fs.writeFile(path.join(archiveDir, 'response-resources.json'), JSON.stringify(assets, null, 2));
        const map = Object.fromEntries(assets.filter(a => a.file && a.status === 200).map(a => [a.url, { file: a.file, sha256: a.sha256, type: a.contentType }]));
        await fs.writeFile(path.join(archiveDir, 'resources.json'), JSON.stringify(map, null, 2));
      }
      return assets;
    },
    async freeze(page) {
      state.phase = 'closed';
      await context.setOffline(true);
      const session = await context.newCDPSession(page);
      try {
        await session.send('Network.enable');
        await session.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
        await session.send('Page.stopLoading');
      } finally { await session.detach(); }
      const until = Date.now() + 5000;
      while (audit.pending.size && Date.now() < until) await pause(100);
      if (audit.pending.size) throw stopMerchant('Isolation non démontrée : requête en cours. Aucun clic.');
      return { offlineAt: new Date().toISOString(), pending: 0, blockedWebSocketAttempts: audit.webSockets, allowedBeforeClick: audit.allowed.length };
    },
  };
}
// Attach directly to the real extension worker. This session never evaluates a
// fetch or a capture: it gates network traffic and records independent evidence.
async function installWorkerGate(context, worker) {
  const browser = await context.browser().newBrowserCDPSession();
  const target = (await browser.send('Target.getTargets')).targetInfos.find(t => t.type === 'service_worker' && t.url === worker.url());
  if (!target) throw Error('Cible CDP du worker absente.');
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId: target.targetId });
  let sequence = 0, armed = false, consumed = false, replayUrl = null;
  const pending = new Map();
  const audit = { target: { type: target.type, url: target.url }, allowed: [], blocked: [], requests: [], extraInfo: [], responses: [], failures: [], errors: [] };
  function command(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(Error('Délai CDP worker : ' + method)); }, 5000);
      pending.set(id, { resolve, reject, timer });
      browser.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(reject);
    });
  }
  const headers = values => ({ names: Object.keys(values || {}), cookie: Object.keys(values || {}).some(k => k.toLowerCase() === 'cookie'), referer: Object.keys(values || {}).some(k => k.toLowerCase() === 'referer') });
  browser.on('Target.receivedMessageFromTarget', event => {
    if (event.sessionId !== sessionId) return;
    const message = JSON.parse(event.message);
    if (message.id) {
      const item = pending.get(message.id); if (!item) return;
      clearTimeout(item.timer); pending.delete(message.id);
      if (message.error) item.reject(Error(message.error.message)); else item.resolve(message.result);
      return;
    }
    const p = message.params;
    if (message.method === 'Fetch.requestPaused') {
      const item = { url: p.request.url, method: p.request.method, networkId: p.networkId, at: new Date().toISOString(), headers: headers(p.request.headers) };
      const permit = armed && !consumed && item.url === replayUrl && item.method === 'GET';
      if (permit) { consumed = true; audit.allowed.push(item); } else audit.blocked.push(item);
      command(permit ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: p.requestId, ...(permit ? {} : { errorReason: 'BlockedByClient' }) }).catch(e => audit.errors.push(e.message));
    }
    if (message.method === 'Network.requestWillBeSent') audit.requests.push({ requestId: p.requestId, url: p.request.url, method: p.request.method, headers: headers(p.request.headers), initiator: p.initiator.type });
    if (message.method === 'Network.requestWillBeSentExtraInfo') audit.extraInfo.push({ requestId: p.requestId, headers: headers(p.headers), associatedCookies: p.associatedCookies?.map(c => ({ blockedReasons: c.blockedReasons })) });
    if (message.method === 'Network.responseReceived') audit.responses.push({ requestId: p.requestId, url: p.response.url, status: p.response.status, fromDiskCache: p.response.fromDiskCache, fromServiceWorker: p.response.fromServiceWorker });
    if (message.method === 'Network.loadingFailed') audit.failures.push({ requestId: p.requestId, errorText: p.errorText, blockedReason: p.blockedReason });
  });
  await command('Network.enable');
  await command('Fetch.enable', { patterns: [{ urlPattern: 'http*', requestStage: 'Request' }] });
  return { audit, arm(recordUrl) {
    if (armed || consumed) throw stopMerchant('Retry interdit.');
    replayUrl = recordUrl; audit.armedUrl = recordUrl; armed = true;
  } };
}
async function replayOnce(context, notebook, gate, workerGate, record, out, checkpoint, result, merchantPage) {
  const replay = { attempted: false, recordId: record.id, status: 'Préparation' };
  result.replay = replay;
  if (merchantPage.isClosed() || merchantPage.url() !== result.capturePageUrl)
    throw stopMerchant('Onglet de capture absent ou déplacé : aucun clic de rejeu.');
  replay.exactUrl = replayUrlFor(result.source, result.capturePageUrl, record.url);
  assertIsolated(gate, result.isolation);
  if (workerGate.audit.allowed.length || workerGate.audit.errors.length)
    throw stopMerchant('Incident réseau worker avant rejeu : arrêt sans passe de secours.');
  // No merchant target remains when connectivity is restored. The context gate
  // rejects every page request; CDP permits only one exact worker GET.
  for (const page of context.pages()) if (page !== notebook) await page.close();
  if (context.pages().some(page => /^https?:/.test(page.url()))) throw stopMerchant('Onglet marchand encore ouvert.');
  if (context.serviceWorkers().some(worker => !worker.url().startsWith('chrome-extension://'))) throw stopMerchant('Worker marchand encore présent.');
  await notebook.reload();
  const button = notebook.getByRole('button', { name: 'Revérifier une fois', exact: true });
  replay.initialButtonCount = await button.count();
  await button.waitFor({ state: 'visible', timeout: 10000 });
  replay.readyButtonCount = await button.count();
  if (replay.readyButtonCount !== 1) throw Error('Revérification ambiguë : pas de clic.');
  await button.click({ trial: true });
  replay.merchantTabsClosedAt = new Date().toISOString();
  assertIsolated(gate, result.isolation);
  workerGate.arm(replay.exactUrl);
  await gate.onlineForWorker(replay.exactUrl);
  replay.attempted = true;
  replay.clickedAt = new Date().toISOString();
  await checkpoint(); // Durable attempt marker precedes the only click.
  await button.click();
  await notebook.getByRole('button', { name: 'Revérification effectuée', exact: true }).waitFor({ timeout: 25000 });
  const ledger = await waitFor(async () => {
    const reply = await listRecords(notebook);
    return reply.records.find(row => row.id === record.id)?.check ? reply : null;
  }, 'Constat non reçu après le clic unique ; aucun retry.', 25000);
  replay.ledger = ledger;
  const checked = ledger.records.find(row => row.id === record.id);
  replay.status = checked.check.status;
  replay.check = checked.check;
  replay.retryDisabled = await notebook.getByRole('button', { name: 'Revérification effectuée', exact: true }).isDisabled();
  await pause(500);
  replay.httpStatus = workerGate.audit.responses.find(r => r.url === record.url)?.status ?? null;
  replay.getCount = workerGate.audit.allowed.length;
  if (checked.check.httpStatus !== undefined && checked.check.httpStatus !== replay.httpStatus) throw stopMerchant('Statut HTTP registre/CDP différent.');
  replay.headers = workerGate.audit.extraInfo.filter(e => workerGate.audit.allowed.some(a => a.networkId === e.requestId)).map(e => e.headers);
  if (!replay.retryDisabled) throw stopMerchant('Bouton de retry encore actif.');
  if (replay.getCount !== 1) throw stopMerchant('GET unique non démontré.');
  if (!replay.headers.length) replay.headerEvidence = 'ExtraInfo absent ; cookies/référent non démontrés.';
  else if (replay.headers.some(h => h.cookie || h.referer)) throw stopMerchant('Cookie ou référent observé sur le GET.');
  const downloadEvent = notebook.waitForEvent('download');
  await notebook.getByRole('button', { name: 'Exporter la pièce', exact: true }).click();
  await (await downloadEvent).saveAs(path.join(out, 'piece.txt'));
  await notebook.screenshot({ path: path.join(out, 'notebook-after-replay.png'), fullPage: true });
  await checkpoint();
  return replay;
}

async function waitFor(read, message, timeout = 10000) {
  const deadline = Date.now() + timeout;
  do { const value = await read(); if (value) return value; await pause(150); } while (Date.now() < deadline);
  throw Error(message);
}

async function enableShop(context, worker, tab) {
  const id = new URL(worker.url()).host;
  const browser = await context.browser().newBrowserCDPSession();
  try {
    const manager = await context.newPage();
    await manager.goto('chrome://extensions/shortcuts');
    await manager.evaluate(async extensionId => {
      await chrome.developerPrivate.updateExtensionCommand({ extensionId, commandName: '_execute_action', keybinding: 'Alt+Shift+Y' });
    }, id);
    await manager.close();
    await tab.bringToFront();
    execFileSync('python3', [path.join(__dirname, 'chrome-display.py'), '--open-action']);
    const target = await waitFor(async () => (await browser.send('Target.getTargets')).targetInfos.find(t => t.url === `chrome-extension://${id}/popup.html`), 'Carnet non ouvert.');
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId: target.targetId });
    let count = 0;
    async function command(method, params) {
      const commandId = ++count;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { browser.off('Target.receivedMessageFromTarget', receive); reject(Error('Délai CDP carnet.')); }, 5000);
        function receive(event) {
          const message = JSON.parse(event.message);
          if (event.sessionId !== sessionId || message.id !== commandId) return;
          clearTimeout(timer); browser.off('Target.receivedMessageFromTarget', receive);
          if (message.error) reject(Error(message.error.message)); else resolve(message.result);
        }
        browser.on('Target.receivedMessageFromTarget', receive);
        browser.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: commandId, method, params }) }).catch(reject);
      });
    }
    await waitFor(async () => {
      const result = await command('Runtime.evaluate', { returnByValue: true, expression: `(() => {
        const b=document.querySelector('#enable-site:not(:disabled)'); if(!b) return null;
        const r=b.getBoundingClientRect(); return r.width && r.height ? {x:r.x+r.width/2,y:r.y+r.height/2} : null;
      })()` });
      return result.result?.value;
    }, 'Autorisation boutique indisponible.');
    // Same native-permission gesture as terrain.spec.ts. This targets only the
    // extension consent UI; the merchant control always uses Playwright input.
    await command('Runtime.evaluate', { expression: "document.querySelector('#enable-site').click()", userGesture: true, returnByValue: true });
    await pause(800);
    execFileSync('python3', [path.join(__dirname, 'chrome-display.py'), '--confirm-permission']);
    await waitFor(() => worker.evaluate(async origin => {
      const scripts = await chrome.scripting.getRegisteredContentScripts();
      return scripts.some(s => s.matches.includes(origin + '/*')) && await chrome.permissions.contains({ origins: [origin + '/*'] });
    }, new URL(tab.url()).origin), 'Permission ou enregistrement ordinaire absent.');
    return { origin: new URL(tab.url()).origin, nativePermission: true };
  } finally { await browser.detach(); }
}
async function openNotebook(context, worker) {
  const pageEvent = context.waitForEvent('page');
  await worker.evaluate(async () => { await chrome.tabs.create({ active: false, url: chrome.runtime.getManifest().action.default_popup }); });
  const notebook = await pageEvent;
  await notebook.waitForLoadState();
  return notebook;
}
async function listRecords(notebook) {
  const reply = await notebook.evaluate(() => chrome.runtime.sendMessage({ type: 'PT_LIST' }));
  if (!reply?.ok) throw Error(reply?.error || 'PT_LIST indisponible.');
  return reply;
}
async function observe(page) {
  // Read-only DOM observations for diagnosing omissions; never sent to the ledger.
  return page.evaluate(() => ({
    url: location.href, title: document.title, merchantJs: document.body.dataset.merchantJs, heading: document.querySelector('h1')?.innerText,
    visibleText: document.body.innerText,
    passwordFields: [...document.querySelectorAll('input[type=password]')].map(e => ({
      hasLayoutBox: !!e.getClientRects().length,
      ancestors: [...(function* () { for (let a = e; a; a = a.parentElement) yield a; })()].map(a => { const s = getComputedStyle(a); return { tag: a.tagName, class: a.className, display: s.display, visibility: s.visibility, opacity: s.opacity, pointerEvents: s.pointerEvents }; }),
    })),
    structuredOffers: [...document.querySelectorAll('script[type="application/ld+json"]')].map(e => e.textContent),
    controls: [...document.querySelectorAll('button,a[href],[role=button],input[type=submit]')].filter(e => e.getClientRects().length).map(e => ({
      tag: e.tagName, text: e.innerText || e.value || '', aria: e.getAttribute('aria-label'), disabled: !!e.disabled,
    })),
  }));
}
async function archiveRenderedPage(page, filename) {
  const cdp = await page.context().newCDPSession(page);
  try {
    // MHTML preserves the rendered DOM and already loaded passive resources.
    // No HTTP fetch, navigation, DOM mutation or extension measurement.
    const snapshot = await cdp.send('Page.captureSnapshot', { format: 'mhtml' });
    await fs.writeFile(filename, snapshot.data);
  } finally { await cdp.detach(); }
}
async function chooseCandidate(candidates, out, interactive) {
  if (candidates.length === 1) return candidates[0];
  if (!interactive) throw Error('Plusieurs boutons : sélection produit à préciser sans modifier le DOM.');
  const choices = [];
  for (let i = 0; i < candidates.length; i++) choices.push({ index: i, label: candidates[i].label,
    context: await candidates[i].control.evaluate(e => ({ html: e.outerHTML,
      surroundingText: (e.closest('form,article,section') || e.parentElement).innerText.slice(0,2000) })) });
  const file = path.join(out, 'button-choices.json');
  await fs.writeFile(file, JSON.stringify(choices, null, 2));
  const terminal = require('node:readline/promises').createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await terminal.question(`Choisir un bouton original après lecture de ${file} (index ou skip) : `);
    if (!/^\d+$/.test(answer) || !candidates[Number(answer)]) throw Error('Aucun bouton sélectionné ; aucun clic.');
    return candidates[Number(answer)];
  } finally { terminal.close(); }
}
async function runSite(source, extension, out, interactive, options = {}) {
  const { chromium } = require('playwright');
  const started = performance.now();
  const result = { name: source.name, source: source.url, copyProvenance: source.copyDir ? 'Corps HTTP et ressources de la visite JS de cette campagne' : undefined, startedAt: new Date().toISOString(),
    javascript: !!options.javascript,
    mode: options.javascript ? 'HTTPS original ; JavaScript actif et ressources ordinaires GET, tous domaines ; POST, WebSocket, service workers marchands et routes de commande bloqués ; hors ligne avant clic.' : source.copyDir ? 'Contre-épreuve locale : corps HTTP original + CSS/images/polices reçus pendant la visite JS de cette campagne, servis à son URL effective par interception ; navigateur hors ligne dès le départ ; aucun nouveau contact marchand ; JS marchand désactivé.' : 'Document HTTPS original ; JS marchand désactivé ; ressources passives de même origine ; réseau hors ligne avant permission/clic ; extension isolée inchangée.',
    replay: 'Non demandé : capture au clic seulement.', status: 'not-started' };
  const profile = path.join(out, 'profile');
  await prepareProfile(profile);
  let context, gate, workerGate;
  const checkpoint = async () => fs.writeFile(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
  try {
    if (source.copyDir) {
      result.copyDir = source.copyDir;
      result.expectedResponseSha256 = source.sourceResponseSha256;
      const actual = sha(await fs.readFile(path.join(source.copyDir, 'received.html')));
      if (!source.sourceResponseSha256 || actual !== source.sourceResponseSha256) throw Error('SHA document original différent : aucun chargement.');
      const resources = JSON.parse(await fs.readFile(path.join(source.copyDir, 'resources.json'), 'utf8'));
      result.archivedStylesheets = Object.entries(resources).filter(([, value]) => value.type === 'text/css').map(([url, value]) => ({ url, sha256: value.sha256 }));
      for (const resource of Object.values(resources)) {
        if (sha(await fs.readFile(path.join(source.copyDir, resource.file))) !== resource.sha256) throw Error('SHA ressource archivée différent.');
      }
    }
    context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH, channel: 'chromium', headless: false,
      viewport: { width: 1280, height: 900 }, locale: 'fr-FR', serviceWorkers: 'block',
      args: [ '--load-extension=' + extension, '--disable-extensions-except=' + extension,
        '--disable-gpu', '--disable-webgpu', '--disable-background-networking', '--disable-quic'],
    });
    result.browser = context.browser().version();
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
    const page = context.pages()[0];
    workerGate = await installWorkerGate(context, worker);
    gate = await installGate(context, source.url, source.copyDir, out, !!options.javascript);
    const loadStart = performance.now();
    const response = await page.goto(source.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (response?.ok() && options.javascript) await pause(options.readMs ?? 8000);
    result.loadMs = Math.round(performance.now() - loadStart);
    result.httpStatus = response?.status();
    const body = response ? await response.body() : null;
    result.responseSha256 = body ? sha(body) : null;
    if (source.copyDir && result.responseSha256 !== source.sourceResponseSha256) throw Error('Corps servi différent du document reçu : aucun clic.');
    if (body) await fs.writeFile(path.join(out, 'received.html'), body);
    result.finalUrl = page.url();
    result.initialRefusal = result.httpStatus === 403 || result.httpStatus === 429;
    result.javascriptExecution = { disabledByCDP: !options.javascript, ...await page.evaluate(() => ({ scriptElements: document.scripts.length, loadedScripts: performance.getEntriesByType('resource').filter(e => e.initiatorType === 'script').map(e => e.name) })) };
    await checkpoint();
    result.isolation = await gate.freeze(page);
    result.receivedResources = await gate.saveResources();
    await pause(5000); // Human reading interval, while already offline.
    if (options.javascript && response?.ok()) {
      const decline = page.getByRole('button', { name: /^(Tout refuser|Refuser tout|Continuer sans accepter|Refuser les cookies|Je refuse)$/i }).filter({ visible: true });
      if (await decline.count() === 1 && await decline.isEnabled()) {
        result.cookieConsent = { action: 'refus par bouton existant, hors ligne', label: await decline.innerText() };
        await decline.click({ timeout: 3000 });
        await pause(1200);
      }
    }
    result.observed = await observe(page);
    await fs.writeFile(path.join(out, 'rendered-before-click.html'), await page.content());
    await fs.writeFile(path.join(out, 'observed-before-click.json'), JSON.stringify(result.observed, null, 2));
    await archiveRenderedPage(page, path.join(out, 'loaded.mhtml'));
    await page.screenshot({ path: path.join(out, 'loaded.png') });
    if (!response?.ok()) throw Error('Chargement HTTP ' + result.httpStatus + ' : aucun contournement.');
    if (/captcha|verify you are human|access denied|vérifiez que vous êtes humain|just a moment|checking your browser/i.test(result.observed.title + '\n' + result.observed.visibleText.slice(0,2000))) {
      result.initialRefusal = true; throw Error('Barrière visible : aucun contournement.');
    }
    if (new URL(page.url()).origin !== new URL(source.url).origin) throw Error('Changement d’origine : pas de clic.');
    if (page.url().replace(/\/$/, '') !== source.url.replace(/\/$/, '')) throw Error('URL différente de la fiche prévue.');
    // Visible, enabled, existing merchant controls only. Never force or rename.
    const controls = page.locator('button,a[href],[role=button],input[type=submit]').filter({ visible: true });
    const candidates = [];
    for (let n = 0; n < await controls.count(); n++) {
      const control = controls.nth(n);
      const label = await control.evaluate(e => (e.innerText || e.value || e.getAttribute('aria-label') || '').trim());
      // Icons and price suffixes are kept in the original label. This chooser
      // intentionally does not duplicate the archive's commitment classifier.
      if (/\b(ajouter (?:au |à mon )panier|acheter|commander|réserver)\b/i.test(label) && await control.isEnabled()) candidates.push({ control, label });
    }
    result.candidateLabels = candidates.map(c => c.label);
    if (!candidates.length) throw Error('Aucun bouton marchand visible et activé correspondant ; JS désactivé peut limiter le rendu.');
    // When multiple recommendations exist, operator supplies a source-specific CSS
    // selector after inspection, still limited to an original matching control.
    const selected = source.selector ? [] : candidates;
    if (source.selector) {
      const target = page.locator(source.selector);
      if (await target.count() !== 1) throw Error('Sélecteur de fiche ambigu.');
      for (const candidate of candidates) if (await candidate.control.evaluate((e, selector) => e.matches(selector), source.selector)) selected.push(candidate);
    }
    if (!selected.length) throw Error('Sélecteur absent des boutons visibles et activés.');
    const chosen = await chooseCandidate(selected, out, interactive);
    try { result.permission = await enableShop(context, worker, page); }
    catch (error) { result.permission = { nativePermission: false, error: error.message }; }
    const notebook = await openNotebook(context, worker);
    result.before = await listRecords(notebook);
    result.activationDiagnostics = await worker.evaluate(async () => ({ permissions: await chrome.permissions.getAll(), scripts: await chrome.scripting.getRegisteredContentScripts() }));
    if (result.before.records.length) throw Error('Le profil ne possède pas un carnet vierge.');
    result.scriptActive = false;
    if (result.permission.nativePermission) {
      // Read only the installation marker, never the extractor or measures.
      result.scriptActive = await worker.evaluate(async url => {
        const tab = (await chrome.tabs.query({})).find(t => t.url === url);
        if (!tab) return false;
        const values = await chrome.scripting.executeScript({ target: { tabId: tab.id },
          func: () => globalThis.__symbiontParoleTenueInstalled === true });
        return values[0]?.result === true;
      }, page.url());
    }
    await page.bringToFront();
    const button = chosen.control;
    await button.scrollIntoViewIfNeeded();
    await button.click({ trial: true, timeout: 3000 });
    await archiveRenderedPage(page, path.join(out, 'before-click.mhtml'));
    await page.screenshot({ path: path.join(out, 'before-click.png'), fullPage: true });
    result.label = chosen.label;
    result.buttonHtmlSha256 = sha(await button.evaluate(e => e.outerHTML));
    assertIsolated(gate, result.isolation);
    result.capturePageUrl = page.url();
    result.clickedAt = new Date().toISOString();
    const clickStart = performance.now();
    if (!result.scriptActive) throw Error('Script de capture non actif : aucun clic.');
    const merchantTabId = await worker.evaluate(async url => (await chrome.tabs.query({})).find(t => t.url === url)?.id, page.url());
    await worker.evaluate(async tabId => chrome.scripting.executeScript({ target: { tabId }, func: () => {
      globalThis.__fieldProbeClicks = [];
      document.addEventListener('click', event => {
        globalThis.__fieldProbeClicks.push({ trusted: event.isTrusted, text: event.target.closest('button,a,input,[role=button]')?.textContent?.trim() });
        event.preventDefault(); // No submission/navigation; no DOM or measurement changes.
      }, { capture: true });
    } }), merchantTabId);
    await button.click({ timeout: 3000, noWaitAfter: true });
    result.clickEvents = await worker.evaluate(async tabId => (await chrome.scripting.executeScript({ target: { tabId }, func: () => globalThis.__fieldProbeClicks }))[0]?.result, merchantTabId);
    if (!result.clickEvents?.some(event => event.trusted)) throw Error('Clic trusted non démontré.');
    result.clickMs = Math.round(performance.now() - clickStart);
    await pause(1800);
    result.ledger = await listRecords(notebook);
    result.clickToReadMs = Math.round(performance.now() - clickStart);
    result.status = result.ledger.records.length ? 'captured' : result.scriptActive ? 'clicked-no-record' : 'clicked-inactive';
    assertIsolated(gate, result.isolation);
    result.missing = ['price', 'crossedPrice', 'fees', 'terms', 'stock', 'timer'].filter(k => !result.ledger.records.some(r => r.original.measures[k]));
    result.reason = result.ledger.records.length ? 'Champs absents à examiner contre le document observé ; aucune valeur complétée par le pilote.' : 'Clic effectué ; carnet vide. Cause non établie sans analyse des exclusions et du document.';
    await checkpoint();
    if (result.ledger.records.length && options.replay) {
      result.replay = await replayOnce(context, notebook, gate, workerGate, result.ledger.records[0], out, checkpoint, result, page);
    } else result.replay = { status: result.ledger.records.length ? 'Non demandé pour ce mode' : 'Rejeu impossible : aucune capture authentique.' };
  } catch (error) {
    result.error = error.message;
    if (error.stopMerchant || gate?.audit.errors.length) {
      result.stopMerchant = true;
      result.status = 'stopped-safety';
      if (!result.replay?.attempted) result.replay = { attempted: false, status: 'Rejeu non lancé : arrêt de sécurité de la boutique.', reason: error.message };
    }
    if (result.status === 'not-started') result.status = 'blocked-or-unavailable';
  } finally {
    if (gate) result.network = { allowed: gate.audit.allowed, blocked: gate.audit.blocked, webSockets: gate.audit.webSockets, redirects: gate.audit.redirects, errors: gate.audit.errors };
    if (gate) result.css = { loaded: gate.audit.allowed.filter(r => r.type === 'stylesheet'), missing: gate.audit.blocked.filter(r => r.type === 'stylesheet') };
    if (workerGate) result.workerNetwork = workerGate.audit;
    if (!result.ledger?.records.length) result.replay = { status: 'Rejeu impossible : aucune capture authentique.' };
    if (context) await context.close();
    await fs.rm(profile, { recursive: true, force: true });
    result.elapsedMs = Math.round(performance.now() - started);
    await fs.writeFile(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
  }
  return result;
}
function report(metadata) {
  const cell = value => String(value ?? '—').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const rows = metadata.results.map(r => [r.name, r.source, `${r.httpStatus ?? 'inconnu'} / ${r.status}`,
    r.mode, r.label, r.scriptActive ? 'Actif (marqueur isolé)' : `Inactif ou non confirmé : ${r.permission?.error || r.error || 'cause inconnue'}`,
    r.ledger?.records.map(row => JSON.stringify(row.original.measures)).join('; ') || 'Aucune',
    JSON.stringify(r.replay || {}),
    r.missing?.join(', '), r.error || r.reason, `${r.elapsedMs} ms ; clic → lecture ${r.clickToReadMs ?? '—'} ms`,
    r.ledger?.records.map(row => row.original.hash).join('; '), r.responseSha256]);
  return `Bilan : seules les fiches publiques et les mesures agrégées figurent ici ; copies et journaux restent dans /tmp.\n\n# Essai ponctuel — clic authentique et revérification unique\n\nArchive SHA-256 : ${metadata.archiveSha256}\n\nPilote SHA-256 : ${metadata.scriptSha256}\n\n` +
    '| Boutique | Source | Chargement / résultat | Conditions / origine | Libellé | Script | Retenu via PT_LIST | Rejeu via bouton | Manquant | Raison observée ou incertaine | Temps | SHA registre | SHA réponse HTTP |\n' +
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|\n' + rows.map(row => '| ' + row.map(cell).join(' | ') + ' |').join('\n') +
    '\n\nLes données de recherche ne sont pas des mesures du carnet. Absence de mesure ≠ absence sur la fiche. SHA local ≠ certification du marchand. Une seule revérification par boutique si une capture existe ; code HTTP et en-têtes indépendants dans workerNetwork.\n';
}
async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help')) { console.log('Après signal : --archive /chemin/candidat.zip --sources /tmp/sources.json --out /tmp/nouveau-run --authorize-replay-sha SHA\nDISPLAY=FIELD_DISPLAY requis. Résultats exclusivement sous /tmp.'); return; }
  const options = Object.fromEntries(Array.from({ length: args.length / 2 }, (_, n) => [args[2*n], args[2*n+1]]));
  for (const key of ['--archive', '--sources', '--out']) if (!options[key]) throw Error(key + ' requis.');
  if (!process.env.FIELD_DISPLAY || process.env.FIELD_DISPLAY !== process.env.DISPLAY) throw Error('Écran isolé requis.');
  const out = path.resolve(options['--out']);
  if (!out.startsWith('/tmp/')) throw Error('Résultats uniquement sous /tmp.');
  await fs.mkdir(out, { mode: 0o700 }); // Refuse to overwrite any previous run.
  const sources = JSON.parse(await fs.readFile(options['--sources'], 'utf8'));
  validateSources(sources);
  const archive = path.resolve(options['--archive']);
  const copy = path.join(out, 'candidate.zip');
  await fs.copyFile(archive, copy);
  const archiveSha256 = sha(await fs.readFile(copy));
  if (options['--expected-sha'] && archiveSha256 !== options['--expected-sha']) throw Error('SHA candidat différent du signal : aucun essai.');
  const entries = execFileSync('unzip', ['-Z1', copy], { encoding: 'utf8' }).trim().split('\n');
  if (!safeZipEntries(entries)) throw Error('Archive avec chemins non sûrs.');
  const extracted = path.join(out, 'extension');
  execFileSync('unzip', ['-q', copy, '-d', extracted]);
  // Reject symlinks before reading or loading any extracted file.
  async function checkTree(dir) { for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw Error('Lien symbolique dans le ZIP.');
    if (entry.isDirectory()) await checkTree(path.join(dir, entry.name));
  } }
  await checkTree(extracted);
  const manifests = entries.filter(n => /(^|\/)manifest\.json$/.test(n));
  if (manifests.length !== 1) throw Error('Un seul manifeste attendu.');
  const extension = path.dirname(path.join(extracted, manifests[0]));
  const metadata = { archive, archiveSha256, scriptSha256: sha(await fs.readFile(__filename)), sources,
    startedAt: new Date().toISOString(), captureOnly: true, copyPolicy: 'Pour les dix boutiques : document HTTP et ressources de la visite JS courante, même SHA et URL effective ; copies anciennes utilisées comme contexte uniquement.', results: [] };
  await fs.writeFile(path.join(out, 'run.json'), JSON.stringify(metadata, null, 2));
  if (options['--authorize-replay-sha'] !== archiveSha256) throw Error('Signal ZIP final requis : --authorize-replay-sha doit être son SHA.');
  metadata.captureOnly = false;
  for (let n = 0; n < sources.length; n++) {
    const source = sources[n];
    const dir = path.join(out, String(n + 1)); await fs.mkdir(dir);
    const jsDir = path.join(dir, 'js'); await fs.mkdir(jsDir);
    const liveSource = { ...source }; delete liveSource.copyDir; delete liveSource.sourceResponseSha256;
    const active = await runSite(liveSource, extension, jsDir, options['--interactive'] === 'yes', { javascript: true, replay: true });
    metadata.results.push(active);
    const save = async () => {
      await fs.writeFile(path.join(out, 'run.json'), JSON.stringify(metadata, null, 2));
      await fs.writeFile(path.join(out, 'report.md'), report(metadata));
    };
    await save();
    if (mayRunStatic(active)) {
      const staticDir = path.join(dir, 'no-js'); await fs.mkdir(staticDir);
      const staticSource = currentCopySource(source, active, jsDir);
      const passive = await runSite(staticSource, extension, staticDir, options['--interactive'] === 'yes', { replay: !active.replay?.attempted });
      metadata.results.push(passive);
    } else metadata.results.push({ name: source.name, source: source.url, mode: 'Sans JS', status: 'skipped', reason: active.stopMerchant ? 'Incident de sécurité : boutique arrêtée, aucune passe de secours.' : 'Refus ou document initial indisponible : aucune seconde visite ni autre mode.', replay: { status: 'Rejeu impossible' } });
    await save();
    console.log(JSON.stringify({ site: source.name, status: active.status, replay: active.replay?.status, error: active.error }));
    if (n + 1 < sources.length) await pause(15000);
  }
  console.log(JSON.stringify({ archiveSha256, out }));
}
module.exports = { networkDecision, validateSources, safeZipEntries, prepareProfile, installGate, installWorkerGate, runSite, replayUrlFor, assertIsolated, mayRunStatic, safeCanonicalRedirect, currentCopySource };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
