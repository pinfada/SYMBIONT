import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { enableShop, openNotebook } from './training-notebook';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const sha = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
// Fulfil the actual extension worker GET at CDP request stage. Never call fetch,
// an extractor, a capture message, or storage.set from this harness.
async function workerResponses(context: BrowserContext, worker: Worker, url: string, html: string) {
  const browser = await context.browser()!.newBrowserCDPSession();
  const targets = await browser.send('Target.getTargets');
  const target = targets.targetInfos.find(t => t.type === 'service_worker' && t.url === worker.url())!;
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId: target.targetId });
  let sequence = 0, armed = false;
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  const audit = { fulfilled: [] as any[], blocked: [] as any[], errors: [] as string[] };
  function command(method: string, params = {}) {
    const id = ++sequence;
    return new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(Error('Worker CDP timeout: ' + method)); }, 5000);
      pending.set(id, { resolve, reject, timer });
      browser.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(reject);
    });
  }
  browser.on('Target.receivedMessageFromTarget', event => {
    if (event.sessionId !== sessionId) return;
    const message = JSON.parse(event.message);
    if (message.id) {
      const item = pending.get(message.id);
      if (!item) return;
      clearTimeout(item.timer); pending.delete(message.id);
      if (message.error) item.reject(Error(message.error.message)); else item.resolve(message.result);
    } else if (message.method === 'Fetch.requestPaused') {
      const p = message.params;
      const headers = Object.keys(p.request.headers).map(k => k.toLowerCase());
      const item = { url: p.request.url, method: p.request.method, cookie: headers.includes('cookie'),
        referer: headers.includes('referer'), at: new Date().toISOString() };
      const permitted = armed && !audit.fulfilled.length && item.url === url && item.method === 'GET';
      if (permitted) audit.fulfilled.push({ ...item, responseSha256: sha(html), status: 200 });
      else audit.blocked.push(item);
      const params = permitted ? { requestId: p.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body: Buffer.from(html).toString('base64') }
        : { requestId: p.requestId, errorReason: 'BlockedByClient' };
      command(permitted ? 'Fetch.fulfillRequest' : 'Fetch.failRequest', params).catch(e => audit.errors.push(e.message));
    }
  });
  await command('Fetch.enable', { patterns: [{ urlPattern: 'http*', requestStage: 'Request' }] });
  return { audit, arm() { if (armed) throw Error('A single replay is allowed'); armed = true; },
    async close() { for (const p of pending.values()) clearTimeout(p.timer); await browser.detach(); } };
}

export interface TrainingCase {
  name: string; url: string; html: string; replayHtml?: string; selector: string;
  resources?: Record<string, { type: string; file: string; sha256: string }>;
  copyDir?: string; provenance?: any;
}

