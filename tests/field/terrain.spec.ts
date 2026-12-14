import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openShop, sensitiveCases } from './shop';
import { variants } from './variants';

async function openProfile(dir: string, netLog: string) {
  const extension = path.resolve(process.env.FIELD_EXTENSION_DIR || 'dist');
  return chromium.launchPersistentContext(dir, {
    executablePath: process.env.CHROMIUM_PATH,
    channel: 'chromium',
    headless: false,
    args: [
      '--load-extension=' + extension, '--disable-extensions-except=' + extension,
      '--disable-gpu', '--disable-software-rasterizer', '--disable-webgpu', '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
      '--log-net-log=' + netLog,
    ],
  });
}

// Le vrai popup n'est pas un onglet Playwright. CDP actionne le bouton de la
// barre Chrome, puis le bouton de consentement du popup effectivement affiché.
async function enableShop(context: BrowserContext, worker: Worker, tab: Page, inspectWelcome = false) {
  const id = new URL(worker.url()).host;
  const browser = await context.browser()!.newBrowserCDPSession();
  try {
    const manager = await context.newPage();
    try {
      await manager.goto('chrome://extensions/shortcuts');
      await manager.evaluate(async extensionId => {
        await (chrome as any).developerPrivate.updateExtensionCommand({
          extensionId, commandName: '_execute_action', keybinding: 'Alt+Shift+Y',
        });
      }, id);
    } finally { await manager.close(); }
    await tab.bringToFront();
    execFileSync('python3', ['tests/field/chrome-display.py', '--open-action']);
    const popupUrl = 'chrome-extension://' + id + '/popup.html';
    const findPopup = async () => (await browser.send('Target.getTargets')).targetInfos.find(t => t.url === popupUrl);
    await expect.poll(findPopup).toBeTruthy();
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId: (await findPopup())!.targetId });
    let count = 0;
    async function evaluate(expression: string, userGesture = false) {
      const command = ++count;
      const response = new Promise<any>(resolve => {
        function receive(event: { sessionId: string; message: string }) {
          const message = JSON.parse(event.message);
          if (event.sessionId === sessionId && message.id === command) {
            browser.off('Target.receivedMessageFromTarget', receive);
            resolve(message.result?.result?.value);
          }
        }
        browser.on('Target.receivedMessageFromTarget', receive);
      });
      await browser.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({
        id: command, method: 'Runtime.evaluate', params: { expression, userGesture, returnByValue: true },
      }) });
      return response;
    }
    await expect.poll(() => evaluate("document.querySelector('#enable-site:not(:disabled)')?.getClientRects().length")).toBeTruthy();
    if (inspectWelcome) expect.soft(await evaluate("document.querySelector('details.welcome')?.open")).toBe(true);
    await evaluate("document.querySelector('#enable-site').click()", true);
    // Selon la version de Chromium, le popup se ferme ou reste ouvert derrière
    // la boîte native. Le registre doit activer la boutique dans les deux cas.
    await new Promise(resolve => setTimeout(resolve, 750));
    execFileSync('python3', ['tests/field/chrome-display.py', '--confirm-permission']);
    await expect.poll(() => worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts()).length)).toBe(1);
  } finally { await browser.detach(); }
}

async function openNotebook(context: BrowserContext, worker: Worker) {
  const waiting = context.waitForEvent('page');
  await worker.evaluate(async () => {
    await chrome.tabs.create({ active: false, url: chrome.runtime.getManifest().action!.default_popup! });
  });
  const popup = await waiting;
  await popup.waitForLoadState();
  return popup;
}

