/** Pure, conservative extraction shared by the content entry and inert popup parsing. */
export type Measures = Partial<Record<'price'|'crossedPrice'|'timer'|'stock'|'terms'|'fees'|'product', string>>;

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();
const fold = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const sensitive = /(?:^|[^a-z])(?:bank|banking|banque|bancaire|credit-agricole|creditmutuel|bnpparibas|boursorama|bourso|lcl|societegenerale|caisse-epargne|lapostebanque|laposte-banque|health|medical|sante|patient|doctolib|ameli|hopital|hospital|pharmacie|pharmacy|impots|gouv|gov|administration|admin|fiscal|assurance-maladie|account|compte|private|prive|profile|profil|login|signin|auth|oauth|connexion|password|reset-password|inbox|messagerie)(?:[^a-z]|$)/;
const personal = /@|https?:|\b(?:client|customer|patient|beneficiaire|titulaire|adresse|address|email|telephone|tel|iban|carte bancaire)\b|\b(?:\d[ .-]?){9,}\b/i;

/** No DOM/global browser access: also called by the service worker. */
export function allowedPage(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash) return false;
    let decoded = `${parsed.hostname}${parsed.pathname}`;
    for (let i = 0; i < 2; i++) decoded = decodeURIComponent(decoded);
    if (sensitive.test(fold(decoded)) || personal.test(decoded)) return false;
    // Unknown query parameters can contain names, search terms or session tokens.
    for (const [key, value] of parsed.searchParams) {
      if (!/^(?:id|pid|sku|product|product_id|variant|lang|currency)$/i.test(key) || !/^[a-z0-9_-]{1,64}$/i.test(value)) return false;
    }
    return true;
  } catch { return false; }
}

export function isSensitiveDocument(root: ParentNode): boolean {
  if (root.querySelector('input[type="password" i], [autocomplete^="cc-" i], [autocomplete="current-password" i], [autocomplete="new-password" i], [itemtype*="Medical"], [itemtype*="Patient"], [itemtype*="BankOrCreditUnion"]')) return true;
  return Array.from(root.querySelectorAll('title,h1,h2,[role="heading"]')).some(element => sensitive.test(fold(element.textContent || '')));
}

const excluded = 'input,textarea,select,option,script,style,noscript,template,svg,iframe,[contenteditable]:not([contenteditable="false"]),[hidden],[aria-hidden="true"]';
function ignored(element: Element): boolean {
  if (element.closest(excluded)) return true;
  for (let current: Element | null = element; current; current = current.parentElement) {
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(current.getAttribute('style') || '')) return true;
    const view = current.ownerDocument.defaultView;
    // Schema.org meta values are intentionally non-rendered metadata.
    if (current.isConnected && view && !current.matches('meta')) {
      const style = view.getComputedStyle(current);
      if (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility) || style.opacity === '0') return true;
    }
  }
  return false;
}
function textOf(element: Element): string {
  if (ignored(element)) return '';
  return normalize(Array.from(element.childNodes).map(node => node.nodeType === 3 ? node.textContent || '' : node.nodeType === 1 ? textOf(node as Element) : '').join(' '));
}

