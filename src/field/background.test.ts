import { webcrypto } from 'crypto';
import { createFieldWorker, MAX_HTML_BYTES } from './background';
import { Ledger } from './ledger';

const url = 'https://shop.example/product/a';
const measures = { product: 'SKU-A', price: '49 EUR' };
const extension = { id: 'test-extension-id', url: 'chrome-extension://test-extension-id/popup.html', origin: 'chrome-extension://test-extension-id' };
const content = { id: extension.id, url, origin: 'https://shop.example', frameId: 0, tab: { id: 12, url, incognito: false, active: true } };
let api: any;
let ledger: Ledger;
let worker: ReturnType<typeof createFieldWorker>;
let request: jest.Mock;
let registrations: any[];
function htmlResponse(html = '<p>offer</p>', headers: Record<string, string> = {}) {
  const bytes = new TextEncoder().encode(html);
  let sent = false;
  return {
    ok: true, url, redirected: false, status: 200,
    headers: { get: (name: string) => ({ 'content-type': 'text/html; charset=utf-8', ...headers }[name] || null) },
    body: { getReader: () => ({ read: async () => sent ? { done: true } : (sent = true, { done: false, value: bytes }), cancel: async () => undefined, releaseLock: jest.fn() }) },
  };
}
beforeEach(() => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  let state: any = {};
  registrations = [];
  let session: any = {};
  ledger = new Ledger({ get: async () => JSON.parse(JSON.stringify(state)), set: async value => { state = JSON.parse(JSON.stringify(value)); } }, Date.now,
    { get: async () => JSON.parse(JSON.stringify(session)), set: async value => { session = JSON.parse(JSON.stringify(value)); } });
  api = {
    runtime: { id: extension.id, getURL: (path: string) => `chrome-extension://${extension.id}/${path}` },
    permissions: { contains: jest.fn(async () => true) },
    tabs: { get: jest.fn(async () => content.tab) },
    scripting: {
      getRegisteredContentScripts: jest.fn(async () => registrations),
      registerContentScripts: jest.fn(async (scripts: any[]) => { registrations.push(...scripts); }),
      updateContentScripts: jest.fn(async () => undefined),
      unregisterContentScripts: jest.fn(async ({ ids }: any) => { registrations = registrations.filter(r => !ids.includes(r.id)); }),
      executeScript: jest.fn(async () => []),
    },
  };
  request = jest.fn(async () => htmlResponse());
  worker = createFieldWorker(api, ledger, request);
});

test('only own extension pages can enable, read, clear, check or fetch', async () => {
  for (const type of ['PT_PREPARE', 'PT_ENABLE', 'PT_LIST', 'PT_CLEAR', 'PT_CHECK', 'PT_FETCH']) {
    expect(await worker.handle({ type, tabId: 12, id: 'x', measures }, content)).toMatchObject({ ok: false });
    expect(await worker.handle({ type }, { ...extension, id: 'other' })).toMatchObject({ ok: false });
    expect(await worker.handle({ type }, { ...extension, url: 'https://evil.example' })).toMatchObject({ ok: false });
  }
  expect(request).not.toHaveBeenCalled();
});

test('prepare survives popup closing and worker recreation; onAdded activates only the exact pending page', async () => {
  api.permissions.contains.mockResolvedValue(false);
  expect(await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension)).toEqual({ ok: true });
  expect(await ledger.pendingActivation()).toMatchObject({ tabId: 12, url, origin: 'https://shop.example' });
  expect(api.scripting.executeScript).not.toHaveBeenCalled();
  worker = createFieldWorker(api, ledger, request);
  api.permissions.contains.mockResolvedValue(true);
  await worker.permissionsAdded();
  expect(api.scripting.executeScript).toHaveBeenCalledTimes(1);
  expect(await ledger.pendingActivation()).toBeNull();
  expect(await ledger.origins()).toEqual(['https://shop.example']);
});

test('onAdded arriving before prepare, or already granted permission, completes from prepare itself', async () => {
  await worker.permissionsAdded();
  expect(api.scripting.executeScript).not.toHaveBeenCalled();
  expect(await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension)).toEqual({ ok: true });
  expect(api.scripting.executeScript).toHaveBeenCalledTimes(1);
});