async function inShop(run: (context: BrowserContext, worker: Worker, tab: Page, shop: Awaited<ReturnType<typeof openShop>>) => Promise<void>) {
  const dir = await mkdtemp(path.join(tmpdir(), 'symbiont-terrain-'));
  const netLog = path.join(dir, 'reseau.json');
  const shop = await openShop();
  const context = await openProfile(dir, netLog);
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const tab = context.pages()[0];
    await run(context, worker, tab, shop);
    await context.close();
    const log = JSON.parse(await readFile(netLog, 'utf8'));
    const network = log.events.map((e: any) => e.params).filter(Boolean);
    // Inclut aussi les tentatives bloquées avant d'atteindre un serveur.
    const extensionOrigin = worker.url().split('/').slice(0, 3).join('/');
    const fromExtension = network.filter((p: any) =>
      /^(https?|wss?):/.test(p.url || '') && (JSON.stringify(p).includes(extensionOrigin) || p.initiator === shop.origin)
        && !p.url.startsWith(shop.origin + '/'));
    expect(fromExtension).toEqual([]);
    const datagrams = log.events.filter((e: any) => e.type === log.constants.logEventTypes.UDP_BYTES_SENT);
    expect(datagrams).toEqual([]);
    expect(JSON.stringify(network)).not.toMatch(/symbiont-ytla\.onrender\.com|stun[0-9]*\.l\.google\.com/);
  } finally {
    await context.close();
    await shop.close();
    await rm(dir, { recursive: true, force: true });
  }
}

test('dix visites silencieuses, carnet ouvert, boutique autorisée', async () => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/lecture/1');
    await enableShop(context, worker, tab);
    const popup = await openNotebook(context, worker);
    const requests: string[] = [];
    context.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.method() + ' ' + r.url()); });
    for (let n = 2; n <= 10; n++) await tab.goto(shop.origin + '/lecture/' + n);
    // L’ancien contrôleur faisait un HEAD toutes les cinq secondes.
    await new Promise(resolve => setTimeout(resolve, 5500));
    expect(shop.visits.map(v => v.method + ' ' + v.path)).toEqual(
      Array.from({ length: 10 }, (_, n) => 'GET /lecture/' + (n + 1)));
    expect(requests).toEqual(Array.from({ length: 9 }, (_, n) => 'GET ' + shop.origin + '/lecture/' + (n + 2)));
    await expect(popup.locator('#records article')).toHaveCount(0);
  });
});

for (const pass of [1, 2]) {
  test('engagement → pièce datée sans WebGPU · profil ' + pass, async () => {
    await inShop(async (context, worker, tab, shop) => {
      await tab.goto(shop.origin + '/panier');
      expect(await tab.evaluate(async () => !!(await navigator.gpu?.requestAdapter()))).toBe(false);
      await enableShop(context, worker, tab);
      // Un premier engagement à 39,90 € constitue une vraie observation du carnet.
      await tab.getByRole('button', { name: 'Réserver' }).click();
      await expect(tab.getByRole('button', { name: 'Commander' })).toBeVisible();
      await context.addCookies([{ name: 'panier', value: 'fixture', url: shop.origin }]);
      await expect(tab.locator('#timer')).toHaveText(/09:5[0-5]/, { timeout: 8500 });
      await tab.getByRole('button', { name: 'Commander' }).click();
      await expect(tab).toHaveURL(shop.origin + '/confirmation');
      let popup = await openNotebook(context, worker);
      await popup.locator('article').filter({ hasText: '49.90 EUR' }).getByRole('button', { name: 'Revérifier une fois' }).click();
      await expect(popup.locator('#summary')).toContainText('1 promesse non tenue');
      await popup.close();
      popup = await openNotebook(context, worker);
      await expect(popup.locator('#summary')).toContainText('1 promesse non tenue');
      const download = popup.waitForEvent('download');
      await popup.locator('article').filter({ hasText: 'Écart mesuré' }).getByRole('button', { name: 'Exporter la pièce' }).click();
      const file = await (await download).path();
      const receipt = await readFile(file!, 'utf8');
      const dates = [...receipt.matchAll(/^Date : (.+)$/gm)].map(match => Date.parse(match[1]));
      expect(dates).toHaveLength(2);
      expect(dates[1]).toBeGreaterThanOrEqual(dates[0]);
      expect(receipt).toContain('49.90 EUR');
      expect(receipt).toContain('79.90 EUR');
      expect(receipt).toMatch(/plus bas observé 39[.,]9(?:0)? EUR/i);
      expect(receipt).toContain('Frais de livraison : 0 EUR');
      expect(receipt).toContain('Frais de livraison : 4.90 EUR');
      expect(receipt).toContain('Annulation gratuite sous 14 jours');
      expect(receipt).toContain('Annulation payante sous 7 jours');
      expect(new Set(receipt.match(/[0-9a-f]{64}/g)).size).toBe(2);
      if (process.env.FIELD_SAMPLE_RECEIPT && pass === 2) await writeFile(process.env.FIELD_SAMPLE_RECEIPT, receipt);
      const visits = shop.visits.filter(v => v.path === '/panier');
      expect(visits).toHaveLength(3);
      expect(visits[2]).toMatchObject({ method: 'GET', cookie: undefined, referer: undefined });
    });
  });
}

