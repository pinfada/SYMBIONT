import { open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as attendre } from 'node:timers/promises';

const PAS = 600_000;
const dates = ['2026-12-18', '2027-01-14']; // J+3 et J+30 au gel du 15 décembre.
const villesFlix = ['40de8964', '40df89c1', '40dfa833', '40dfa08d']
  .map(id => id + '-8646-11e6-9066-549f350fcb0c');
const vendeurs = {
  FlixBus: {
    trajets: [['Paris', 'Lyon'], ['Rennes', 'Nantes']],
    lien(i, date) {
      return 'https://shop.flixbus.fr/search?' + new URLSearchParams({
        departureCity: villesFlix[i * 2], arrivalCity: villesFlix[i * 2 + 1], route: this.trajets[i].join('-'),
        rideDate: date.split('-').reverse().join('.'), adult: '1', _locale: 'fr', currency: 'EUR'
      });
    },
    cartes: 'li[data-e2e^="search-result-item"]',
    limite: 'Continuer lance la sélection de réservation.'
  },
  OUIGO: {
    trajets: [['Paris toutes gares', 'Lyon toutes gares'], ['Paris toutes gares', 'Le Mans']],
    lien(i, date) {
      return 'https://ventes.ouigo.com/fr-FR/orientation/deep-edito/?' + new URLSearchParams({
        target: 'routes', origin: 'PT1', destination: ['LY1', '87396002'][i], outboundDate: date,
        'passengers[0][type]': 'A'
      });
    },
    cartes: '[role="button"][data-testid^="e2e_journey-results_journeys_journey-item_"]',
    limite: 'Les coordonnées du voyageur précèdent le panier.'
  },
  Ryanair: {
    trajets: [['Paris Beauvais', 'Dublin'], ['Marseille', 'Porto']],
    lien(i, date) {
      return 'https://www.ryanair.com/fr/fr/trip/flights/select?' + new URLSearchParams({
        adults: '1', teens: '0', children: '0', infants: '0', dateOut: date, isConnectedFlight: 'false',
        isReturn: 'false', originIata: ['BVA', 'MRS'][i], destinationIata: ['DUB', 'OPO'][i],
        tpAdults: '1', tpTeens: '0', tpChildren: '0', tpInfants: '0'
      });
    },
    cartes: 'flight-card-new',
    limite: 'Le tarif Basic précède les options et les éventuels frais de paiement.'
  }
};