test.each(['navigation', 'private', 'expired', 'closed'])('pending activation refuses %s and removes intent', async reason => {
  api.permissions.contains.mockResolvedValue(false);
  await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension);
  if (reason === 'navigation') api.tabs.get.mockResolvedValue({ ...content.tab, url: 'https://shop.example/product/b' });
  if (reason === 'private') api.tabs.get.mockResolvedValue({ ...content.tab, incognito: true });
  if (reason === 'closed') api.tabs.get.mockRejectedValue(new Error('closed'));
  if (reason === 'expired') await ledger.prepare({ tabId: 12, url, origin: 'https://shop.example', at: Date.now() - 120_001 });
  api.permissions.contains.mockResolvedValue(true);
  await worker.permissionsAdded();
  expect(api.scripting.executeScript).not.toHaveBeenCalled();
  expect(await ledger.pendingActivation()).toBeNull();
  expect(await ledger.origins()).toEqual([]);
});

test('permission pattern has no port while consent and injection retain the exact port', async () => {
  api.tabs.get.mockResolvedValue({ ...content.tab, url: 'http://localhost:8123/product' });
  expect(await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension)).toEqual({ ok: true });
  expect(api.permissions.contains).toHaveBeenCalledWith({ origins: ['http://localhost/*'] });
  expect(await ledger.origins()).toEqual(['http://localhost:8123']);
  expect(registrations[0].matches).toEqual(['http://localhost:8123/*']);
});

test('explicit enable registers persistent content once and injects current active page', async () => {
  expect(await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension)).toMatchObject({ ok: true });
  expect(registrations).toHaveLength(1);
  expect(registrations[0]).toMatchObject({ matches: ['https://shop.example/*'], js: ['content/index.js'], persistAcrossSessions: true, allFrames: false });
  expect(api.scripting.executeScript).toHaveBeenCalledWith({ target: { tabId: 12, frameIds: [0] }, files: ['content/index.js'] });
  await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension);
  expect(registrations).toHaveLength(1);
  expect(api.scripting.registerContentScripts).toHaveBeenCalledTimes(1);
});

test('capture derives URL from verified sender tab and requires normal top frame, current URL, consent and permission', async () => {
  expect(await worker.handle({ type: 'PT_CAPTURE', measures }, content)).toMatchObject({ ok: false });
  await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension);
  for (const sender of [extension, { ...content, frameId: 1 }, { ...content, tab: { ...content.tab, incognito: true } }, { ...content, url: 'https://shop.example/other' }]) {
    expect(await worker.handle({ type: 'PT_CAPTURE', measures }, sender)).toMatchObject({ ok: false });
  }
  expect(await worker.handle({ type: 'PT_CAPTURE', measures, url: 'https://evil.example' }, content)).toMatchObject({ ok: true });
  expect((await ledger.list())[0]?.url).toBe(url);
  api.permissions.contains.mockResolvedValue(false);
  expect(await worker.handle({ type: 'PT_CAPTURE', measures }, content)).toMatchObject({ ok: false });
  expect(await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension)).toMatchObject({ ok: false });
});

test('navigation after an attested main-frame click does not discard its original promise', async () => {
  await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension);
  api.tabs.get.mockResolvedValue({ ...content.tab, url: 'https://shop.example/confirmation' });
  expect(await worker.handle({ type: 'PT_CAPTURE', measures }, content)).toMatchObject({ ok: true });
  expect((await ledger.list())[0]?.url).toBe(url);
});

test('PT_LIST exposes active ledger consent, not all browser permissions', async () => {
  expect(await worker.handle({ type: 'PT_LIST' }, extension)).toEqual({ ok: true, records: [], origins: [] });
  await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension);
  expect(await worker.handle({ type: 'PT_LIST' }, extension)).toMatchObject({ ok: true, origins: ['https://shop.example'] });
  api.permissions.contains.mockResolvedValue(false);
  expect(await worker.handle({ type: 'PT_LIST' }, extension)).toMatchObject({ ok: true, origins: [] });
});

test('restart/update reconciles only ledger consent and removes revoked/stale registrations', async () => {
  await ledger.consent('https://shop.example');
  registrations = [{ id: 'pt_stale', matches: ['https://other.example/*'] }, { id: 'unrelated' }];
  await worker.reconcile();
  expect(registrations.map(r => r.id)).toContain('unrelated');
  expect(registrations.some(r => r.id === 'pt_stale')).toBe(false);
  expect(registrations.filter(r => r.id.startsWith('pt_'))).toHaveLength(1);
  api.permissions.contains.mockResolvedValue(false);
  await worker.reconcile();
  expect(await ledger.origins()).toEqual([]);
  expect(registrations).toEqual([{ id: 'unrelated' }]);
});

