import { readFileSync } from 'fs';
import { join } from 'path';
import { mountPopup, parseReplay, pieceText, type FieldRecord } from '../popup';
import { extractMeasuresForReplay, isSensitiveDocument } from '../extract';

jest.mock('../extract', () => ({
  allowedPage: (url: string) => /^https?:/.test(url) && !url.includes('banque'),
  isSensitiveDocument: jest.fn(),
  extractMeasuresForReplay: jest.fn()
}), { virtual: true });

const record: FieldRecord = {
  id: 'promise-1', url: 'https://boutique.example/produit',
  original: { at: '2026-12-14T09:00:00.000Z', hash: 'original-sha256', measures: { price: '49 €', terms: '<img src=x onerror=alert(1)>' } }
};
let records: FieldRecord[];
let granted: string[];
let send: jest.Mock;
let request: jest.Mock;
let remove: jest.Mock;
const button = (text: string) => [...document.querySelectorAll('button')].find(el => el.textContent === text)!;
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

beforeEach(() => {
  document.body.innerHTML = readFileSync(join(__dirname, '../popup.html'), 'utf8');
  records = [JSON.parse(JSON.stringify(record))];
  granted = [];
  (extractMeasuresForReplay as jest.Mock).mockReturnValue({ price: '59 €' });
  (isSensitiveDocument as jest.Mock).mockReturnValue(false);
  send = jest.fn(async (message: { type: string; measures?: object }) => {
    if (message.type === 'PT_LIST') return { ok: true, records };
    if (message.type === 'PT_FETCH') return { ok: true, html: '<div itemprop="price">59 €</div>' };
    if (message.type === 'PT_CHECK') {
      records[0].check = { at: '2026-12-14T10:00:00.000Z', hash: 'check-sha256', measures: message.measures, status: 'changed', unkept: true };
    }
    if (message.type === 'PT_CLEAR') records = [];
    return { ok: true };
  });
  request = jest.fn(async ({ origins }) => { granted = origins; return true; });
  remove = jest.fn(async () => { granted = []; return true; });
  Object.assign(chrome.runtime, { sendMessage: send, getURL: (path: string) => `chrome-extension://test/${path}` });
  Object.assign(chrome.tabs, { query: jest.fn().mockResolvedValue([{ id: 8, url: record.url, incognito: false }]) });
  Object.assign(chrome, { permissions: { request, remove, getAll: jest.fn(async () => ({ origins: granted })) } });
});

test('accueil sans réseau, sans capture ni stockage, texte marchand inerte', async () => {
  await mountPopup();
  expect(chrome.tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
  expect(send.mock.calls.map(([m]) => m.type)).toEqual(['PT_LIST']);
  expect(document.querySelector('#records')!.textContent).toContain(record.original.measures.terms);
  expect(document.querySelector('#records img')).toBeNull();
  expect(chrome.storage.local.set).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('sans cookies');
});

test('préparation durable lancée avant permission, dans le même geste utilisateur', async () => {
  await mountPopup();
  button('Autoriser cette boutique').click();
  expect(request).toHaveBeenCalledWith({ origins: ['https://boutique.example/*'] });
  await settle();
  expect(send).toHaveBeenCalledWith({ type: 'PT_PREPARE', tabId: 8 });
  expect(send.mock.invocationCallOrder[1]).toBeLessThan(request.mock.invocationCallOrder[0]);
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'PT_ENABLE' }));
});

test('permission refusée : aucune activation', async () => {
  request.mockResolvedValue(false);
  await mountPopup();
  button('Autoriser cette boutique').click();
  await settle();
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'PT_ENABLE' }));
  expect(document.querySelector('#status')!.textContent).toContain('refusée');
});

test.each([{ id: 8, url: 'chrome://settings' }, { id: 8, url: record.url, incognito: true }, { id: 8, url: 'https://banque.example' }, {}])('onglet exclu : aucun accès %j', async tab => {
  (chrome.tabs.query as jest.Mock).mockResolvedValue([tab]);
  await mountPopup();
  expect(button('Autoriser cette boutique').disabled).toBe(true);
  expect(request).not.toHaveBeenCalled();
});

test('retrait par boutique disponible même sans onglet marchand actif', async () => {
  granted = ['https://boutique.example/*'];
  (chrome.tabs.query as jest.Mock).mockResolvedValue([]);
  await mountPopup();
  button('Retirer cette boutique').click();
  await settle();
  expect(remove).toHaveBeenCalledWith({ origins: ['https://boutique.example/*'] });
  expect(document.querySelector('#site-permissions')!.textContent).toContain('Aucune boutique');
});