// Valeurs attendues indépendantes de l'extracteur : le panier vaut son total,
// pas le premier article ni les frais. La fiche classique ne promet aucun retour.
const usual = {
  price: '49.90 EUR', crossedPrice: '79.90 EUR', product: 'Casque Atelier',
  fees: 'Frais de livraison : 0 EUR', terms: 'Annulation gratuite sous 14 jours',
};
const variantCases = {
  temoin: { button: 'Commander', measures: usual },
  utm: { button: 'Commander', measures: usual },
  'connexion-masquee': { button: 'Commander', measures: usual },
  'ajouter-au-panier': { button: 'Ajouter au panier', measures: usual },
  'passer-la-commande': { button: 'Passer la commande', measures: usual },
  'valider-et-payer': { button: 'Valider et payer', measures: usual },
  'paiement-securise': { button: 'Procéder au paiement', measures: usual },
  'panier-deux-articles': { button: 'Commander', measures: {
    price: '59.80 EUR', fees: 'Livraison gratuite', terms: 'Annulation gratuite sous 14 jours',
  } },
  'mise-en-page-tableau': { button: 'Payer 54,80 €', measures: {
    price: '54.80 EUR', fees: 'Livraison : 4.90 EUR', terms: 'Retour gratuit pendant 30 jours',
  } },
  'fiche-produit-classique': { button: 'Acheter maintenant', measures: {
    price: '49.90 EUR', crossedPrice: '79.90 EUR', fees: 'Livraison gratuite',
  } },
};
type Captured = {
  url: string;
  original: { at: string; hash: string; measures: Record<string, string> };
  check?: { status: string; unkept?: boolean; measures?: Record<string, string> };
};
async function storedRecords(worker: Worker): Promise<Captured[]> {
  return worker.evaluate(async () => (await chrome.storage.local.get('pt_ledger_v1')).pt_ledger_v1?.records || []);
}
async function extensionStorage(worker: Worker) {
  return worker.evaluate(async () => ({
    local: await chrome.storage.local.get(null), session: await chrome.storage.session.get(null),
    sync: await chrome.storage.sync.get(null),
  }));
}
const tracking = /utm_|newsletter|gclid|fbclid|secret-fixture/i;