test('one exact explicit fetch with no credentials, redirect, referrer or cache; check then records differences', async () => {
  await worker.handle({ type: 'PT_ENABLE', tabId: 12 }, extension);
  await worker.handle({ type: 'PT_CAPTURE', measures }, content);
  const id = (await ledger.list())[0]!.id;
  expect(await worker.handle({ type: 'PT_CHECK', id, measures }, extension)).toMatchObject({ ok: false });
  expect(await worker.handle({ type: 'PT_FETCH', id }, extension)).toEqual({ ok: true, html: '<p>offer</p>' });
  expect(request).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', referrer: '', referrerPolicy: 'no-referrer' }));
  expect(await worker.handle({ type: 'PT_CHECK', id, measures: { ...measures, price: '55 EUR' } }, extension)).toMatchObject({ ok: true });
  expect((await ledger.list())[0]?.check?.status).toBe('changed');
  expect(await worker.handle({ type: 'PT_FETCH', id }, extension)).toMatchObject({ ok: false });
  expect(request).toHaveBeenCalledTimes(1);
  expect(await worker.handle({ type: 'PT_FETCH', id: 'unvisited' }, extension)).toMatchObject({ ok: false });
});

test.each([
  ['network', 'Échec de la requête ; cause réseau inconnue.'],
  ['mime', 'Le type de la réponse n’est pas HTML ; aucune mesure extraite.'],
  ['length', 'La réponse dépasse la limite de 1 000 000 octets ; aucune mesure extraite.'],
  ['stream', 'La réponse dépasse la limite de 1 000 000 octets ; aucune mesure extraite.'],
  ['redirect', 'La réponse ne correspond pas à la page exacte ; aucune mesure extraite.'],
  ['status', 'Réponse HTTP 403 non OK ; aucune mesure extraite.'],
  ['charset', 'L’encodage de la réponse n’est pas pris en charge ; aucune mesure extraite.'],
  ['empty', 'La réponse est vide ; aucune mesure extraite.'],
])('fetch failure %s persists its factual reason and consumes attempt', async (failure, reason) => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture(url, measures);
  const response = htmlResponse();
  if (failure === 'network') request.mockRejectedValue(new Error('secret remote detail https://private.example/?token=secret'));
  if (failure === 'charset') request.mockResolvedValue(htmlResponse('x', { 'content-type': 'text/html;charset=iso-8859-1' }));
  if (failure === 'empty') request.mockResolvedValue({ ...response, body: null });
  if (failure === 'mime') request.mockResolvedValue(htmlResponse('{}', { 'content-type': 'application/json' }));
  if (failure === 'length') request.mockResolvedValue(htmlResponse('x', { 'content-length': String(MAX_HTML_BYTES + 1) }));
  if (failure === 'stream') request.mockResolvedValue(htmlResponse('x'.repeat(MAX_HTML_BYTES + 1)));
  if (failure === 'redirect') request.mockResolvedValue({ ...response, redirected: true, url: 'https://evil.example/' });
  if (failure === 'status') request.mockResolvedValue({ ...response, ok: false, status: 403 });
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toMatchObject({ ok: false });
  if (failure === 'status') expect((await ledger.list())[0]?.check).toMatchObject({ httpStatus: 403, status: 'unknown' });
  expect((await ledger.list())[0]?.check).toMatchObject({ status: 'unknown', reason });
  expect(JSON.stringify(await ledger.list())).not.toContain('secret remote detail');
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toMatchObject({ ok: false });
  expect(request).toHaveBeenCalledTimes(1);
});

test('sensitive and unvisited URLs are never fetched; clear removes consent and registrations', async () => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture('https://shop.example/account?token=secret', measures);
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toMatchObject({ ok: false });
  expect(request).not.toHaveBeenCalled();
  await worker.reconcile();
  expect(await worker.handle({ type: 'PT_CLEAR' }, extension)).toEqual({ ok: true });
  expect(await ledger.origins()).toEqual([]);
  expect(await ledger.list()).toEqual([]);
  expect(registrations).toEqual([]);
});

