import type { Check } from './ledger';
import { allowedPage, extractMeasuresForReplay, isSensitiveDocument, type Measures } from './extract';

export interface FieldRecord {
  id: string;
  url: string;
  original: { at: string; hash: string; measures: Measures };
  check?: Check;
  priceHistory?: { days: 30; lowest: string; samples: number; from: string; to: string };
}

const labels: Record<keyof Measures, string> = {
  product: 'Produit', price: 'Prix', crossedPrice: 'Prix barré', timer: 'Minuteur',
  stock: 'Stock', terms: 'Conditions', fees: 'Frais', shippingOffer: 'Condition de port offert',
  deliveryTime: 'Délai de livraison annoncé', returns: 'Retour ou remboursement'
};
const states = { changed: 'Écart mesuré', same: 'Mesures identiques', unknown: 'Indéterminé' };
const limits = 'Portée SHA-256 : URL, date et mesures de chaque observation. Les dates viennent de cet appareil. L’empreinte locale ne certifie ni l’origine ni la date du contenu. Les seuils, délais et conditions relevés décrivent l’offre affichée. Les frais payés et la livraison effective restent inconnus. Un écart entre les mesures ne prouve ni intention ni infraction. Le rejeu sans cookies peut différer de la page vue et ne charge pas son JavaScript.';

type Reply = { ok: true; records?: FieldRecord[]; origins?: string[]; html?: string } | { ok: false; error: string };
async function message(payload: object): Promise<Extract<Reply, { ok: true }>> {
  const reply: Reply = await chrome.runtime.sendMessage(payload);
  if (!reply || !reply.ok) throw new Error(reply && !reply.ok ? reply.error : 'Le registre ne répond pas.');
  return reply;
}

// The fragment is never adopted into the live document. Its resources stay inert;
// popup.html additionally forbids network, frames, images, media and remote scripts.
export function parseReplay(html: string, original: Measures = {}): Measures {
  const template = document.createElement('template');
  template.innerHTML = html;
  try {
    return isSensitiveDocument(template.content) ? {} : extractMeasuresForReplay(template.content, original);
  } finally {
    template.content.replaceChildren();
  }
}

function entries(measures: Measures): [string, string][] {
  return (Object.keys(labels) as (keyof Measures)[])
    .filter(key => typeof measures[key] === 'string')
    .map(key => [labels[key], measures[key]!] as [string, string]);
}

export function pieceText(record: FieldRecord, exportedAt = new Date()): string {
  const lines = [
    'SYMBIONT — La parole tenue', 'Pièce locale de mesures',
    `Exportée le : ${exportedAt.toISOString()}`, `Identifiant : ${record.id}`, `Source : ${record.url}`, '',
    'PROMESSE D’ORIGINE — capture au clic', `Date : ${record.original.at}`, `Empreinte SHA-256 : ${record.original.hash}`,
    ...entries(record.original.measures).map(([label, value]) => `${label} : ${value}`), '', 'CONSTAT'
  ];
  if (record.check) {
    lines.push(states[record.check.status], `Date : ${record.check.at}`, `Empreinte SHA-256 : ${record.check.hash || 'Non disponible'}`);
    if (record.check.httpStatus) lines.push(`Réponse HTTP : ${record.check.httpStatus}`);
    if (record.check.reason) lines.push(`Observation : ${record.check.reason}`);
    lines.push(...entries(record.check.measures || {}).map(([label, value]) => `${label} : ${value}`));
  } else lines.push('Non revérifiée');
  if (record.priceHistory) lines.push('', historyText(record.priceHistory));
  lines.push('', 'LIMITES', limits, 'Conservation locale sans chiffrement. Cette pièce peut contenir des informations personnelles ; son partage vous appartient.');
  return lines.join('\n');
}