for (const name of Object.keys(variantCases) as (keyof typeof variantCases)[]) {
  test('variante PJ · ' + name, async ({}, info) => {
    await inShop(async (context, worker, tab, shop) => {
      const fixture = variants[name];
      const expected = variantCases[name];
      // Autoriser depuis une page neutre : les exclusions de capture doivent
      // encore fonctionner lorsque toute l'origine a déjà été consentie.
      await tab.goto(shop.origin + '/lecture/autorisation');
      await enableShop(context, worker, tab, name === 'temoin');
      const cleanUrl = shop.origin + '/v/' + name;
      await tab.goto(cleanUrl + ('query' in fixture ? fixture.query : ''));
      const button = tab.getByRole('button', { name: expected.button, exact: true });
      await expect(button).toBeVisible();
      expect(await storedRecords(worker)).toEqual([]);
      // Observation seule du clic réel, sans modifier le HTML ni envoyer PT_CAPTURE.
      await tab.evaluate(() => document.addEventListener('click', event => {
        (window as any).__fieldClick = { trusted: event.isTrusted, text: (event.target as Element).textContent };
      }, { once: true }));
      await button.click();
      expect(await tab.evaluate(() => (window as any).__fieldClick)).toEqual({ trusted: true, text: expected.button });
      await expect.configure({ soft: true }).poll(async () => (await storedRecords(worker)).length, { timeout: 2500 }).toBe(1);
      const records = await storedRecords(worker);
      await info.attach('capture-' + name, { body: JSON.stringify(records, null, 2), contentType: 'application/json' });
      expect.soft(JSON.stringify(await extensionStorage(worker))).not.toMatch(tracking);
      if (records.length !== 1) return; // Échec déjà relevé ; les autres cas restent exécutés.
      const record = records[0];
      expect.soft(record.url).toBe(cleanUrl);
      expect.soft(record.original.hash).toMatch(/^[a-f0-9]{64}$/);
      expect.soft(Number.isFinite(Date.parse(record.original.at))).toBe(true);
      for (const [key, value] of Object.entries(expected.measures)) {
        expect.soft(record.original.measures[key], name + ' · ' + key).toBe(value);
      }
      if (name === 'fiche-produit-classique') {
        expect.soft(record.original.measures.terms).toBeUndefined();
        expect.soft(JSON.stringify(record)).not.toMatch(/Câble|\b9\.90 EUR/);
      }
      if (name === 'panier-deux-articles' || name === 'mise-en-page-tableau') {
        expect.soft(record.original.measures.price).not.toBe('49.90 EUR');
        expect.soft(record.original.measures.price).not.toBe('9.90 EUR');
        expect.soft(record.original.measures.price).not.toBe('4.90 EUR');
      }
      const popup = await openNotebook(context, worker);
      if (name === 'temoin') {
        // Même document que le popup, avec sa largeur réelle et une hauteur de
        // 600 px. Aucun scrollTo/scrollIntoView ne doit masquer un débordement.
        await popup.setViewportSize({ width: 440, height: 600 });
        await expect(popup.locator('details.welcome')).toHaveJSProperty('open', false);
        for (const selector of ['#site-title', '#enable-site', '#notebook-title', '#summary']) {
          const item = popup.locator(selector);
          await expect(item).toBeVisible();
          const bounds = await item.boundingBox();
          expect(bounds, selector).not.toBeNull();
          expect(bounds!.y, selector).toBeGreaterThanOrEqual(0);
          expect(bounds!.y + bounds!.height, selector).toBeLessThanOrEqual(600);
        }
        const management = popup.locator('details').filter({ has: popup.getByText('Gérer les boutiques autorisées', { exact: true }) });
        await expect(management).toHaveJSProperty('open', false);
        await expect(management).toContainText('La permission Chrome couvre cet hôte');
      }
      await expect(popup.locator('#records article')).toHaveCount(1);
      const beforeReplay = shop.visits.length;
      await context.addCookies([{ name: 'suivi', value: 'newsletter', url: shop.origin }]);
      await popup.getByRole('button', { name: 'Revérifier une fois', exact: true }).click();
      await expect(popup.getByRole('button', { name: 'Revérification effectuée', exact: true })).toBeDisabled();
      await expect.poll(async () => (await storedRecords(worker))[0]?.check).toBeTruthy();
      const replay = shop.visits.slice(beforeReplay);
      expect.soft(replay).toEqual([{ method: 'GET', path: '/v/' + name, cookie: undefined, referer: undefined }]);
      expect.soft(JSON.stringify(replay)).not.toMatch(tracking);
      const checked = (await storedRecords(worker))[0];
      if (checked.check?.status === 'unknown') {
        expect.soft(checked.check.unkept).not.toBe(true);
        // Une page recomposée peut être impossible à attribuer au clic d'origine.
        // Tout champ effectivement retenu doit néanmoins être juste.
        for (const [key, value] of Object.entries(expected.measures)) {
          if (checked.check.measures?.[key] !== undefined) {
            expect.soft(checked.check.measures[key], name + ' · rejeu indéterminé · ' + key).toBe(value);
          }
        }
      } else {
        expect.soft(checked.check?.status).toBe('same');
        for (const [key, value] of Object.entries(expected.measures)) {
          expect.soft(checked.check?.measures?.[key], name + ' · rejeu · ' + key).toBe(value);
        }
      }
      if (name === 'fiche-produit-classique') {
        expect.soft(checked.check?.status).toBe('same');
        expect.soft(checked.check?.measures?.terms).toBeUndefined();
        expect.soft(JSON.stringify(checked.check)).not.toMatch(/Câble|\b9\.90 EUR/);
      }
      const download = popup.waitForEvent('download');
      await popup.getByRole('button', { name: 'Exporter la pièce', exact: true }).click();
      const receipt = await readFile((await (await download).path())!, 'utf8');
      await info.attach('piece-' + name, { body: receipt, contentType: 'text/plain' });
      expect.soft(receipt.split(/\r?\n/).filter(line => line.startsWith('Source : '))).toEqual(['Source : ' + cleanUrl]);
      if (name === 'utm') {
        expect(tab.url()).toBe(cleanUrl + '?utm_source=newsletter');
        const notebookSource = popup.locator('#records article > p.source').filter({ hasText: /^Source : / });
        await expect(notebookSource).toHaveText('Source : ' + cleanUrl);
        await info.attach('preuve-adresses', { contentType: 'application/json', body: JSON.stringify({
          visite: tab.url(), carnet: record.url, affiche: await notebookSource.innerText(),
          sourceExportee: receipt.split(/\r?\n/).find(line => line.startsWith('Source : ')),
          rejeu: replay[0].method + ' ' + replay[0].path,
        }, null, 2) });
      }
      expect.soft(receipt).not.toMatch(tracking);
      for (const value of Object.values(expected.measures)) expect.soft(receipt).toContain(value);
      expect.soft(JSON.stringify(await extensionStorage(worker))).not.toMatch(tracking);
    });
  });
}