/** Deliberately narrow lexicon; generic 'validate' is not a purchase. */
export function isCommitmentControl(element: Element): boolean {
  if (!element.matches('button,a[href],[role="button"]') || ignored(element) || element.matches(':disabled,[aria-disabled="true"]')) return false;
  const label = fold(textOf(element)).replace(/[’']/g, "'");
  return /^(?:(?:payer|commander|acheter|reserver)(?: maintenant| la commande| ma commande| mon panier)?|s'abonner|valider (?:la|ma) commande|confirmer (?:la|ma) reservation|buy(?: now)?|pay(?: now)?|place order|book(?: now)?|subscribe)(?:\s*[:–-]?\s*\d[\d .,]*\s*(?:€|eur|usd|gbp))?[.!]?$/i.test(label);
}

const currencies: Record<string, string> = { '€': 'EUR', '$': 'USD', '£': 'GBP', EUR: 'EUR', USD: 'USD', GBP: 'GBP', CHF: 'CHF', CAD: 'CAD', AUD: 'AUD', JPY: 'JPY' };
const amountPattern = '(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d{1,9})(?:[.,]\\d{1,2})?';
const moneyPattern = `(${amountPattern})\\s*(€|\\$|£|EUR|USD|GBP|CHF|CAD|AUD|JPY)(?![a-z])`;
function money(amount: unknown, currency: unknown): string | undefined {
  if (!['string', 'number'].includes(typeof amount) || typeof currency !== 'string') return undefined;
  const digits = String(amount).replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
  const code = currencies[currency.toUpperCase()];
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(digits) || !code) return undefined;
  const [whole, fraction] = digits.split('.');
  return `${Number(whole)}${fraction && Number(fraction) ? '.' + fraction.padEnd(2, '0') : ''} ${code}`;
}
function readMoney(text: string): string[] {
  return Array.from(text.matchAll(new RegExp(moneyPattern, 'gi'))).map(match => money(match[1], match[2])).filter((value): value is string => !!value);
}
function unique(values: string[]): string | undefined {
  const distinct = [...new Set(values)];
  return distinct.length === 1 ? distinct[0] : undefined;
}
function productName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = normalize(value);
  return text && text.length <= 120 && !personal.test(fold(text)) && !/[<>]/.test(text) ? text : undefined;
}
function availability(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return /^(?:https?:\/\/schema.org\/)?(InStock|OutOfStock|LimitedAvailability|PreOrder|SoldOut|BackOrder)$/.exec(value)?.[1];
}

type JsonObject = Record<string, unknown>;
function structured(root: ParentNode): { measures: Measures; ambiguous: boolean } {
  const products: JsonObject[] = [], offers: JsonObject[] = [];
  let visited = 0, overflow = false;
  const visit = (value: unknown, depth = 0): void => {
    if (!value || typeof value !== 'object') return;
    if (++visited > 2000 || depth > 20) { overflow = true; return; }
    if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return; }
    const obj = value as JsonObject;
    const types = [obj['@type']].flat();
    if (types.some(type => type === 'Product' || type === 'https://schema.org/Product')) products.push(obj);
    if (types.some(type => type === 'Offer' || type === 'https://schema.org/Offer')) offers.push(obj);
    Object.values(obj).forEach(item => visit(item, depth + 1));
  };
  const scripts = Array.from(root.querySelectorAll('script[type="application/ld+json"]'));
  if (scripts.length > 16) return { measures: {}, ambiguous: true };
  for (const script of scripts) {
    const raw = script.textContent || '';
    if (raw.length > 200000) return { measures: {}, ambiguous: true };
    try { visit(JSON.parse(raw)); } catch { /* Invalid metadata is not evidence. */ }
  }
  const microProducts = Array.from(root.querySelectorAll('[itemscope][itemtype~="https://schema.org/Product"], [itemscope][itemtype~="http://schema.org/Product"]'));
  const microOffers = Array.from(root.querySelectorAll('[itemscope][itemtype~="https://schema.org/Offer"], [itemscope][itemtype~="http://schema.org/Offer"]'));
  if (overflow || products.length > 1 || offers.length > 1 || microProducts.length > 1 || microOffers.length > 1) return { measures: {}, ambiguous: true };
  const measures: Measures = {};
  const offer = offers[0];
  if (offer) {
    const price = money(offer.price, offer.priceCurrency);
    if (price) {
      measures.price = price;
      const stock = availability(offer.availability);
      if (stock) measures.stock = stock;
      const name = productName(products[0]?.name);
      if (name) measures.product = name;
    }
  }
  const micro = microOffers[0];
  if (micro && !ignored(micro)) {
    const prop = (scope: Element, name: string): string | undefined => {
      const elements = Array.from(scope.querySelectorAll(`[itemprop~="${name}"]`)).filter(el => el.closest('[itemscope]') === scope && !ignored(el));
      if (elements.length !== 1) return undefined;
      const element = elements[0]!;
      return element.matches('meta') ? element.getAttribute('content') || undefined : textOf(element);
    };
    const price = money(prop(micro, 'price'), prop(micro, 'priceCurrency'));
    if (price && measures.price && price !== measures.price) return { measures: {}, ambiguous: true };
    if (price) {
      measures.price = price;
      const name = microProducts[0] ? productName(prop(microProducts[0], 'name')) : undefined;
      if (name && measures.product && name !== measures.product) return { measures: {}, ambiguous: true };
      if (name) measures.product = name;
    }
  }
  return { measures, ambiguous: false };
}

