import { readFile } from 'node:fs/promises';

const [fichierA, fichierB] = process.argv.slice(2);
if (!fichierA || !fichierB) throw Error('Usage : node comparer.mjs A.jsonl B.jsonl');
async function charger(fichier) {
  const index = new Map(), temoins = new Set();
  for (const texte of (await readFile(fichier, 'utf8')).trim().split(/\r?\n/).filter(Boolean)) {
    const l = JSON.parse(texte), cle = JSON.stringify([l.creneau, l.vendeur]);
    if (index.has(cle)) throw Error('Recherche en double dans ' + fichier + ' : ' + cle);
    temoins.add(l.temoin);
    index.set(cle, l);
  }
  if (temoins.size !== 1) throw Error('Un seul témoin non vide attendu dans ' + fichier);
  return index;
}
const [a, b] = await Promise.all([charger(fichierA), charger(fichierB)]);
if (a.values().next().value.temoin === b.values().next().value.temoin) throw Error('Témoins de même nom.');
const id = o => JSON.stringify([o.depart, o.libelle]);
const arrondi = n => Number(n.toFixed(2));
function ecart(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { a: x, b: y, identique: x === y, euros: arrondi(y - x), pourcent: x ? arrondi(100 * (y - x) / x) : null };
}
let communs = 0;
for (const [cle, x] of a) {
  const y = b.get(cle);
  if (!y) continue;
  communs++;
  const r = { vendeur: x.vendeur, creneau: x.creneau, trajet: x.trajet, date: x.date,
    temoins: [x.temoin, y.temoin], etats: [x.etat, y.etat] };
  const minute = l => Math.floor(Date.parse(l.heure) / 60000) === Date.parse(l.creneau) / 60000;
  if (x.date !== y.date || JSON.stringify(x.trajet) !== JSON.stringify(y.trajet) || x.devise !== y.devise
      || !minute(x) || !minute(y) || x.etat !== 'ok' || y.etat !== 'ok') r.comparable = false;
  else {
    const idsA = x.offres.map(id), idsB = y.offres.map(id);
    const uniques = new Set(idsA).size === idsA.length && new Set(idsB).size === idsB.length;
    const memes = uniques && idsA.length === idsB.length && idsA.every(k => idsB.includes(k));
    r.comparable = true;
    r.minimum = ecart(x.moinsCher, y.moinsCher);
    r.memeOrdre = uniques ? JSON.stringify(idsA) === JSON.stringify(idsB) : null;
    r.ecartsOffres = x.offres.flatMap(o => {
      const k = id(o), autres = y.offres.filter(v => id(v) === k);
      return autres.length === 1 && idsA.filter(i => i === k).length === 1
        ? [{ depart: o.depart, libelle: o.libelle, ...ecart(o.prix, autres[0].prix) }] : [];
    });
    r.prixIdentiques = r.ecartsOffres.some(v => !v.identique) ? false : memes ? true : null;
    r.final = ecart(x.prixFinal, y.prixFinal);
  }
  console.log(JSON.stringify(r));
}
console.error(communs + ' couples vendeur/créneau communs sur ' + a.size + ' et ' + b.size + ' lignes.');