for (const [name, fixture] of Object.entries(sensitiveCases)) {
  test('exclusion sensible · ' + name, async () => {
    await inShop(async (context, worker, tab, shop) => {
      await tab.goto(shop.origin + '/lecture/autorisation');
      await enableShop(context, worker, tab);
      await tab.goto(shop.origin + fixture.path);
      await tab.getByRole('button', { name: 'Commander', exact: true }).click();
      await tab.waitForTimeout(500); // Fenêtre négative : laisser finir une éventuelle écriture asynchrone.
      expect(await storedRecords(worker)).toEqual([]);
      const popup = await openNotebook(context, worker);
      await expect(popup.locator('#records article')).toHaveCount(0);
      await expect(popup.getByRole('button', { name: 'Exporter la pièce' })).toHaveCount(0);
      expect(shop.visits.map(v => v.path)).toEqual(['/lecture/autorisation', fixture.path]);
      expect(JSON.stringify(await extensionStorage(worker))).not.toMatch(tracking);
    });
  });
}

test('option recommandation · Acheter ne retient jamais le casque principal', async () => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/lecture/autorisation');
    await enableShop(context, worker, tab);
    await tab.goto(shop.origin + '/v/fiche-produit-classique');
    await tab.getByRole('button', { name: 'Acheter', exact: true }).click();
    await tab.waitForTimeout(500);
    const records = await storedRecords(worker);
    expect(records.length).toBeLessThanOrEqual(1);
    // La suggestion peut être omise faute de contexte stable de rejeu.
    // Si elle est retenue, son prix doit être celui du câble, jamais du casque.
    if (records.length) {
      expect(records[0].original.measures.price).toBe('9.90 EUR');
      expect(JSON.stringify(records)).not.toMatch(/Casque Atelier|49\.90 EUR|79\.90 EUR/);
    }
  });
});