function context(button: Element): Element | null {
  const boundary = button.closest('section,article,form,[itemscope]');
  // A submit-only form often sits inside the product's promise block.
  if (boundary?.matches('form') && textOf(boundary) === textOf(button)) {
    return boundary.parentElement?.closest('section,article,[itemscope]') || boundary;
  }
  if (boundary) return boundary;
  const parent = button.parentElement;
  return parent && !parent.matches('body,html') ? parent : null;
}

export function extractMeasures(root: ParentNode): Measures {
  if (isSensitiveDocument(root)) return {};
  const metadata = structured(root);
  if (metadata.ambiguous) return {};
  const controls = Array.from(root.querySelectorAll('button,a[href],[role="button"]')).filter(isCommitmentControl);
  const contexts = [...new Set(controls.map(context).filter((value): value is Element => !!value))];
  // The shared capture/recheck contract has no product selector: never guess across cards.
  if (contexts.length > 1) return {};
  const result = { ...metadata.measures };
  const scope = contexts[0];
  if (!scope) return result;
  const prices: string[] = [], crossed: string[] = [], timers: string[] = [], stocks: string[] = [], terms: string[] = [], fees: string[] = [];
  const lines: string[] = [];
  const walk = (element: Element): void => {
    if (ignored(element) || element.matches('button,a,[role="button"]')) return;
    if (element.matches('del,s')) { crossed.push(...readMoney(textOf(element))); return; }
    // Keep block boundaries; never retain an entire page or arbitrary prose.
    let line = '';
    const flush = (): void => { if (line.trim()) lines.push(normalize(line)); line = ''; };
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === 3) line += node.textContent || '';
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (child.matches('div,p,section,article,form,li,ul,ol,dl,dt,dd,br,del,s')) { flush(); walk(child); }
        else line += ' ' + textOf(child);
      }
    }
    flush();
  };
  walk(scope);
  for (const line of lines.slice(0, 200)) {
    if (line.length > 500 || personal.test(fold(line))) continue;
    const timer = /(?:expire(?: dans)?|se termine dans|temps restant|offre valable encore|time left|ends in)\s*:?\s*(\d{1,2}:[0-5]\d(?::[0-5]\d)?)(?!\d)/i.exec(line);
    if (timer) timers.push(timer[1]!);
    const stock = /\b(?:plus que|il reste|seulement)\s+\d{1,5}\s+(?:articles?|produits?|pieces?|pièces?|places?|chambres?)(?:\s+(?:en stock|disponibles?))?\b/i.exec(line);
    if (stock) stocks.push(stock[0]);
    else if (/^(?:en stock|rupture de stock|indisponible|out of stock|in stock)$/i.test(line)) stocks.push(line);
    // Full-line matching prevents dropping a negation or customer-specific suffix.
    if (/^(?:annulation|cancellation)\s+(?:gratuite|payante|sans frais|non remboursable|impossible|free|non-refundable)(?:\s+(?:sous|jusqu['’]à|avant|within)\s+\d{1,3}\s+(?:jours?|heures?|days?|hours?))?[.!]?$/i.test(line)) terms.push(line);
    const fee = new RegExp(`^(frais(?: de (?:livraison|service|dossier|reservation|réservation))?|shipping|delivery fee)\\s*:?\\s*${moneyPattern}[.!]?$`, 'i').exec(line);
    if (fee) fees.push(`${fee[1]} : ${money(fee[2], fee[3])}`);
    else if (/^(?:sans frais|livraison gratuite|free shipping|aucun frais)[.!]?$/i.test(line)) fees.push(line);
    else if (!timer && !stock && !/^annulation|^cancellation/i.test(line)) prices.push(...readMoney(line));
  }
  for (const [key, values] of Object.entries({ crossedPrice: crossed, timer: timers, stock: stocks, terms, fees })) {
    const value = unique(values);
    if (value) result[key as keyof Measures] = value;
  }
  const price = unique(prices);
  if (price && result.price && price !== result.price) return {};
  if (price && !result.price) result.price = price;
  return result;
}
