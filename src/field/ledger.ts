import type { Measures } from './extract';

export const STORAGE_KEY = 'pt_ledger_v1';
const SESSION_KEY = 'pt_activation_v1';
export const MAX_RECORDS = 200;
const MAX_BYTES = 2_000_000;
const KEYS = ['price', 'crossedPrice', 'timer', 'stock', 'terms', 'fees', 'product', 'shippingOffer', 'deliveryTime', 'returns', 'shippingConflict'] as const;
const SHIPPING_CONFLICT = 'Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu.';
type Snapshot = { at: string; hash: string; measures: Measures };
export type Check = { at: string; httpStatus?: number; hash?: string; measures?: Measures; status: 'changed' | 'same' | 'unknown'; unkept?: boolean; reason?: string };
export type PromiseRecord = {
  id: string;
  url: string;
  original: Snapshot;
  check?: Check;
  priceHistory?: { days: 30; lowest: string; samples: number; from: string; to: string };
};
type StoredRecord = PromiseRecord & { attempt?: 'pending' | 'ready' | 'done'; attemptStartedAt?: string };
type State = { version: 1; records: StoredRecord[]; origins: string[] };
type Storage = { get(key: string): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void> };
export type Activation = { tabId: number; url: string; origin: string; at: number };

export function cleanMeasures(input: unknown): Measures {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Mesures invalides.');
  if (Object.keys(input).some(key => !KEYS.includes(key as typeof KEYS[number]))) throw new Error('Mesure non reconnue.');
  const result: Measures = {};
  for (const key of KEYS) {
    const value = (input as Measures)[key];
    if (value === undefined) continue;
    if (key === 'shippingConflict' && value !== SHIPPING_CONFLICT) throw new Error('Signal de port invalide.');
    if (typeof value !== 'string' || value.length > 2000) throw new Error('Mesure trop longue ou invalide.');
    const normalized = value.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (normalized) result[key] = normalized;
  }
  if (JSON.stringify(result).length > 6000) throw new Error('Mesures trop volumineuses.');
  return result;
}

function amount(value: string | undefined): { value: number; currency: string } | undefined {
  if (!value) return undefined;
  const match = /^(?:(EUR|USD|GBP|CHF|CAD|AUD|JPY|€|\$|£)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(EUR|USD|GBP|CHF|CAD|AUD|JPY|€|\$|£)?$/i.exec(value);
  if (!match || (!match[1] && !match[3]) || (match[1] && match[3])) return undefined;
  const unit = (match[1] || match[3])!.toUpperCase();
  const currency = ({ '€': 'EUR', '$': 'USD', '£': 'GBP' } as Record<string, string>)[unit] || unit;
  return { value: Number(match[2]!.replace(',', '.')), currency };
}

function fee(value: string): { value: number; currency: string; kind: string } | undefined {
  const text = value.toLowerCase().replace(/[.!]$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^(?:livraison gratuite|free shipping)$/.test(text)) return { value: 0, currency: '', kind: 'livraison' };
  if (/^(?:sans frais|aucun frais)$/.test(text)) return { value: 0, currency: '', kind: 'explicitly-free' };
  const label = /^(?:frais(?: de (livraison|service|dossier|reservation|retour))?|livraison|shipping|delivery fee)\s*:\s*/.exec(text);
  const parsed = amount(label ? text.slice(label[0].length) : value);
  if (!parsed) return undefined;
  return { ...parsed, kind: label ? label[1] || (/livraison|shipping|delivery/.test(label[0]) ? 'livraison' : 'all') : 'all' };
}

type ConditionField = 'shippingOffer' | 'deliveryTime' | 'returns';
const conditionLabels = { shippingOffer: 'Condition de port offert', deliveryTime: 'Délai de livraison annoncé', returns: 'Retour ou remboursement' };

/** A change in the carrier, region, unit, or other qualifier breaks comparability.
 * Only the threshold or the stated duration may vary within a comparable pair. */
function compareCondition(key: ConditionField, before: string, after: string) {
  function parse(text: string) {
    const normalized = text.toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '').trim();
    const metric = key === 'shippingOffer' ? /(\d+(?:[.,]\d{1,2})?)\s*(?=€|eur\b)/g
      : /(\d+(?:\s+à\s+\d+)?)\s*(?=heures?\b|h\b|jours?\b|semaines?\b)/g;
    const matches = [...normalized.matchAll(metric)];
    if (matches.length !== 1) return { frame: normalized, numbers: [] };
    const match = matches[0]!;
    return { frame: normalized.replace(metric, '#'), numbers: match[1]!.split(/\s+à\s+/).map(n => Number(n.replace(',', '.'))) };
  }
  const a = parse(before), b = parse(after);
  if (a.frame !== b.frame || a.numbers.length !== b.numbers.length) return undefined;
  const changed = a.numbers.some((n, i) => n !== b.numbers[i]);
  // A refund processing time differs from the window for exercising a return.
  // Keep different refund wording as a measured change without assigning fault.
  if (key === 'returns') return { changed, adverse: false };
  const shifts = a.numbers.map((n, i) => b.numbers[i]! - n);
  // A range that starts later yet retains its upper bound does not establish a
  // worse deadline.
  const adverse = shifts.length === 1 ? shifts[0]! > 0
    : key === 'deliveryTime' && shifts.length === 2 && shifts[0]! >= 0 && shifts[1]! > 0;
  return { changed, adverse };
}