test('une revérification explicite, puis extraction et PT_CHECK plats, état et pièce', async () => {
  await mountPopup();
  const verify = button('Revérifier une fois');
  verify.click(); verify.click();
  await settle();
  expect(send.mock.calls.filter(([m]) => m.type === 'PT_FETCH')).toEqual([[{ type: 'PT_FETCH', id: record.id }]]);
  expect(extractMeasuresForReplay).toHaveBeenCalledWith(expect.anything(), record.original.measures);
  expect(send).toHaveBeenCalledWith({ type: 'PT_CHECK', id: record.id, measures: { price: '59 €' } });
  expect(document.querySelector('#summary')!.textContent).toContain('1 promesse non tenue');
  expect(button('Revérification effectuée').disabled).toBe(true);
  const piece = pieceText(records[0], new Date('2026-12-14T11:00:00.000Z'));
  for (const text of ['49 €', '59 €', 'original-sha256', 'check-sha256', record.url, '2026-12-14T09:00:00.000Z', '2026-12-14T10:00:00.000Z', '2026-12-14T11:00:00.000Z']) expect(piece).toContain(text);
  expect(piece).toContain('ne certifie');
});

test('fetch refusé : recharge le constat inconnu, sans PT_CHECK ni nouvel essai', async () => {
  const normalSend = send.getMockImplementation()!;
  send.mockImplementation(async message => {
    if (message.type === 'PT_FETCH') {
      records[0].check = { at: '2026-12-14T10:00:00.000Z', status: 'unknown', reason: 'HTTP 403' };
      return { ok: false, error: 'HTTP 403' };
    }
    return normalSend(message);
  });
  await mountPopup();
  button('Revérifier une fois').click(); await settle();
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'PT_CHECK' }));
  expect(document.querySelector('#records')!.textContent).toContain('Indéterminé');
  expect(document.querySelector('#records')!.textContent).toContain('HTTP 403');
  expect(button('Revérification effectuée').disabled).toBe(true);
});

test('HTML sensible : PT_CHECK vide après fetch réussi', async () => {
  (extractMeasuresForReplay as jest.Mock).mockReturnValue({});
  await mountPopup();
  button('Revérifier une fois').click(); await settle();
  expect(send).toHaveBeenCalledWith({ type: 'PT_CHECK', id: record.id, measures: {} });
});

test('rejeu en template détaché, aucun script ou sous-document ajouté au popup', () => {
  const html = '<img src="https://tracker.example/pixel"><iframe src="https://tracker.example"></iframe><script>window.pwned=1</script><div itemprop="price">59</div>';
  parseReplay(html);
  const root = (extractMeasuresForReplay as jest.Mock).mock.calls[0][0];
  expect(root.nodeType).toBe(Node.DOCUMENT_FRAGMENT_NODE);
  expect(root.isConnected).toBe(false);
  expect(document.querySelector('img,iframe')).toBeNull();
  expect((window as any).pwned).toBeUndefined();
});

test('effacement confirmé dans le popup, registre seul', async () => {
  await mountPopup();
  button('Effacer le carnet').click();
  expect(send).not.toHaveBeenCalledWith({ type: 'PT_CLEAR' });
  button('Confirmer l’effacement').click(); await settle();
  expect(send).toHaveBeenCalledWith({ type: 'PT_CLEAR' });
  expect(document.querySelector('#records')!.textContent).toContain('Aucune promesse');
  expect(chrome.storage.local.clear).not.toHaveBeenCalled();
});

test('page paquet autonome, CSP bloque toutes les sous-ressources marchandes', () => {
  const html = readFileSync(join(__dirname, '../popup.html'), 'utf8');
  expect(html).toContain('<script src="popup.js" defer></script>');
  expect(html).toContain('href="popup.css"');
  expect(html).toContain("default-src 'none'");
  expect(html).toContain("connect-src 'none'");
  expect(html).toContain("img-src 'none'");
  expect(html).not.toMatch(/data-test|test-mode/);
});

test('la préparation encore en vol ne diffère pas le geste de permission', async () => {
  const normalSend = send.getMockImplementation()!;
  let finish!: (value: object) => void;
  send.mockImplementation(message => message.type === 'PT_PREPARE'
    ? new Promise(resolve => { finish = resolve; }) : normalSend(message));
  await mountPopup();
  button('Autoriser cette boutique').click();
  expect(request).toHaveBeenCalledTimes(1);
  finish({ ok: true });
  await settle();
});

test('le contexte prix reste distinct du constat et figure dans la pièce', async () => {
  records[0].priceHistory = { days: 30, lowest: '39 €', samples: 2, from: '2026-12-01T10:00:00.000Z', to: '2026-12-13T10:00:00.000Z' };
  await mountPopup();
  expect(document.querySelector('#records')!.textContent).toContain('plus bas observé 39 €');
  expect(document.querySelector('#records')!.textContent).toContain('Non revérifiée');
  expect(pieceText(records[0])).toContain('ce n’est pas le prix de référence légal');
});

test('export au clic : fichier texte local, contenu original et constat, sans message réseau', async () => {
  records[0].check = { at: '2026-12-14T10:00:00.000Z', status: 'same', hash: 'check-sha256', measures: { price: '49 €' } };
  const create = jest.fn().mockReturnValue('blob:local-piece');
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: jest.fn() });
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await mountPopup();
  button('Exporter la pièce').click(); await settle();
  expect(create).toHaveBeenCalledWith(expect.any(Blob));
  expect(create.mock.calls[0][0].type).toBe('text/plain;charset=utf-8');
  const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
  expect(anchor.href).toBe('blob:local-piece');
  expect(anchor.download).toMatch(/^symbiont-piece-.*\.txt$/);
  expect(send.mock.calls.map(([m]) => m.type)).toEqual(['PT_LIST']);
});