test.each(['PT_CLEAR', 'revoke'])('in-flight fetch is aborted by %s and cannot restore a successful check', async action => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture(url, measures);
  let release!: (value: any) => void;
  let started!: () => void;
  const fetching = new Promise<void>(resolve => { started = resolve; });
  request.mockImplementation(() => new Promise(resolve => { release = resolve; started(); }));
  const pending = worker.handle({ type: 'PT_FETCH', id: row.id }, extension);
  await fetching;
  if (action === 'PT_CLEAR') await worker.handle({ type: 'PT_CLEAR' }, extension);
  else { api.permissions.contains.mockResolvedValue(false); await worker.permissionsRemoved(); }
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  release(htmlResponse());
  expect(await pending).toMatchObject({ ok: false });
  if (action === 'PT_CLEAR') expect(await ledger.list()).toEqual([]);
  else expect((await ledger.list())[0]?.check?.status).toBe('unknown');
});

test('permission revocation drops session intent and retained authorization', async () => {
  api.permissions.contains.mockResolvedValue(false);
  await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension);
  await worker.permissionsRemoved();
  expect(await ledger.pendingActivation()).toBeNull();
  api.permissions.contains.mockResolvedValue(true);
  await worker.permissionsAdded();
  expect(api.scripting.executeScript).not.toHaveBeenCalled();
});

test('tracking is absent from session intent, retained URL and the only replay request', async () => {
  const page = url + '?utm_source=special-newsletter&fbclid=private-click';
  api.tabs.get.mockResolvedValue({ ...content.tab, url: page });
  api.permissions.contains.mockResolvedValue(false);
  await worker.handle({ type: 'PT_PREPARE', tabId: 12 }, extension);
  expect((await ledger.pendingActivation())?.url).toBe(url);
  api.permissions.contains.mockResolvedValue(true);
  await worker.permissionsAdded();
  const reply = await worker.handle({ type: 'PT_CAPTURE', measures }, { ...content, url: page, tab: { ...content.tab, url: page } });
  expect(reply.ok).toBe(true);
  const [record] = await ledger.list();
  expect(record.url).toBe(url);
  expect(request).not.toHaveBeenCalled();
  await worker.handle({ type: 'PT_FETCH', id: record.id }, extension);
  expect(request.mock.calls[0][0]).toBe(url);
});

test('invalid UTF-8 is distinguished from stream failure without retaining decoder details', async () => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture(url, measures);
  const cancel = jest.fn(async () => undefined);
  const releaseLock = jest.fn();
  request.mockResolvedValue({ ...htmlResponse(), body: { getReader: () => ({
    read: async () => ({ done: false, value: new Uint8Array([0xc3, 0x20]) }), cancel, releaseLock,
  }) } });
  const reason = 'La réponse contient du texte UTF-8 invalide ; aucune mesure extraite.';
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toEqual({ ok: false, error: reason });
  expect((await ledger.list())[0]?.check).toMatchObject({ status: 'unknown', httpStatus: 200, reason });
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(releaseLock).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test('a rejected stream is an unknown network cause even if its message mimics a known diagnostic', async () => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture(url, measures);
  request.mockResolvedValue({ ...htmlResponse(), body: { getReader: () => ({
    read: async () => { throw new Error('La réponse dépasse la limite de 1 000 000 octets ; aucune mesure extraite. secret'); },
    cancel: async () => undefined, releaseLock: jest.fn(),
  }) } });
  const reason = 'Échec de la requête ; cause réseau inconnue.';
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toEqual({ ok: false, error: reason });
  expect((await ledger.list())[0]?.check).toMatchObject({ status: 'unknown', httpStatus: 200, reason });
  expect(JSON.stringify(await ledger.list())).not.toContain('secret');
});

test('streamed UTF-8 crossing chunk boundaries remains readable', async () => {
  await ledger.consent('https://shop.example');
  const row = await ledger.capture(url, measures);
  const chunks = [new Uint8Array([0xc3]), new Uint8Array([0xa9])];
  request.mockResolvedValue({ ...htmlResponse(), body: { getReader: () => ({
    read: async () => chunks.length ? { done: false, value: chunks.shift() } : { done: true },
    cancel: async () => undefined, releaseLock: jest.fn(),
  }) } });
  expect(await worker.handle({ type: 'PT_FETCH', id: row.id }, extension)).toEqual({ ok: true, html: 'é' });
});