function historyText(history: NonNullable<FieldRecord['priceHistory']>): string {
  return `Contexte local sur ${history.days} jours : plus bas observé ${history.lowest}, sur ${history.samples} observation(s), du ${history.from} au ${history.to}. Même page, produit et devise. Échantillon local incomplet ; ce n’est pas le prix de référence légal.`;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function dateText(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : `${date.toLocaleString('fr-FR')} (${value})`;
}

export async function mountPopup(): Promise<void> {
  const welcome = document.querySelector<HTMLDetailsElement>('.welcome');
  if (welcome) {
    try {
      welcome.open = localStorage.getItem('pt_welcome_seen') !== '1';
      localStorage.setItem('pt_welcome_seen', '1');
    } catch { welcome.open = true; }
  }
  const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const status = get('status');
  const enable = get<HTMLButtonElement>('enable-site');
  const recordsNode = get('records');
  const clearConfirmation = get('clear-confirmation');
  let busy = false;
  let active: { tabId: number; origin: string } | undefined;
  let downloadUrl: string | undefined;
  const attempted = new Set<string>();

  const inform = (text: string) => { status.textContent = text; };
  const run = async (operation: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    document.body.setAttribute('aria-busy', 'true');
    try { await operation(); } catch (error) {
      inform(error instanceof Error ? error.message : 'Cette action n’a pas abouti.');
    } finally {
      busy = false;
      document.body.removeAttribute('aria-busy');
    }
  };

  function observation(title: string, value: FieldRecord['original'] | NonNullable<FieldRecord['check']>): HTMLElement {
    const block = element('div', undefined, 'observation');
    block.append(element('h3', title), element('p', dateText(value.at)), element('p', `Empreinte SHA-256 : ${value.hash || 'Non disponible'}`, 'source'));
    const list = element('dl');
    for (const [label, text] of entries(value.measures || {})) list.append(element('dt', label), element('dd', text));
    block.append(list);
    return block;
  }

  function download(record: FieldRecord): void {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    const now = new Date();
    downloadUrl = URL.createObjectURL(new Blob([pieceText(record, now)], { type: 'text/plain;charset=utf-8' }));
    const anchor = element('a');
    anchor.href = downloadUrl;
    anchor.download = `symbiont-piece-${now.toISOString().replace(/[:.]/g, '-')}.txt`;
    anchor.click();
    inform('Pièce locale préparée pour téléchargement. Aucun envoi au marchand.');
  }
  window.addEventListener('pagehide', () => { if (downloadUrl) URL.revokeObjectURL(downloadUrl); }, { once: true });

  async function refreshRecords(): Promise<void> {
    const reply = await message({ type: 'PT_LIST' });
    if (!Array.isArray(reply.records)) throw new Error('Le carnet reçu est illisible.');
    recordsNode.replaceChildren();
    const changed = reply.records.filter(record => record.check?.status === 'changed').length;
    const unkept = reply.records.filter(record => record.check?.status === 'changed' && record.check.unkept).length;
    const differences = `${changed} écart${changed > 1 ? 's' : ''} mesuré${changed > 1 ? 's' : ''}.`;
    const count = unkept === 1 ? '1 promesse non tenue' : `${unkept} promesses non tenues`;
    get('summary').textContent = unkept ? `${count} · ${differences}` : changed ? differences : 'Aucun écart mesuré à ce stade.';
    const sites = get('active-shops');
    sites.replaceChildren();
    if (reply.origins?.length) {
      for (const origin of reply.origins) sites.append(element('li', origin));
    } else sites.append(element('li', 'Aucune collecte active.'));
    if (!reply.records.length) recordsNode.append(element('p', 'Aucune promesse retenue. Autorisez une boutique, puis utilisez son bouton d’engagement.'));
    for (const record of [...reply.records].sort((a, b) => b.original.at.localeCompare(a.original.at))) {
      const article = element('article', undefined, 'record');
      article.append(element('h3', record.original.measures.product || 'Promesse retenue'), element('p', `Source : ${record.url}`, 'source'));
      article.append(element('p', record.check ? states[record.check.status] : 'Non revérifiée', `badge ${record.check?.status || ''}`));
      article.append(observation('Promesse d’origine · capture au clic', record.original));
      if (record.check) {
        article.append(observation('Constat · rejeu sans cookies', record.check));
        if (record.check.httpStatus) article.append(element('p', `Réponse HTTP : ${record.check.httpStatus}`));
        if (record.check.reason) article.append(element('p', record.check.reason));
      }
      if (record.priceHistory) article.append(element('p', historyText(record.priceHistory), 'hint'));
      const actions = element('div', undefined, 'actions');
      const used = !!record.check || attempted.has(record.id);
      const verify = element('button', used ? 'Revérification effectuée' : 'Revérifier une fois');
      verify.disabled = used;
      verify.addEventListener('click', () => void run(async () => {
        if (attempted.has(record.id)) return;
        attempted.add(record.id);
        verify.disabled = true;
        inform('Revérification en cours : une requête à la page source…');
        try {
          const fetched = await message({ type: 'PT_FETCH', id: record.id });
          let measures: Measures = {};
          if (typeof fetched.html === 'string') {
            try { measures = parseReplay(fetched.html, record.original.measures); } catch { /* A successful but unreadable fetch yields unknown. */ }
          }
          await message({ type: 'PT_CHECK', id: record.id, measures });
          inform('Constat enregistré. Consultez les mesures et leurs limites.');
        } finally {
          attempted.delete(record.id);
          await refreshRecords();
        }
      }));
      const exportButton = element('button', 'Exporter la pièce', 'secondary');
      exportButton.addEventListener('click', () => void run(async () => download(record)));
      actions.append(verify, exportButton);
      article.append(actions);
      recordsNode.append(article);
    }
  }

  async function refreshPermissions(): Promise<void> {
    const permissions = await chrome.permissions.getAll();
    const container = get('site-permissions');
    container.replaceChildren();
    const origins = permissions.origins || [];
    if (!origins.length) container.append(element('p', 'Aucune boutique autorisée.'));
    for (const origin of origins) {
      const row = element('div', undefined, 'permission');
      row.append(element('p', origin));
      const remove = element('button', 'Retirer cette boutique', 'secondary');
      remove.addEventListener('click', () => void run(async () => {
        if (!await chrome.permissions.remove({ origins: [origin] })) throw new Error('La permission n’a pas pu être retirée.');
        await Promise.all([refreshPermissions(), refreshRecords()]);
        inform('Permission retirée. Les pièces déjà retenues sont conservées.');
      }));
      row.append(remove);
      container.append(row);
    }
  }

  enable.addEventListener('click', () => void run(async () => {
    if (!active) return;
    // Start both in this gesture. The worker survives the native dialog closing
    // this popup and completes activation through PT_PREPARE / onAdded.
    const preparing = message({ type: 'PT_PREPARE', tabId: active.tabId });
    const requesting = chrome.permissions.request({ origins: [active.origin] });
    const [, granted] = await Promise.all([preparing, requesting]);
    if (!granted) throw new Error('Permission refusée. Aucune capture activée.');
    await Promise.all([refreshPermissions(), refreshRecords()]);
    inform('Permission accordée. Vérifiez la liste des boutiques où la collecte est active.');
  }));
  get('refresh-records').addEventListener('click', () => void run(async () => {
    await refreshRecords();
    inform('Carnet actualisé. Aucune revérification lancée.');
  }));
  get('clear-records').addEventListener('click', () => { clearConfirmation.hidden = false; });
  get('cancel-clear').addEventListener('click', () => { clearConfirmation.hidden = true; });
  get('confirm-clear').addEventListener('click', () => void run(async () => {
    await message({ type: 'PT_CLEAR' });
    clearConfirmation.hidden = true;
    await refreshRecords();
    await refreshPermissions();
    inform('Carnet effacé et collecte arrêtée. Réautorisez explicitement une boutique pour reprendre.');
  }));

  // Independent reads: an inaccessible active tab must not hide the local notebook.
  await Promise.all([
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url || tab.id === undefined || tab.incognito || !allowedPage(tab.url)) {
          get('site-status').textContent = 'Cette page ne peut pas être autorisée. Ouvrez une page de boutique hors navigation privée.';
          return;
        }
        const url = new URL(tab.url);
        active = { tabId: tab.id, origin: `${url.protocol}//${url.hostname}/*` };
        get('site-status').textContent = `Boutique de l’onglet actif : ${url.origin}`;
        enable.disabled = false;
      } catch { get('site-status').textContent = 'Onglet actif inaccessible. Le carnet reste disponible.'; }
    })(),
    refreshRecords().catch(error => inform(error.message)),
    refreshPermissions().catch(() => inform('Les permissions des boutiques sont indisponibles.'))
  ]);
}

// The packaged script is deferred; the popup markup is ready when it executes.
if (document.getElementById('parole-tenue')) void mountPopup();