// Fonction exécutée dans le DOM rendu. Seulement les cartes, dans leur ordre d’affichage.
export function lire({ vendeur, cartes, trajet, date }) {
  const texte = document.body?.innerText || '';
  if (/vérifi(?:ez|er) que vous êtes humain|verify you are human|access denied|unusual traffic|trafic inhabituel|please confirm that you are a real user|just a moment\.\.\./i.test(texte)
      || /sitecaptcha|\/challenge-platform\//i.test(location.pathname)
      || [...document.querySelectorAll('iframe[title*="challenge" i], iframe[title*="captcha" i]')].some(e => e.getBoundingClientRect().height > 90))
    return { protection: true };
  const court = new Date(date + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const [, mois, jour] = date.split('-');
  const normal = s => s.replace(/[.\s]+/g, ' ').trim().toLowerCase();
  const contient = (a, b) => normal(a).includes(normal(b));
  const entete = texte.split(/\bModifier(?: la recherche)?\b/i)[0];
  const ctx = vendeur === 'FlixBus'
    ? trajet.every((ville, i) => document.querySelector('#searchInput-' + ['from', 'to'][i])?.value === ville)
      && contient(document.querySelector('#dateInput-from')?.value || '', court)
      && document.querySelector('#productSummary')?.value === '1 adulte'
    : trajet.every(v => contient(entete, v)) && (vendeur === 'OUIGO'
      ? entete.includes(jour + '/' + mois) && /tarifs pour 1 adulte/i.test(texte)
      : contient(entete, court) && /aller simple/i.test(entete) && /\n1\s*$/.test(entete));
  if (!ctx) return { raison: 'Trajet, date ou voyageur non confirmé sur la page.' };
  const offres = [];
  let incompletes = 0;
  for (const carte of document.querySelectorAll(cartes)) {
    if (!carte.getClientRects().length) continue;
    const lignes = carte.innerText.split('\n').map(s => s.trim()).filter(Boolean);
    const champ = sel => carte.querySelector(sel)?.innerText.trim().split('\n').at(-1) || '';
    const e2e = nom => champ('[data-e2e="search-result-' + nom + '"]');
    const oui = nom => champ('[data-testid$="-' + nom + '"]');
    let depart, arrivee, libelle, montant;
    const prix = lignes.find(l => /^[\d\s]+(?:,\d{2})?\s*€$/.test(l));
    if (vendeur === 'FlixBus') {
      depart = e2e('departure-time'); arrivee = e2e('arrival-time');
      libelle = [e2e('departure-station'), e2e('arrival-station'), arrivee];
      // Le type de trajet distingue notamment un direct et une correspondance.
      libelle.push(champ('[data-e2e="search-results-transfer-pill"]'));
      montant = e2e('prices');
    } else if (vendeur === 'OUIGO') {
      depart = oui('departure-time'); arrivee = oui('arrival-time');
      libelle = [oui('departure-station-name'), oui('arrival-station-name'), arrivee,
        lignes.find(l => /grande vitesse|train classique/i.test(l)) || 'OUIGO'];
      montant = prix;
    } else {
      [depart, arrivee] = [...carte.querySelectorAll('.flight-info__time')].map(e => e.innerText.trim().split('\n')[0]);
      libelle = [champ('.card-flight-num__content'), arrivee, lignes.find(l => /^Tarif /i.test(l)) || ''];
      montant = prix;
    }
    const match = montant?.match(/^([\d\s]+(?:,\d{2})?)\s*€$/);
    if (!match && /complet|épuisé|indisponible/i.test(lignes.join(' '))) continue;
    if (!match || !/^\d\d:\d\d$/.test(depart) || !libelle.every(Boolean)) { incompletes++; continue; }
    offres.push({ depart, libelle: libelle.join(' · '), prix: Number(match[1].replace(/\s/g, '').replace(',', '.')) });
  }
  return { offres, incompletes };
}

async function mesurer(browser, base, site, i, arretes) {
  const ligne = { ...base, heure: new Date().toISOString(), etat: 'illisible', http: null,
    offres: [], moinsCher: null, prixFinal: null, motifFinal: site.limite };
  if (arretes.has(base.vendeur)) return { ...ligne, etat: 'bloqué', raison: 'Refus antérieur. Aucune nouvelle requête.' };
  const ctx = await browser.newContext({ locale: 'fr-FR' });
  try {
    const page = await ctx.newPage();
    const url = site.lien(i, base.date);
    let refus = null;
    page.on('response', r => {
      const u = new URL(r.url());
      if ([401, 403, 429].includes(r.status()) && (r.request().isNavigationRequest() && r.frame() === page.mainFrame()
          || u.hostname === new URL(url).hostname && /availability|\/search\b|journey-results|\/offers\b/i.test(u.pathname))) refus = r.status();
    });
    const reponse = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 24000 });
    ligne.http = reponse?.status() ?? null;
    const fin = Date.parse(ligne.heure) + 52_000;
    const refuser = page.getByRole('button', { name: /^(Refuser|Non, merci|Continuer sans accepter(?:\s*→)?)$/i }).first();
    let bandeauTraite = false;
    let precedent, dernier;
    while (Date.now() < fin) {
      dernier = await page.evaluate(lire, { ...base, cartes: site.cartes });
      if (refus || dernier.protection) {
        arretes.add(base.vendeur);
        return { ...ligne, etat: 'bloqué', http: refus || ligne.http, raison: refus ? 'Refus HTTP.' : 'Contrôle d’accès affiché.' };
      }
      if (ligne.http >= 400) break;
      if (!bandeauTraite && await refuser.isVisible()) {
        bandeauTraite = true;
        await refuser.click({ timeout: 2000 });
        continue;
      }
      if (dernier.offres?.length && !dernier.incompletes) {
        const signature = JSON.stringify(dernier.offres);
        if (signature === precedent) return { ...ligne, etat: 'ok', heureLecture: new Date().toISOString(),
          offres: dernier.offres.slice(0, 5), nombreTarife: dernier.offres.length,
          moinsCher: Math.min(...dernier.offres.map(o => o.prix)) };
        precedent = signature;
      } else precedent = undefined;
      await attendre(850); // Relit le DOM déjà ouvert. Aucune relance de recherche.
    }
    ligne.raison = dernier?.raison || (dernier?.incompletes ? 'Carte tarifaire incomplète.' : 'Aucune offre tarifée lisible.');
  } catch (e) {
    ligne.raison = String(e.message).split('\n')[0].slice(0, 180);
  } finally { await ctx.close(); }
  return ligne;
}

async function main() {
  const { values: a } = parseArgs({ options: Object.fromEntries(
    ['temoin', 'sortie', 'creneaux', 'playwright'].map(k => [k, { type: 'string' }])) });
  const n = Number(a.creneaux);
  if (!a.temoin?.trim() || !a.sortie || !a.playwright || !Number.isSafeInteger(n) || n < 1)
    throw Error('Arguments requis : --temoin NOM --sortie FICHIER --creneaux N --playwright DOSSIER_NODE_MODULES');
  const { chromium } = createRequire(import.meta.url)(join(resolve(a.playwright), 'playwright'));
  const debut = (Math.floor(Date.now() / PAS) + 1) * PAS;
  const fichier = await open(a.sortie, 'wx');
  const arretes = new Set();
  try {
    for (let k = 0; k < n; k++) {
      const t = debut + k * PAS, rotation = (t / PAS) % 4;
      const i = Math.floor(rotation / 2), date = dates[rotation % 2];
      await attendre(Math.max(0, t - Date.now()));
      const creneau = new Date(t).toISOString();
      const browser = await chromium.launch({ headless: false });
      try {
        const lignes = await Promise.all(Object.entries(vendeurs).map(([vendeur, site]) => {
          const base = { temoin: a.temoin, creneau, vendeur, trajet: site.trajets[i], date, devise: 'EUR', chromium: browser.version() };
          if (Date.now() - t >= 60_000) return { ...base, heure: new Date().toISOString(), etat: 'manqué',
            http: null, offres: [], moinsCher: null, prixFinal: null, raison: 'Minute du créneau écoulée.' };
          return mesurer(browser, base, site, i, arretes);
        }));
        await fichier.writeFile(lignes.map(l => JSON.stringify(l)).join('\n') + '\n');
        await fichier.sync();
        console.log(creneau, lignes.map(l => l.vendeur + '=' + l.etat).join(' '));
      } finally { await browser.close(); }
    }
  } finally { await fichier.close(); }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  main().catch(e => { console.error(e.message); process.exitCode = 1; });
