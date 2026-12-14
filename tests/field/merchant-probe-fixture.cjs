/* Manual preflight for merchant-probe.cjs. Local fixture only; no build.
 * FIELD_EXTENSION_DIR points to an already extracted archive.
 * DISPLAY and FIELD_DISPLAY must name the established isolated Xvfb screen.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { validatePlan, mayUseReserve, cmsEvidence, networkDecision, runSite, replayUrlFor, assertIsolated, mayRunStatic, safeCanonicalRedirect, currentCopySource } = require('./merchant-probe.cjs');
(async () => {
  const started = performance.now();
  assert.equal(process.env.DISPLAY, process.env.FIELD_DISPLAY);
  assert.ok(process.env.FIELD_DISPLAY);
  const fingerprints = { version: 'fixture', archiveSha256: 'archive', scriptSha256: 'pilot', fixtureSha256: 'fixture' };
  const plan = { ...fingerprints, frozenAt: '2020-01-01', goAt: '2020-01-02', selectedAt: '2020-01-03',
    candidates: Array.from({ length: 10 }, (_, n) => ({ name: 'Fictif ' + n, url: `https://shop${n}.invalid/item`, category: 'category' + n % 5, scale: 'scale' + n % 2, frenchEvidence: 'Fixture fictive' })), reserves: [] };
  assert.equal(validatePlan(plan, fingerprints, '').length, 10);
  assert.throws(() => validatePlan({ ...plan, goAt: '2019-01-01' }, fingerprints, ''));
  assert.throws(() => validatePlan(plan, { ...fingerprints, scriptSha256: 'changed' }, ''));
  assert.throws(() => validatePlan(plan, fingerprints, 'Ancien https://shop0.invalid/item'));
  assert.throws(() => validatePlan({ ...plan, reserves: [plan.candidates[0]] }, fingerprints, ''));
  assert.equal(mayUseReserve({ initialRefusal: true }), true);
  for (const result of [{ status: 'clicked-no-record' }, { httpStatus: 404 }, { initialRefusal: true, stopMerchant: true }]) assert.equal(mayUseReserve(result), false);
  assert.equal(cmsEvidence('<html></html>').status, 'inconnu');
  assert.equal(cmsEvidence('<meta name="generator" content="Fictif">').evidence.length, 1);
  for (const request of [{ method: 'POST', type: 'fetch', url: 'https://fixture.invalid/order' }, { method: 'GET', type: 'fetch', url: 'https://fixture.invalid/cart/add' }])
    assert.equal(networkDecision({ phase: 'loading', javascript: true }, request), false);
  assert.equal(networkDecision({ phase: 'closed', javascript: true }, { method: 'GET', type: 'script', url: 'https://fixture.invalid/code.js' }), false);
  const base = 'https://fixture.invalid/item';
  assert.equal(replayUrlFor(base, base + '/', base + '/'), base + '/');
  for (const [visited, record] of [[base, 'https://other.invalid/item'], [base, base + '/'], [base + '/other', base + '/other'], [base, 'invalid']])
    assert.throws(() => replayUrlFor(base, visited, record), error => error.stopMerchant === true);
  assert.equal(safeCanonicalRedirect(base, base, base + '/', 308), true);
  assert.equal(safeCanonicalRedirect(base, base, 'https://other.invalid/item/', 308), false);
  assert.equal(safeCanonicalRedirect(base, base, base + '/other', 301), false);
  assert.equal(safeCanonicalRedirect(base, base, base + '/', 403), false);
  let incident;
  try { assertIsolated({ audit: { pending: new Set(), allowed: [{}, {}] } }, { allowedBeforeClick: 1 }); }
  catch (error) { incident = error; }
  assert.equal(incident?.stopMerchant, true);
  assert.equal(mayRunStatic({ stopMerchant: incident.stopMerchant, httpStatus: 200, responseSha256: 'present' }), false);
  const out = await fs.mkdtemp('/tmp/pt3-probe-preflight-');
  const requests = [];
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Lampe Atelier</title>
    <link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css"><script defer src="/ordinary.js"></script>
    <script type="application/ld+json">{"@type":"Product","name":"Lampe Atelier","offers":{"@type":"Offer","price":"25","priceCurrency":"EUR"}}</script></head>
    <body><main><section><h1>Lampe Atelier</h1><p>25 €</p><p>Livraison gratuite</p><p>Retour gratuit sous 14 jours</p>
    <form method="POST" action="/order"><button id="buy">Ajouter au panier</button></form></section></main></body></html>`;
  const server = http.createServer((req, res) => {
    requests.push({ method: req.method, url: req.url, cookie: req.headers.cookie, referer: req.headers.referer });
    if (req.url === '/unsafe-redirect') { res.writeHead(302, { Location: '/forbidden' }); res.end(); }
    else if (req.url === '/slash') { res.writeHead(308, { Location: '/slash/' }); res.end(); }
    else if (req.url === '/ordinary.js') { res.setHeader('content-type', 'text/javascript'); res.end(`if(location.pathname==='/slash') history.replaceState({},'', '/slash/'); document.body.dataset.merchantJs='executed'; document.querySelector('#buy').addEventListener('click',()=>fetch('/order',{method:'POST'}).catch(()=>{}));
      document.querySelector('#newsletter-close')?.addEventListener('click', event => { document.querySelector('#newsletter').hidden=true; document.body.dataset.closedNaturally=String(event.isTrusted); fetch('/newsletter',{method:'POST'}).catch(()=>{}); });`); }
    else if (req.url === '/style.css') { res.setHeader('content-type', 'text/css'); res.end('body { background: white; } button { padding: 20px; }'); }
    else if (req.url === '/refusal') { res.writeHead(403, { 'content-type': 'text/html' }); res.end('<h1>Access denied</h1>'); }
    else { res.setHeader('content-type', 'text/html; charset=utf-8'); res.setHeader('set-cookie', 'fixture=present; SameSite=Lax');
      const newsletter = '<div id="newsletter" role="dialog" style="position:fixed;inset:0;background:white;z-index:99"><h2>Newsletter</h2><button type="button" id="newsletter-close" aria-label="Fermer">×</button><form action="/signup" method="POST"><input type="email"><button>Envoyer</button></form></div>';
      res.end(req.url === '/sensitive' ? html.replace('<form method=', '<input type="password"><form method=') : req.url === '/newsletter' ? html.replace('</body>', newsletter + '</body>') : html); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const source = { name: 'Fixture locale', url: `http://127.0.0.1:${server.address().port}/product`, selector: '#buy' };
    const jsDir = path.join(out, 'js'); await fs.mkdir(jsDir);
    const active = await runSite(source, path.resolve(process.env.FIELD_EXTENSION_DIR), jsDir, false, { javascript: true, replay: true, readMs: 1200 });
    await fs.writeFile(path.join(out, 'server.json'), JSON.stringify(requests, null, 2));
    assert.equal(active.status, 'captured', JSON.stringify({ error: active.error, active }));
    assert.equal(active.error, undefined);
    assert.equal(active.observed.merchantJs, 'executed');
    assert.equal(active.replay.getCount, 1);
    assert.equal(active.replay.httpStatus, 200);
    assert.equal(active.replay.check.measures.price, '25 EUR');
    assert.ok(active.replay.headers.length);
    assert.ok(active.replay.headers.every(h => !h.cookie && !h.referer));
    assert.equal(requests.filter(r => r.url === '/product').length, 2);
    assert.equal(requests.some(r => r.url === '/order'), false);
    assert.ok(active.network.blocked.some(r => r.method === 'POST'));
    assert.ok(active.clickEvents.some(event => event.trusted));
    assert.equal(active.replay.retryDisabled, true);
    const replayRequest = requests.filter(r => r.url === '/product')[1];
    assert.equal(replayRequest.cookie, undefined);
    assert.equal(replayRequest.referer, undefined);
    const newsletterDir = path.join(out, 'newsletter'); await fs.mkdir(newsletterDir);
    const newsletter = await runSite({ ...source, url: source.url.replace('/product', '/newsletter') }, path.resolve(process.env.FIELD_EXTENSION_DIR), newsletterDir, false, { javascript: true, replay: false, readMs: 1200 });
    assert.equal(newsletter.error, undefined);
    assert.equal(newsletter.status, 'captured');
    assert.equal(newsletter.newsletter.status, 'fermée par clic naturel hors ligne');
    assert.equal(newsletter.newsletter.events.length, 1);
    assert.equal(newsletter.newsletter.events[0].trusted, true);
    assert.ok(Date.parse(newsletter.newsletter.clickedAt) < Date.parse(newsletter.clickedAt));
    assert.equal(newsletter.clickEvents.length, 1);
    assert.equal(newsletter.workerNetwork.allowed.length, 0);
    assert.equal(newsletter.network.allowed.length, newsletter.isolation.allowedBeforeClick);
    assert.equal(newsletter.noRemainingBrowser, true);
    assert.equal(requests.filter(r => r.url === '/newsletter').length, 1);
    assert.equal(requests.some(r => r.method !== 'GET' || r.url === '/signup' || r.url === '/order'), false);
    const refusedDir = path.join(out, 'refusal'); await fs.mkdir(refusedDir);
    const refused = await runSite({ ...source, url: source.url.replace('/product', '/refusal') }, path.resolve(process.env.FIELD_EXTENSION_DIR), refusedDir, false, { javascript: true, replay: true });
    assert.equal(mayUseReserve(refused), true);
    assert.equal(refused.clickedAt, undefined);
    assert.equal(refused.workerNetwork.allowed.length, 0);
    assert.equal(requests.filter(r => r.url === '/refusal').length, 1);
    const before = requests.length;
    const staticDir = path.join(out, 'no-js'); await fs.mkdir(staticDir);
    const passive = await runSite({ ...source, copyDir: jsDir, sourceResponseSha256: active.responseSha256 }, path.resolve(process.env.FIELD_EXTENSION_DIR), staticDir, false);
    assert.equal(passive.status, 'captured', passive.error);
    assert.equal(passive.observed.merchantJs, undefined);
    assert.equal(passive.responseSha256, active.responseSha256);
    assert.equal(requests.length, before);
    const sensitiveDir = path.join(out, 'sensitive'); await fs.mkdir(sensitiveDir);
    const sensitive = await runSite({ ...source, url: source.url.replace('/product', '/sensitive') }, path.resolve(process.env.FIELD_EXTENSION_DIR), sensitiveDir, false, { javascript: true, replay: true, readMs: 1200 });
    assert.equal(sensitive.status, 'clicked-no-record', sensitive.error);
    assert.equal(sensitive.workerNetwork.allowed.length, 0);
    assert.match(sensitive.replay.status, /Rejeu impossible/);
    assert.equal(requests.filter(r => r.url === '/sensitive').length, 1);
    const slashDir = path.join(out, 'slash'); await fs.mkdir(slashDir);
    const slash = await runSite({ ...source, url: source.url.replace('/product', '/slash') }, path.resolve(process.env.FIELD_EXTENSION_DIR), slashDir, false, { javascript: true, replay: true, readMs: 1200 });
    assert.equal(slash.error, undefined, JSON.stringify(slash.replay));
    assert.equal(slash.capturePageUrl, source.url.replace('/product', '/slash/'));
    assert.equal(slash.ledger.records[0].url, slash.capturePageUrl);
    assert.equal(slash.replay.exactUrl, slash.capturePageUrl);
    assert.equal(slash.workerNetwork.armedUrl, slash.capturePageUrl);
    assert.equal(slash.replay.getCount, 1);
    assert.equal(slash.replay.httpStatus, 200);
    assert.equal(slash.replay.check.measures.price, '25 EUR');
    assert.equal(requests.filter(r => r.url === '/slash').length, 1);
    assert.equal(requests.filter(r => r.url === '/slash/').length, 2);
    assert.equal(slash.workerNetwork.blocked.length, 0);
    assert.equal(slash.network.redirects.filter(r => r.allowed).length, 1);
    const slashCopyDir = path.join(out, 'slash-no-js'); await fs.mkdir(slashCopyDir);
    const beforeCopy = requests.length;
    const copiedSource = currentCopySource({ ...source, copyDir: '/invalid/older/campaign', sourceResponseSha256: 'older' }, slash, slashDir);
    assert.equal(copiedSource.url, slash.finalUrl);
    assert.equal(copiedSource.copyDir, slashDir);
    assert.equal(copiedSource.sourceResponseSha256, slash.responseSha256);
    const slashCopy = await runSite(copiedSource, path.resolve(process.env.FIELD_EXTENSION_DIR), slashCopyDir, false);
    assert.equal(slashCopy.status, 'captured', slashCopy.error);
    assert.equal(slashCopy.ledger.records[0].url, slash.finalUrl);
    assert.equal(slashCopy.responseSha256, slash.responseSha256);
    assert.equal(requests.length, beforeCopy);

    const rejectedDir = path.join(out, 'unsafe-redirect'); await fs.mkdir(rejectedDir);
    const rejected = await runSite({ ...source, url: source.url.replace('/product', '/unsafe-redirect') }, path.resolve(process.env.FIELD_EXTENSION_DIR), rejectedDir, false, { javascript: true, replay: true });
    assert.equal(rejected.stopMerchant, true, rejected.error);
    assert.equal(mayRunStatic(rejected), false);
    assert.equal(requests.some(r => r.url === '/forbidden'), false);
    assert.equal(rejected.workerNetwork.allowed.length, 0);
    await fs.writeFile(path.join(out, 'server.json'), JSON.stringify(requests, null, 2));
    const summary = { passed: true, out, elapsedMs: Math.round(performance.now() - started), extension: process.env.FIELD_EXTENSION_DIR,
      requests: requests.length, newsletter: newsletter.newsletter, newsletterCaptureMs: newsletter.elapsedMs,
      newsletterWorkerGets: newsletter.workerNetwork.allowed.length, js: active.replay.status, static: passive.status,
      slash: slash.replay.status, incidentStopsFallback: true };
    await fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await fs.writeFile(path.join(out, 'server.json'), JSON.stringify(requests, null, 2));
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