function stockMeaning(value: string): string {
  if (/^(?:en stock|in ?stock)$/i.test(value)) return 'InStock';
  if (/^(?:rupture de stock|out ?of ?stock)$/i.test(value)) return 'OutOfStock';
  return value;
}

function seconds(value: string | undefined): number | undefined {
  if (!value || !/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(value)) return undefined;
  return value.split(':').reduce((total, segment) => total * 60 + Number(segment), 0);
}

/** Absence is not a change. Different products cannot substantiate a comparison. */
export function compareMeasures(before: Measures, after: Measures, elapsedMs: number, responseDurationMs = 0): Pick<Check, 'status' | 'reason'> & { unkept: boolean } {
  if (before.product && !KEYS.some(key => after[key])) return { status: 'unknown', unkept: false, reason: 'Aucune mesure exploitable dans la réponse ; comparaison non établie.' };
  if (!before.product || !after.product) {
    return { status: 'unknown', unkept: false, reason: 'Identité du produit absente de l’une des observations ; comparaison non établie.' };
  }
  if (before.product !== after.product) return { status: 'unknown', unkept: false, reason: 'Les identités de produit diffèrent ; comparaison non établie.' };
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return { status: 'unknown', unkept: false, reason: 'Horloge locale incohérente.' };
  const changes: string[] = [];
  const notes: string[] = [];
  let unkept = false;
  let compared = 0;
  const shippingAmbiguous = !!(before.shippingConflict || after.shippingConflict);
  let missing = shippingAmbiguous;
  for (const key of KEYS.filter(k => k !== 'product' && k !== 'shippingConflict')) {
    // The annotation is never a measure, and ambiguous shipping cannot establish a tariff change.
    if (shippingAmbiguous && (key === 'fees' || key === 'shippingOffer')) continue;
    const a = before[key];
    const b = after[key];
    if (!a || !b) { if (a || b) missing = true; continue; }
    if (key === 'shippingOffer' || key === 'deliveryTime' || key === 'returns') {
      const match = compareCondition(key, a, b);
      if (!match) { missing = true; continue; }
      compared++;
      if (match.changed) {
        changes.push(`${conditionLabels[key]} : ${a} → ${b}.`);
        if (match.adverse) unkept = true;
      }
      continue;
    }
    if (key === 'timer') {
      const start = seconds(a);
      const end = seconds(b);
      if (start === undefined || end === undefined) { missing = true; continue; }
      const elapsed = Math.floor(elapsedMs / 1000);
      const expected = Math.max(0, start - elapsed);
      // The server can render anywhere between request and response completion.
      const upper = Math.max(0, start - Math.floor(Math.max(0, elapsedMs - responseDurationMs) / 1000));
      if (end >= expected - 3 && end <= upper + 3) compared++;
      else if (end > upper + 3) {
        missing = true;
        notes.push(`Minuteur : ${a} dans la page visitée, ${b} dans le HTML reçu après ${elapsed} s. DOM vivant et HTML initial ne permettent pas de conclure à un redémarrage.`);
      } else missing = true;
      continue;
    }
    if (key === 'price' || key === 'crossedPrice' || key === 'fees') {
      const first = key === 'fees' ? fee(a) : amount(a), second = key === 'fees' ? fee(b) : amount(b);
      const sameFee = key !== 'fees' || (first && second && 'kind' in first && 'kind' in second && (first.kind === second.kind || first.kind === 'explicitly-free'));
      if (first && second && sameFee && (first.currency === second.currency || !first.currency || !second.currency)) {
        compared++;
        if (first.value !== second.value) {
          changes.push(`${{ price: 'Prix', crossedPrice: 'Prix barré', fees: 'Frais' }[key]} : ${a} → ${b}.`);
          if (key !== 'crossedPrice' && second.value > first.value) unkept = true;
        }
      } else if (a === b) compared++;
      else missing = true;
    } else {
      compared++;
      if (key === 'stock' && stockMeaning(a) === stockMeaning(b)) continue;
      if (a !== b) {
        changes.push(`${key === 'stock' ? 'Stock' : 'Conditions'} : ${a} → ${b}.`);
        if (key === 'terms' && /^(?:annulation|cancellation) (?:gratuite|sans frais|free)[.!]?$/i.test(a)
          && /^(?:annulation|cancellation) (?:payante|non remboursable|impossible|non-refundable)[.!]?$/i.test(b)) unkept = true;
      }
    }
  }
  if (changes.length) return { status: 'changed', unkept, reason: [...changes, ...notes].join(' ') + (missing ? ' Certaines mesures restent non comparables.' : '') };
  if (!compared || missing) {
    const reason = shippingAmbiguous ? 'Les conditions de port sont ambiguës ; comparaison complète non établie.'
      : !!before.price !== !!after.price ? 'Prix absent de l’une des observations ; comparaison complète non établie.'
      : notes.length ? 'Le minuteur du HTML reçu ne permet pas de confirmer son évolution dans la page ; comparaison non établie.'
      : 'Mesures absentes ou non comparables ; aucun écart établi.';
    return { status: 'unknown', unkept: false, reason };
  }
  return { status: 'same', unkept: false, reason: 'Mesures comparables identiques, après prise en compte du temps écoulé.' };
}