export async function playTraining(sample: TrainingCase) {
  if (!process.env.FIELD_DISPLAY || process.env.DISPLAY !== process.env.FIELD_DISPLAY) throw Error('Isolated display required');
  const extension = path.resolve(process.env.FIELD_EXTENSION_DIR || 'dist');
  const root = process.env.TRAINING_OUT || await mkdtemp(path.join(tmpdir(), 'pt-training-'));
  const out = path.join(root, sample.name);
  await mkdir(out, { recursive: true });
  const profile = await mkdtemp(path.join(tmpdir(), 'pt-training-profile-'));
  const result: any = { name: sample.name, url: sample.url, startedAt: new Date().toISOString(),
    provenance: sample.provenance, pageSha256: sha(sample.html), replaySha256: sha(sample.replayHtml || sample.html),
    profile, display: process.env.DISPLAY, pageRequests: [], clicks: [] };
  let context: BrowserContext | undefined;
  let gate: Awaited<ReturnType<typeof workerResponses>> | undefined;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH, channel: 'chromium', headless: false,
      viewport: { width: 1280, height: 900 }, locale: 'fr-FR', serviceWorkers: 'block',
      args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension,
        '--disable-gpu', '--disable-webgpu', '--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'],
    });
    result.chromium = context.browser()!.version();
    await context.routeWebSocket('**/*', socket => socket.close());
    let usedDocument = false;
    await context.route(/^https?:/,  async route => {
      const req = route.request();
      const item = { url: req.url(), method: req.method(), type: req.resourceType(), served: false };
      result.pageRequests.push(item);
      if (!usedDocument && req.method() === 'GET' && req.url() === sample.url && req.resourceType() === 'document') {
        usedDocument = true; item.served = true;
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: sample.html,
          headers: { 'Content-Security-Policy': "script-src 'none'; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'" } });
      } else if (sample.copyDir && req.method() === 'GET' && ['stylesheet', 'font', 'image'].includes(req.resourceType()) && sample.resources?.[req.url()]) {
        const resource = sample.resources[req.url()];
        const file = path.resolve(sample.copyDir, resource.file);
        if (!file.startsWith(path.resolve(sample.copyDir) + path.sep)) throw Error('Resource outside archive');
        const bytes = await readFile(file);
        if (sha(bytes) !== resource.sha256) throw Error('Archived resource hash mismatch');
        item.served = true;
        await route.fulfill({ status: 200, contentType: resource.type, body: bytes });
      } else await route.abort('blockedbyclient');
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    gate = await workerResponses(context, worker, sample.url, sample.replayHtml || sample.html);
    result.workerNetwork = gate.audit;
    const page = context.pages()[0];
    await page.goto(sample.url, { waitUntil: 'domcontentloaded' });
    const control = page.locator(sample.selector);
    await expect(control).toHaveCount(1);
    await expect(control).toBeVisible();
    await enableShop(context, worker, page);
    result.active = await worker.evaluate(async url => {
      const tab = (await chrome.tabs.query({})).find(t => t.url === url)!;
      return (await chrome.scripting.executeScript({ target: { tabId: tab.id! },
        func: () => (globalThis as any).__symbiontParoleTenueInstalled === true }))[0]?.result;
    }, sample.url);
    expect(result.active).toBe(true);
    const notebook = await openNotebook(context, worker);
    const list = () => notebook.evaluate(() => chrome.runtime.sendMessage({ type: 'PT_LIST' }));
    expect((await list()).records).toHaveLength(0);
    await page.bringToFront();
    await control.scrollIntoViewIfNeeded();
    result.visible = await control.evaluate(e => ({ button: e.textContent?.trim(),
      headings: [...document.querySelectorAll('h1')].map(h => h.textContent?.trim()),
      context: (e.closest('section,article,form') as HTMLElement)?.innerText,
      priceLines: document.body.innerText.split('\n').map(s => s.trim()).filter(s => /€|prix habituel|livraison offerte/i.test(s)).slice(0,100) }));
    await page.screenshot({ path: path.join(out, 'before-click.png') });
    await page.evaluate(() => {
      (globalThis as any).__trainingClicks = [];
      document.addEventListener('click', event => {
        (globalThis as any).__trainingClicks.push({ trusted: event.isTrusted, at: new Date().toISOString() });
        event.preventDefault();
      }, true);
    });
    await control.click({ timeout: 5000 });
    result.clicks = await page.evaluate(() => (globalThis as any).__trainingClicks);
    expect(result.clicks.some((c: any) => c.trusted)).toBe(true);
    await page.waitForTimeout(1000);
    result.capture = await list();
    await notebook.reload();
    await expect(notebook.locator('#records')).toBeVisible();
    await notebook.screenshot({ path: path.join(out, 'notebook-capture.png'), fullPage: true });
    expect(result.capture.records.length).toBeLessThanOrEqual(1);
    if (result.capture.records.length) {
      const record = result.capture.records[0];
      expect(record.url).toBe(sample.url);
      for (const tab of context.pages()) if (tab !== notebook) await tab.close();
      gate.arm();
      await notebook.getByRole('button', { name: 'Revérifier une fois', exact: true }).click();
      await expect.poll(async () => (await list()).records[0]?.check, { timeout: 15000 }).toBeTruthy();
      result.readBack = await list();
      expect(gate.audit.fulfilled).toHaveLength(1);
      expect(gate.audit.fulfilled[0]).toMatchObject({ method: 'GET', cookie: false, referer: false, status: 200 });
      expect(result.readBack.records[0].check.httpStatus).toBe(200);
      await expect(notebook.getByRole('button', { name: 'Revérification effectuée', exact: true })).toBeDisabled();
      const download = notebook.waitForEvent('download');
      await notebook.getByRole('button', { name: 'Exporter la pièce', exact: true }).click();
      await (await download).saveAs(path.join(out, 'piece.txt'));
      await notebook.screenshot({ path: path.join(out, 'notebook-after-replay.png'), fullPage: true });
      const receipt = await readFile(path.join(out, 'piece.txt'), 'utf8');
      for (const observation of [record.original, result.readBack.records[0].check]) {
        if (observation.hash) expect(receipt).toContain(observation.hash);
        else {
          expect(observation.status).toBe('unknown');
          expect(receipt).toContain(observation.reason);
        }
        expect(receipt).toContain(observation.at);
      }
    }
    expect(gate.audit.blocked).toEqual([]);
    expect(gate.audit.errors).toEqual([]);
    result.complete = true;
  } catch (error) {
    result.error = String(error);
    throw error;
  } finally {
    if (gate) await gate.close().catch(() => undefined);
    if (context) await context.close();
    await rm(profile, { recursive: true, force: true });
    result.closedAt = new Date().toISOString();
    await writeFile(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
  }
  return result;
}