test('refus avant départ : le registre permet un nouvel essai', async () => {
  const normalSend = send.getMockImplementation()!;
  send.mockImplementation(message => message.type === 'PT_FETCH'
    ? Promise.resolve({ ok: false, error: 'Permission absente' }) : normalSend(message));
  await mountPopup();
  button('Revérifier une fois').click(); await settle();
  expect(button('Revérifier une fois').disabled).toBe(false);
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'PT_CHECK' }));
});

test('résumé sans zéro artificiel et carnet récent en premier', async () => {
  records.push({ ...record, id: 'later', original: { ...record.original, at: '2026-12-14T12:00:00.000Z', measures: { product: 'Dernier produit', price: '29 EUR' } } });
  await mountPopup();
  expect(document.querySelector('#summary')!.textContent).toContain('Aucun écart mesuré');
  expect(document.querySelector('#records article h3')!.textContent).toBe('Dernier produit');
  expect(document.body.textContent).toContain('tous ses ports');
  expect(pieceText(record)).toContain('URL, date et mesures');
});

test('extracteur réel : JSON-LD lu dans le template, scripts et images restent détachés', () => {
  const actual = jest.requireActual<typeof import('../extract')>('../extract');
  (extractMeasuresForReplay as jest.Mock).mockImplementation(actual.extractMeasuresForReplay);
  (isSensitiveDocument as jest.Mock).mockImplementation(actual.isSensitiveDocument);
  expect(parseReplay('<script type="application/ld+json">{"@type":"Product","name":"Lampe","offers":{"@type":"Offer","price":"49","priceCurrency":"EUR"}}</script><img src="https://tracker.example/pixel"><script>window.pwned=1</script>', { product: 'Lampe', price: '49 EUR' })).toEqual({ price: '49 EUR', product: 'Lampe' });
  expect(document.querySelector('img')).toBeNull();
  expect((window as any).pwned).toBeUndefined();
});

test('une baisse mesurée reste visible sans entrer dans le nombre de promesses non tenues', async () => {
  records[0].check = { at: '2026-12-14T10:00:00.000Z', status: 'changed', measures: { price: '39 EUR' } };
  await mountPopup();
  expect(document.querySelector('#summary')!.textContent).toContain('1 écart mesuré');
  expect(document.querySelector('#summary')!.textContent).not.toContain('1 promesse non tenue');
  expect(document.querySelector('#records')!.textContent).toContain('39 EUR');
  expect(document.querySelector('#active-shops')!.textContent).toContain('Aucune collecte active');
});

test('les explications sont dépliées à la première ouverture et repliées à la suivante', async () => {
  localStorage.clear();
  await mountPopup();
  expect(document.querySelector<HTMLDetailsElement>('.welcome')!.open).toBe(true);
  document.body.innerHTML = readFileSync(join(__dirname, '../popup.html'), 'utf8');
  await mountPopup();
  expect(document.querySelector<HTMLDetailsElement>('.welcome')!.open).toBe(false);
  localStorage.clear();
});

test('shipping annotation and factual unknown reason are readable in notebook and export', async () => {
  const shippingConflict = 'Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu.';
  records[0].original.measures = { price: '22 EUR', shippingConflict };
  records[0].check = { at: '2026-12-14T10:00:00.000Z', status: 'unknown', httpStatus: 200,
    reason: 'Identité du produit absente de l’une des observations ; comparaison non établie.',
    measures: { price: '22 EUR', shippingConflict } };
  await mountPopup();
  for (const text of [shippingConflict, records[0].check.reason!, 'Indéterminé', 'Réponse HTTP : 200']) {
    expect(document.querySelector('#records')!.textContent).toContain(text);
    expect(pieceText(records[0])).toContain(text);
  }
  expect(send.mock.calls.map(([m]) => m.type)).toEqual(['PT_LIST']);
});

test('replay delegates sensitive-page protection to the extractor exactly once', () => {
  (isSensitiveDocument as jest.Mock).mockReturnValue(true);
  parseReplay('<h1>Lampe</h1>', { product: 'Lampe' });
  expect(isSensitiveDocument).not.toHaveBeenCalled();
  expect(extractMeasuresForReplay).toHaveBeenCalledTimes(1);
});

test.each(['<input type="password">', '<input autocomplete="cc-number">', '<h1>Dossier médical</h1>'])('real replay extractor keeps its own sensitive guard: %s', sensitive => {
  const actual = jest.requireActual<typeof import('../extract')>('../extract');
  (extractMeasuresForReplay as jest.Mock).mockImplementation(actual.extractMeasuresForReplay);
  const html = '<script type="application/ld+json">{"@type":"Product","name":"Lampe","offers":{"@type":"Offer","price":"49","priceCurrency":"EUR"}}</script>';
  expect(parseReplay(html + sensitive, { product: 'Lampe', price: '49 EUR' })).toEqual({});
});
