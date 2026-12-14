/* Manual field probe; deliberately outside the automated suites.
 * Bilan: fiches publiques et mesures agrégées seulement. Copies et journaux
 * restent sous /tmp. The operator chooses the ZIP; no candidate is hardcoded.
 * No source URLs or browsing evidence belong in this repository.
 * Run only after the owner identifies the candidate archive:
 * node tests/field/merchant-probe.cjs --archive /absolute/candidate.zip \
 *   --sources /tmp/sources.json --out /tmp/unique-run
 * Needs an isolated X display: DISPLAY must equal FIELD_DISPLAY.
 * No extraction imports, capture messages, storage writes or replay commands.
 */
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function networkDecision(state, request) {
  if (state.phase !== 'loading' || request.method !== 'GET') return false;
  if (request.type === 'document') return !state.documentUsed && request.url === state.source;
  return ['image', 'stylesheet', 'font'].includes(request.type)
    && new URL(request.url).origin === new URL(state.source).origin;
}
function validateSources(sources) {
  if (!Array.isArray(sources) || sources.length < 5) throw Error('Au moins cinq boutiques distinctes requises.');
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
async function installGate(context, source, copyDir, archiveDir) {
  const state = { phase: 'loading', source, documentUsed: false };
  const audit = { allowed: [], blocked: [], webSockets: 0, pending: new Set() };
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
    await session.send('Emulation.setScriptExecutionDisabled', { value: true });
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
    if (networkDecision(state, item)) {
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
    async saveResources() {
      await Promise.all(assetTasks);
      if (archiveDir) await fs.writeFile(path.join(archiveDir, 'response-resources.json'), JSON.stringify(assets, null, 2));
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
      if (audit.pending.size || audit.webSockets) throw Error('Isolation non démontrée : requête en cours ou WebSocket observé. Aucun clic.');
      return { offlineAt: new Date().toISOString(), pending: 0, webSockets: 0, allowedBeforeClick: audit.allowed.length };
    },
  };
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
    url: location.href, title: document.title, heading: document.querySelector('h1')?.innerText,
    visibleText: document.body.innerText,
    passwordFields: [...document.querySelectorAll('input[type=password]')].map(e => ({ visible: !!e.getClientRects().length })),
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
async function runSite(source, extension, out, interactive) {
  const { chromium } = require('playwright');
  const started = performance.now();
  const result = { name: source.name, source: source.url, startedAt: new Date().toISOString(),
    mode: source.copyDir ? 'Contre-épreuve locale : corps HTTP original + CSS/ressources MHTML déjà reçus, servis à URL effective réelle par interception ; navigateur hors ligne dès le départ ; aucun nouveau contact marchand ; JS marchand désactivé.' : 'Document HTTPS original ; JS marchand désactivé ; ressources passives de même origine ; réseau hors ligne avant permission/clic ; extension isolée inchangée.',
    replay: 'Non demandé : capture au clic seulement.', status: 'not-started' };
  const profile = path.join(out, 'profile');
  await prepareProfile(profile);
  let context, gate;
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
      viewport: { width: 1280, height: 900 }, locale: 'fr-FR',
      args: [...(source.copyDir ? ['--host-resolver-rules=MAP * ~NOTFOUND'] : []), '--load-extension=' + extension, '--disable-extensions-except=' + extension,
        '--disable-gpu', '--disable-webgpu', '--disable-background-networking', '--disable-quic'],
    });
    result.browser = context.browser().version();
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
    const page = context.pages()[0];
    gate = await installGate(context, source.url, source.copyDir, out);
    const loadStart = performance.now();
    const response = await page.goto(source.url, { waitUntil: 'load', timeout: 30000 });
    result.loadMs = Math.round(performance.now() - loadStart);
    result.httpStatus = response?.status();
    const body = response ? await response.body() : null;
    result.responseSha256 = body ? sha(body) : null;
    if (source.copyDir && result.responseSha256 !== source.sourceResponseSha256) throw Error('Corps servi différent du document reçu : aucun clic.');
    if (body) await fs.writeFile(path.join(out, 'received.html'), body);
    result.finalUrl = page.url();
    result.isolation = await gate.freeze(page);
    result.receivedResources = await gate.saveResources();
    await pause(5000); // Human reading interval, while already offline.
    result.observed = await observe(page);
    await fs.writeFile(path.join(out, 'rendered-before-click.html'), await page.content());
    await fs.writeFile(path.join(out, 'observed-before-click.json'), JSON.stringify(result.observed, null, 2));
    await archiveRenderedPage(page, path.join(out, 'loaded.mhtml'));
    await page.screenshot({ path: path.join(out, 'loaded.png') });
    if (!response?.ok()) throw Error('Chargement HTTP ' + result.httpStatus + ' : aucun contournement.');
    if (/captcha|verify you are human|access denied|vérifiez que vous êtes humain/i.test(result.observed.title + '\n' + result.observed.visibleText.slice(0,2000)))
      throw Error('Barrière visible : aucun contournement.');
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
    result.clickedAt = new Date().toISOString();
    const clickStart = performance.now();
    await button.click({ timeout: 3000, noWaitAfter: true });
    result.clickMs = Math.round(performance.now() - clickStart);
    await pause(1800);
    result.ledger = await listRecords(notebook);
    result.clickToReadMs = Math.round(performance.now() - clickStart);
    result.status = result.ledger.records.length ? 'captured' : result.scriptActive ? 'clicked-no-record' : 'clicked-inactive';
    if (gate.audit.allowed.length !== result.isolation.allowedBeforeClick) throw Error('Invariant réseau violé après isolation.');
    result.missing = ['price', 'crossedPrice', 'fees', 'terms', 'stock', 'timer'].filter(k => !result.ledger.records.some(r => r.original.measures[k]));
    result.reason = result.ledger.records.length ? 'Champs absents à examiner contre le document observé ; aucune valeur complétée par le pilote.' : 'Clic effectué ; carnet vide. Cause non établie sans analyse des exclusions et du document.';
  } catch (error) {
    result.error = error.message;
    if (result.status === 'not-started') result.status = 'blocked-or-unavailable';
  } finally {
    if (gate) result.network = { allowed: gate.audit.allowed, blocked: gate.audit.blocked, webSockets: gate.audit.webSockets };
    if (gate) result.css = { loaded: gate.audit.allowed.filter(r => r.type === 'stylesheet'), missing: gate.audit.blocked.filter(r => r.type === 'stylesheet') };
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
    r.missing?.join(', '), r.error || r.reason, `${r.elapsedMs} ms ; clic → lecture ${r.clickToReadMs ?? '—'} ms`,
    r.ledger?.records.map(row => row.original.hash).join('; '), r.responseSha256]);
  return `Bilan : seules les fiches publiques et les mesures agrégées figurent ici ; copies et journaux restent dans /tmp.\n\n# Essai ponctuel — capture uniquement\n\nArchive SHA-256 : ${metadata.archiveSha256}\n\nPilote SHA-256 : ${metadata.scriptSha256}\n\n` +
    '| Boutique | Source | Chargement / résultat | Conditions / origine | Libellé | Script | Retenu via PT_LIST | Manquant | Raison observée ou incertaine | Temps | SHA registre | SHA réponse HTTP |\n' +
    '|---|---|---|---|---|---|---|---|---|---|---|---|\n' + rows.map(row => '| ' + row.map(cell).join(' | ') + ' |').join('\n') +
    '\n\nLes données de recherche ne sont pas des mesures du carnet. Absence de mesure ≠ absence sur la fiche. SHA local ≠ certification du marchand. Aucun rejeu réseau du carnet demandé.\n';
}
async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help')) { console.log('Après signal : --archive /chemin/candidat.zip --sources /tmp/sources.json --out /tmp/nouveau-run\nDISPLAY=FIELD_DISPLAY requis. Résultats exclusivement sous /tmp.'); return; }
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
    startedAt: new Date().toISOString(), captureOnly: true, results: [] };
  await fs.writeFile(path.join(out, 'run.json'), JSON.stringify(metadata, null, 2));
  for (let n = 0; n < sources.length; n++) {
    const dir = path.join(out, String(n + 1)); await fs.mkdir(dir);
    const result = await runSite(sources[n], extension, dir, options['--interactive'] === 'yes');
    metadata.results.push(result);
    await fs.writeFile(path.join(out, 'run.json'), JSON.stringify(metadata, null, 2));
    await fs.writeFile(path.join(out, 'report.md'), report(metadata));
    console.log(JSON.stringify({ site: sources[n].name, status: result.status, error: result.error, elapsedMs: result.elapsedMs }));
    if (metadata.results.filter(r => r.scriptActive && r.clickedAt && r.clickMs !== undefined).length >= 5) break;
    if (n + 1 < sources.length) await pause(15000);
  }
  console.log(JSON.stringify({ archiveSha256, out }));
}
module.exports = { networkDecision, validateSources, safeZipEntries, prepareProfile, installGate };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