async function snapshot(url: string, at: string, measures: Measures): Promise<Snapshot> {
  const bytes = new TextEncoder().encode(JSON.stringify({ url, at, measures }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  return { at, hash, measures };
}

function publicRecord(record: StoredRecord): PromiseRecord {
  const { attempt: _attempt, attemptStartedAt: _started, ...visible } = record;
  return JSON.parse(JSON.stringify(visible)) as PromiseRecord;
}

/** The only storage owner. All read-modify-write transactions share this queue. */
export class Ledger {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly storage: Storage, private readonly clock: () => number = Date.now, private readonly session?: Storage) {}

  private transaction<T>(operation: (state: State) => Promise<T> | T, write = true): Promise<T> {
    const work = this.queue.then(async () => {
      const data = (await this.storage.get(STORAGE_KEY))[STORAGE_KEY] as State | undefined;
      if (data && (data.version !== 1 || !Array.isArray(data.records) || !Array.isArray(data.origins))) throw new Error('Registre local illisible.');
      const state: State = data || { version: 1, records: [], origins: [] };
      const result = await operation(state);
      if (write) {
        state.records = state.records.slice(-MAX_RECORDS);
        while (new TextEncoder().encode(JSON.stringify(state)).byteLength > MAX_BYTES && state.records.length) state.records.shift();
        await this.storage.set({ [STORAGE_KEY]: state });
      }
      return result;
    });
    this.queue = work.catch(() => undefined);
    return work;
  }

  list(): Promise<PromiseRecord[]> { return this.transaction(s => s.records.map(publicRecord), false); }
  origins(): Promise<string[]> { return this.transaction(s => [...s.origins], false); }
  consent(origin: string): Promise<void> {
    return this.transaction(s => {
      if (s.origins.includes(origin)) return;
      if (s.origins.length >= 100) throw new Error('Limite de boutiques atteinte.');
      s.origins.push(origin);
    });
  }
  retainOrigins(origins: string[]): Promise<void> { return this.transaction(s => { s.origins = s.origins.filter(o => origins.includes(o)); }); }
  clear(): Promise<void> { return this.transaction(s => { s.records = []; s.origins = []; }); }
  prepare(activation: Activation | null): Promise<void> {
    return this.transaction(async () => {
      if (!this.session) throw new Error('Stockage de session indisponible.');
      await this.session.set({ [SESSION_KEY]: activation });
    }, false);
  }
  pendingActivation(): Promise<Activation | null> {
    return this.transaction(async () => {
      if (!this.session) return null;
      return (await this.session.get(SESSION_KEY))[SESSION_KEY] as Activation | null || null;
    }, false);
  }

  capture(url: string, input: unknown): Promise<PromiseRecord> {
    return this.transaction(async state => {
      const measures = cleanMeasures(input);
      if (!KEYS.some(key => key !== 'product' && key !== 'shippingConflict' && measures[key])) throw new Error('Aucune mesure à retenir.');
      const at = new Date(this.clock()).toISOString();
      const row: StoredRecord = { id: crypto.randomUUID(), url, original: await snapshot(url, at, measures) };
      const current = amount(measures.price);
      const cutoff = this.clock() - 30 * 86400_000;
      if (measures.product && measures.crossedPrice && current) {
        const history = state.records.filter(r => r.url === url && r.original.measures.product === measures.product)
          .flatMap(r => [r.original, ...(r.check?.measures ? [r.check] : [])])
          .filter(s => s.measures?.product === measures.product && Date.parse(s.at) >= cutoff && Date.parse(s.at) < Date.parse(at))
          .map(s => ({ ...s, price: amount(s.measures?.price) }))
          .filter(s => s.price?.currency === current.currency);
        if (history.length) {
          row.priceHistory = { days: 30, lowest: `${Math.min(...history.map(h => h.price!.value))} ${current.currency}`, samples: history.length,
            from: history.map(h => h.at).sort()[0]!, to: history.map(h => h.at).sort()[history.length - 1]! };
        }
      }
      state.records.push(row);
      return publicRecord(row);
    });
  }

  private record(state: State, id: string): StoredRecord {
    const row = state.records.find(r => r.id === id);
    if (!row) throw new Error('Promesse introuvable.');
    return row;
  }
  beginFetch(id: string): Promise<PromiseRecord> {
    return this.transaction(s => {
      const row = this.record(s, id);
      if (row.attempt) throw new Error('Une tentative a déjà été effectuée pour cette promesse.');
      row.attempt = 'pending';
      row.check = { at: new Date(this.clock()).toISOString(), status: 'unknown', reason: 'Vérification lancée ; aucun constat disponible (interruption possible).' };
      row.attemptStartedAt = row.check.at;
      return publicRecord(row);
    });
  }
  finishFetch(id: string, httpStatus?: number): Promise<void> {
    return this.transaction(s => {
      const row = this.record(s, id);
      if (row.attempt !== 'pending') throw new Error('Vérification indisponible.');
      row.attempt = 'ready';
      row.check = { at: new Date(this.clock()).toISOString(), ...(httpStatus !== undefined && { httpStatus }), status: 'unknown', reason: 'Réponse reçue ; mesures non encore extraites.' };
    });
  }
  failFetch(id: string, reason: string, httpStatus?: number): Promise<void> {
    return this.transaction(s => {
      const row = this.record(s, id);
      row.attempt = 'done';
      row.check = { at: new Date(this.clock()).toISOString(), ...(httpStatus !== undefined && { httpStatus }), status: 'unknown', reason };
    });
  }
  check(id: string, input: unknown): Promise<PromiseRecord> {
    return this.transaction(async s => {
      const row = this.record(s, id);
      if (row.attempt !== 'ready' || !row.check) throw new Error('Aucune réponse à comparer.');
      const measures = cleanMeasures(input);
      const comparison = compareMeasures(row.original.measures, measures, Date.parse(row.check.at) - Date.parse(row.original.at),
        row.attemptStartedAt ? Math.max(0, Date.parse(row.check.at) - Date.parse(row.attemptStartedAt)) : 0);
      row.check = { ...await snapshot(row.url, row.check.at, measures), ...(row.check.httpStatus !== undefined && { httpStatus: row.check.httpStatus }), ...comparison };
      row.attempt = 'done';
      return publicRecord(row);
    });
  }
}
