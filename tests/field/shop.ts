import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { variants } from './variants';

export const sensitiveCases = {
  'connexion-visible': { path: '/v/connexion-visible', html: variants.temoin.html.replace('</section>', '<form><input type="email"><input type="password"></form></section>') },
  'panneau-focalisable': { path: '/v/panneau-focalisable', html: variants.temoin.html.replace('<main>', '<aside aria-hidden="true" style="opacity:0;pointer-events:none"><input type="password"></aside><main>') },
  'champ-dans-offre': { path: '/v/champ-dans-offre', html: variants.temoin.html.replace('<button', '<div inert aria-hidden="true" style="display:none"><input type="password" disabled></div><button') },
  'carte-bancaire': { path: '/v/carte-bancaire', html: variants.temoin.html.replace('</section>', '<form><input autocomplete="cc-number"></form></section>') },
  banque: { path: '/banque/virement', html: variants.temoin.html },
  sante: { path: '/sante/patient', html: variants.temoin.html },
  administration: { path: '/administration/dossier', html: variants.temoin.html },
  'titre-sensible': { path: '/v/titre-sensible', html: variants.temoin.html.replace('<h1>Casque Atelier</h1>', '<h1>Dossier médical du patient</h1>') },
  'jeton-prive': { path: '/v/temoin?token=secret-fixture&utm_source=newsletter', html: variants.temoin.html },
};

// Toutes les valeurs et les conditions sont inventées pour cet essai.
export async function openShop() {
  let priorVisit = true;
  let confirmed = false;
  const visits: { method: string; path: string; cookie?: string; referer?: string }[] = [];
  const server = http.createServer((req, res) => {
    const path = req.url!;
    visits.push({ method: req.method!, path, cookie: req.headers.cookie, referer: req.headers.referer });
    if (path === '/reserver' && req.method === 'POST') {
      priorVisit = false;
      res.writeHead(303, { Location: '/panier' }).end();
      return;
    }
    if (path === '/confirmer' && req.method === 'POST') {
      confirmed = true;
      res.writeHead(303, { Location: '/confirmation' }).end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const sensitiveCase = Object.values(sensitiveCases).find(item => item.path === path);
    if (sensitiveCase) { res.end(sensitiveCase.html); return; }
    if (path === '/fiche/tasse' || path === '/fiche/tasse-panneau-ferme') {
      const header = path.endsWith('panneau-ferme') ? `<header><aside inert aria-hidden="true" style="opacity:0;pointer-events:none">
        <form><input type="password" disabled></form></aside></header>` : '';
      res.end(`<!doctype html><html lang="fr"><title>Tasse de voyage</title><link rel="icon" href="data:,">${header}
        <main><section><h1>Tasse de voyage</h1><p>Livraison gratuite</p>
        <button type="button">Ajouter au panier • 10,99€</button></section></main></html>`);
      return;
    }
    if (path === '/fiche/conditions') {
      const threshold = visits.filter(v => v.path === path).length === 1 ? 60 : 75;
      res.end(`<!doctype html><html lang="fr"><head><title>Bol Atelier</title><link rel="icon" href="data:,"></head>
        <main><section><h1>Bol Atelier</h1>
          <script type="application/ld+json">{"@type":"Product","name":"Bol Atelier","offers":{"@type":"Offer","price":"65","priceCurrency":"EUR"}}</script>
          <p>65 €</p><p>Livraison offerte dès ${threshold} € en France métropolitaine</p>
          <p>Livraison en 48h</p><p>Satisfait ou remboursé</p><button>Ajouter au panier</button>
        </section></main></html>`);
      return;
    }
    if (path === '/fiche/lampe-atelier') {
      res.end(`<!doctype html><html lang="fr"><head><title>Lampe Atelier</title><link rel="icon" href="data:,">
        <script type="application/ld+json">{"@type":"Product","name":"Lampe Atelier","offers":{"@type":"Offer","price":"25","priceCurrency":"EUR"}}</script></head>
        <main><section><h1>Lampe Atelier</h1><p>25 €</p><p>Livraison gratuite</p>
        <form><label>Quantité <input type="number" value="1"></label><button type="button">Ajouter au panier</button></form></section>
        <section><h2>Autres articles</h2><article><p>12 €</p><button>Acheter</button></article></section></main></html>`);
      return;
    }
    const variant = /^\/v\/([a-z-]+)(?:\?|$)/.exec(path)?.[1];
    if (variant && Object.prototype.hasOwnProperty.call(variants, variant)) {
      res.end(variants[variant as keyof typeof variants].html);
      return;
    }
    if (path !== '/panier' && path !== '/confirmation') {
      res.end('<!doctype html><html lang="fr"><link rel="icon" href="data:,"><title>Visite</title><p>Une page de lecture.</p></html>');
      return;
    }
    const price = priorVisit ? '39.90' : '49.90';
    const terms = confirmed ? 'Annulation payante sous 7 jours' : 'Annulation gratuite sous 14 jours';
    const fees = confirmed ? '4,90 €' : '0,00 €';
    const date = new Date(Date.now() - 12 * 86400_000).toISOString().slice(0, 10);
    res.end(`<!doctype html><html lang="fr"><meta charset="utf-8"><link rel="icon" href="data:,">
      <title>Le casque Atelier</title><main><section><h1>Casque Atelier</h1>
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org', '@type': 'Product', name: 'Casque Atelier',
        offers: { '@type': 'Offer', price, priceCurrency: 'EUR' },
      })}</script>
      <p>Prix : ${price.replace('.', ',')} €</p><p>Ancien prix : <del>79,90 €</del></p>
      <p>Offre expire dans <time id="timer">09:59</time></p>
      <p>Plus que 3 articles en stock</p><p>${terms}</p><p>Frais de livraison : ${fees}</p>
      <form method="post" action="${priorVisit ? '/reserver' : '/confirmer'}"><button>${priorVisit ? 'Réserver' : 'Commander'}</button></form></section>
      <aside>Archive de la boutique fictive : 39,90 € le ${date}.</aside></main>
      <script>let left=599; setInterval(()=>{left=Math.max(0,left-1);
        document.getElementById('timer').textContent=[Math.floor(left/60),left%60]
          .map(x=>String(x).padStart(2,'0')).join(':')},1000)</script></html>`);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    origin: 'http://127.0.0.1:' + (server.address() as AddressInfo).port, visits,
    close: () => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }),
  };
}