test('retrouve la même fiche avec offre en tête et recommandation distincte', async () => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/fiche/lampe-atelier');
    await enableShop(context, worker, tab);
    await tab.getByRole('button', { name: 'Ajouter au panier', exact: true }).click();
    const expected = { price: '25 EUR', product: 'Lampe Atelier', fees: 'Livraison gratuite' };
    await expect.poll(async () => (await storedRecords(worker))[0]?.original.measures).toMatchObject(expected);
    const popup = await openNotebook(context, worker);
    await popup.getByRole('button', { name: 'Revérifier une fois' }).click();
    await expect.poll(async () => (await storedRecords(worker))[0]?.check)
      .toMatchObject({ status: 'same', unkept: false, measures: expected });
    expect(shop.visits).toHaveLength(2);
    expect(shop.visits[1]).toEqual({ method: 'GET', path: '/fiche/lampe-atelier', cookie: undefined, referer: undefined });
  });
});

test('une hausse du seuil de port offert conserve la région et le prix du produit', async ({}, info) => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/fiche/conditions');
    await enableShop(context, worker, tab);
    await tab.getByRole('button', { name: 'Ajouter au panier' }).click();
    const fixed = { price: '65 EUR', product: 'Bol Atelier', deliveryTime: 'Livraison en 48h', returns: 'Satisfait ou remboursé' };
    const original = 'Livraison offerte dès 60 € en France métropolitaine';
    const current = 'Livraison offerte dès 75 € en France métropolitaine';
    await expect.poll(async () => (await storedRecords(worker))[0]?.original.measures).toMatchObject({ ...fixed, shippingOffer: original });
    const popup = await openNotebook(context, worker);
    await popup.getByRole('button', { name: 'Revérifier une fois' }).click();
    await expect.poll(async () => (await storedRecords(worker))[0]?.check)
      .toMatchObject({ status: 'changed', unkept: true, httpStatus: 200, measures: { ...fixed, shippingOffer: current } });
    expect(shop.visits).toHaveLength(2);
    const download = popup.waitForEvent('download');
    await popup.getByRole('button', { name: 'Exporter la pièce' }).click();
    const receipt = await readFile((await (await download).path())!, 'utf8');
    for (const value of [original, current, ...Object.values(fixed), 'Réponse HTTP : 200']) expect(receipt).toContain(value);
    await info.attach('piece-seuil-livraison', { body: receipt, contentType: 'text/plain' });
  });
});

test('retient le montant écrit seulement sur le bouton', async () => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/fiche/tasse');
    await enableShop(context, worker, tab);
    await tab.getByRole('button', { name: 'Ajouter au panier • 10,99€', exact: true }).click();
    await expect.poll(async () => (await storedRecords(worker))[0]?.original.measures)
      .toMatchObject({ price: '10.99 EUR', fees: 'Livraison gratuite' });
    const popup = await openNotebook(context, worker);
    await expect(popup.locator('#records article')).toContainText('10.99 EUR');
    expect(shop.visits).toHaveLength(1);
  });
});

test('panneau fermé extérieur : le clic retient le prix si le champ est désactivé et le panneau inerte', async () => {
  await inShop(async (context, worker, tab, shop) => {
    await tab.goto(shop.origin + '/fiche/tasse-panneau-ferme');
    await enableShop(context, worker, tab);
    await expect(tab.locator('input[type=password]')).toBeDisabled();
    await tab.getByRole('button', { name: 'Ajouter au panier • 10,99€' }).click();
    await expect.poll(async () => (await storedRecords(worker))[0]?.original.measures.price).toBe('10.99 EUR');
  });
});
