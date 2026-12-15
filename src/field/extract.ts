/** Pure, conservative extraction shared by the content entry and inert popup parsing. */
export type Measures = Partial<Record<'price'|'crossedPrice'|'timer'|'stock'|'terms'|'fees'|'product'|'shippingOffer'|'deliveryTime'|'returns'|'shippingConflict', string>>;

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();
const fold = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
import { personal, sensitive } from './url';
import { independentStatements, shopStatements, statementFamily, statementKey, statementStart, statementText, unknownFollowing } from './offer-statements';
export { allowedPage } from './url';

// A hidden login modal is common on public product pages. Rendering evidence
// is required; aria-hidden, inert and opacity alone never suffice.
function definitelyHidden(element: Element): boolean {
  const live = element.isConnected && element.ownerDocument.defaultView;
  if (live) {
    if (['hidden', 'collapse'].includes(live.getComputedStyle(element).visibility)) return true;
    for (let current: Element | null = element; current; current = current.parentElement) {
      if (live.getComputedStyle(current).display === 'none') return true;
    }
    return false;
  }
  let visibility = '';
  for (let current: Element | null = element; current; current = current.parentElement) {
    const style = (current as HTMLElement).style;
    if (current.hasAttribute('hidden') || style?.display === 'none' || current.matches('dialog:not([open])')) return true;
    if (!visibility && style?.visibility) visibility = style.visibility;
  }
  return ['hidden', 'collapse'].includes(visibility);
}

const passwordSelector = 'input[type="password" i], [autocomplete="current-password" i], [autocomplete="new-password" i]';
// A closed panel can still occupy space. Only the rendered page can establish
// its effective styling. The inert replay must keep the password exclusion.
function closedDisabledPanel(element: Element): boolean {
  const panel = element.closest('[inert][aria-hidden="true"]');
  const view = panel?.ownerDocument.defaultView;
  if (!panel?.isConnected || !view || panel.contains(panel.ownerDocument.activeElement) ||
      panel.matches('dialog[open],[popover]') || panel.querySelector('dialog[open],[popover]')) return false;
  const style = view.getComputedStyle(panel);
  if (!['block', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'flow-root'].includes(style.display) ||
      style.opacity !== '0' || style.pointerEvents !== 'none') return false;
  const passwords = Array.from(panel.querySelectorAll(passwordSelector));
  return passwords.length > 0 && passwords.every(field => field.matches('input:disabled'));
}

const fields = 'input,textarea,select,option,[contenteditable]:not([contenteditable="false"])';
function headingText(element: Element): string {
  if (element.closest(fields)) return '';
  return Array.from(element.childNodes).map(node => node.nodeType === 3 ? node.textContent || '' : node.nodeType === 1 ? headingText(node as Element) : '').join(' ');
}
export function isSensitiveDocument(root: ParentNode): boolean {
  if (root.querySelector('[autocomplete^="cc-" i], [itemtype*="Medical"], [itemtype*="Patient"], [itemtype*="BankOrCreditUnion"]')) return true;
  const passwords = root.querySelectorAll(passwordSelector);
  const offerContexts = passwords.length ? layout(root).contexts : [];
  if (Array.from(passwords).some(element => offerContexts.some(scope => scope.contains(element)) ||
      (!definitelyHidden(element) && !closedDisabledPanel(element)))) return true;
  return Array.from(root.querySelectorAll('title,h1,h2,[role="heading"]')).some(element => {
    const label = fold(headingText(element));
    if (!sensitive.test(label)) return false;
    const withoutLogin = label.replace(/\b(?:login|signin|auth|oauth|connexion|password|reset-password)\b/g, '');
    return sensitive.test(withoutLogin) || element.matches('title') || (!definitelyHidden(element) && !closedDisabledPanel(element));
  });
}

const excluded = '.et_pb_toggle_close .et_pb_toggle_content,input,textarea,select,option,script,style,noscript,template,svg,iframe,[contenteditable]:not([contenteditable="false"]),[hidden],[aria-hidden="true"]';
function ignored(element: Element): boolean {
  const closedDetails = element.closest('details:not([open])');
  if (closedDetails && !closedDetails.querySelector('summary')?.contains(element)) return true;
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
function textOf(element: Element, cache?: Map<Element, string>, nonCurrent?: Set<Element>): string {
  const cached = cache?.get(element);
  if (cached !== undefined) return cached;
  if (nonCurrent?.has(element) || ignored(element)) { cache?.set(element, ''); return ''; }
  const text = normalize(Array.from(element.childNodes).map(node => node.nodeType === 3 ? node.textContent || '' : node.nodeType === 1 ? textOf(node as Element, cache, nonCurrent) : '').join(' '));
  cache?.set(element, text);
  return text;
}

/** These labels identify an offer at an action, never evidence of a purchase. */
function commitmentAmount(text: string): string | undefined {
  const label = fold(normalize(text)).replace(/[’']/g, "'");
  if (label.length > 160) return undefined;
  const action = /^(?:(?:payer|commander|acheter|reserver)(?: maintenant| la commande| ma commande| mon panier)?|s'abonner|ajouter au panier|passer (?:la|ma) commande|valider et payer|proceder au paiement|valider (?:la|ma) commande|confirmer (?:la|ma) reservation|buy(?: now)?|pay(?: now)?|place order|book(?: now)?|subscribe)/.exec(label);
  if (!action) return undefined;
  let suffix = label.slice(action[0].length).trim().replace(/[.!]$/, '').trim();
  if (!suffix) return '';
  suffix = suffix.replace(/^(?:[：:•·|]\s*|[-–—]\s+)/, '');
  if (suffix.startsWith('(') && suffix.endsWith(')')) suffix = suffix.slice(1, -1).trim();
  return readMoney(suffix)[0];
}

function commitmentLabel(text: string): boolean {
  return commitmentAmount(text) !== undefined;
}

// Discard only an explicitly decorative glyph, never hidden words or amounts.
function controlText(element: Element): string {
  if (element.closest(fields)) return '';
  if (element.matches('[aria-hidden="true"]') && /^[\s\uE000-\uF8FF]*$/.test(headingText(element))) return '';
  return Array.from(element.childNodes).map(node => node.nodeType === 3 ? node.textContent || '' : node.nodeType === 1 ? controlText(node as Element) : '').join(' ');
}

export function isCommitmentControl(element: Element): boolean {
  if (!element.matches('button,a[href],[role="button"]') || element.matches(':disabled,[aria-disabled="true"]')) return false;
  // Most links are navigation: reject their labels before any computed style.
  if (!commitmentLabel(controlText(element))) return false;
  return !ignored(element) && commitmentLabel(textOf(element));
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
  // Match the whole amount: never salvage a suffix from malformed/negative values.
  const amountText = normalize(text).replace(/(\d)\s*([.,])\s+(\d{1,2})(?=\s|€|$)/g, '$1$2$3').replace(/(\d)\s+([.,])(?=\d{1,2}(?:\s|€|$))/g, '$1$2');
  const prefix = new RegExp(`^(€|\\$|£)\\s*(${amountPattern})(?:\\s+TTC)?$`).exec(amountText);
  if (prefix) { const value = money(prefix[2], prefix[1]); return value ? [value] : []; }
  const match = new RegExp(`^${moneyPattern}(?:\\s+TTC)?$`, 'i').exec(amountText);
  const value = match && money(match[1], match[2]);
  return value ? [value] : [];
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
function sameProductName(a: string | undefined, b: string): boolean {
  // Only typographic separators surrounded by spaces; never SKU punctuation.
  const separators = (name: string) => name.replace(/ ([–—])(?= )/g, ' -');
  return !!a && separators(a) === separators(b);
}
function availability(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return /^(?:https?:\/\/schema.org\/)?(InStock|OutOfStock|LimitedAvailability|PreOrder|SoldOut|BackOrder)$/.exec(value)?.[1];
}

type JsonObject = Record<string, unknown>;
/** Repeated declarations are one offer only with independent identifiers and
 * agreeing measurements. Name/price equality alone never identifies a variant. */
function collapseDeclarations(products: JsonObject[], offers: JsonObject[]): void {
  if (products.length <= 1 && offers.length <= 1) return;
  const linked = products.filter(product => offers.includes(product.offers as JsonObject));
  const first = linked[0], offer = first?.offers as JsonObject | undefined;
  if (!first || !offer || typeof first.sku !== 'string' || !first.sku ||
      typeof offer.url !== 'string' || !/^https?:\/\//.test(offer.url) ||
      !productName(first.name) || !money(offer.price, offer.priceCurrency)) return;
  // Subjects of reviews have no Offer. Only an otherwise matching product may
  // be ignored; an unrelated Product or a nested/standalone Offer still poisons.
  if (products.some(product => !linked.includes(product) &&
      (product.offers !== undefined || product.name !== first.name || (product.sku !== undefined && product.sku !== first.sku))) ||
      offers.some(candidate => !linked.some(product => product.offers === candidate))) return;
  const agrees = (objects: JsonObject[], keys: string[]): boolean => keys.every(key =>
    new Set(objects.filter(object => object[key] !== undefined).map(object => JSON.stringify(object[key]))).size <= 1);
  if (!agrees(products, ['url', 'gtin', 'gtin13', 'mpn', 'color', 'size', 'model']) ||
      !agrees(offers, ['sku', 'name', 'gtin', 'gtin13', 'seller', 'itemCondition', 'priceSpecification'])) return;
  if (!linked.every(product => {
    const candidate = product.offers as JsonObject;
    return product.name === first.name && product.sku === first.sku && candidate.url === offer.url &&
      money(candidate.price, candidate.priceCurrency) === money(offer.price, offer.priceCurrency) &&
      availability(candidate.availability) === availability(offer.availability) &&
      (candidate.sku === undefined || candidate.sku === product.sku);
  })) return;
  products.splice(0, products.length, first);
  offers.splice(0, offers.length, offer);
}

function structured(root: ParentNode): { measures: Measures; ambiguous: boolean } {
  const elements = (selector: string): Element[] => [
    ...('matches' in root && (root as Element).matches(selector) ? [root as Element] : []),
    ...Array.from(root.querySelectorAll(selector)),
  ];
  const products: JsonObject[] = [], offers: JsonObject[] = [];
  let visited = 0, overflow = false;
  const visit = (value: unknown, depth = 0): void => {
    if (overflow || !value || typeof value !== 'object') return;
    if (++visited > 2000 || depth > 20) { overflow = true; return; }
    if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return; }
    const obj = value as JsonObject;
    const types = [obj['@type']].flat();
    if (types.some(type => type === 'Product' || type === 'https://schema.org/Product')) products.push(obj);
    if (types.some(type => type === 'Offer' || type === 'https://schema.org/Offer')) offers.push(obj);
    Object.values(obj).forEach(item => visit(item, depth + 1));
  };
  const scripts = Array.from(root.querySelectorAll('script[type="application/ld+json"]'));
  // Bound total work, including empty scripts, instead of mistaking a set of
  // small review declarations for several offers.
  visited = scripts.length;
  if (visited > 2000) return { measures: {}, ambiguous: true };
  let characters = 0;
  for (const script of scripts) {
    if (script.closest(fields)) continue;
    const raw = script.textContent || '';
    characters += raw.length;
    if (characters > 200000) return { measures: {}, ambiguous: true };
    try { visit(JSON.parse(raw)); } catch { /* Invalid metadata is not evidence. */ }
    if (overflow) return { measures: {}, ambiguous: true };
  }
  const microProducts = elements('[itemscope][itemtype~="https://schema.org/Product"], [itemscope][itemtype~="http://schema.org/Product"]');
  const microOffers = elements('[itemscope][itemtype~="https://schema.org/Offer"], [itemscope][itemtype~="http://schema.org/Offer"]');
  collapseDeclarations(products, offers);
  if (overflow || products.length > 1 || offers.length > 1 || microProducts.length > 1 || microOffers.length > 1) return { measures: {}, ambiguous: true };
  const measures: Measures = {};
  const offer = offers[0];
  if (offer) {
    const price = money(offer.price, offer.priceCurrency);
    if (price) {
      measures.price = price;
      const stock = availability(offer.availability);
      if (stock) measures.stock = stock;

    }
  }
  // Identity requires an actual Product -> Offer relationship, not proximity in a graph.
  if (offer && products[0] && [products[0].offers].flat().includes(offer)) {
    const name = productName(products[0].name);
    if (name) measures.product = name;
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
      const name = microProducts[0]?.contains(micro) ? productName(prop(microProducts[0], 'name')) : undefined;
      if (name && measures.product && name !== measures.product) return { measures: {}, ambiguous: true };
      if (name) measures.product = name;
    }
  }
  return { measures, ambiguous: false };
}

function primaryHeading(root: ParentNode): Element | undefined {
  const headings = Array.from(root.querySelectorAll('h1')).filter(element => !!textOf(element));
  return headings.length === 1 && productName(textOf(headings[0]!)) ? headings[0] : undefined;
}

// Desktop/mobile submit duplicates may share one form. Different forms,
// actions, nested offers or variant controls are not interchangeable.
function oneAction(controls: Element[], heading?: Element): boolean {
  if (controls.length === 1) return true;
  const form = controls[0]?.closest('form');
  if (!form || !heading || form.querySelector('article,[itemscope],select,input[type="radio"],input[type="checkbox"]')) return false;
  if (Array.from(form.querySelectorAll('h1,h2,h3')).some(title => !sameProductName(productName(textOf(title)), textOf(heading)))) return false;
  const label = normalize(textOf(controls[0]!));
  return controls.every(control => control.closest('form') === form &&
    control.closest('section,article,[itemscope]') === form.closest('section,article,[itemscope]') &&
    control.matches('button:not([type]),button[type="submit"]') && !control.hasAttribute('form') &&
    commitmentAmount(textOf(control)) === '' && normalize(textOf(control)) === label);
}

function context(button: Element, heading: Element | undefined, controls: Element[]): Element | null {
  // Expand a quantity form/actions wrapper only inside the unique primary H1's
  // container. Never cross another article/section/product boundary to reach it.
  if (heading) {
    for (let candidate = button.parentElement; candidate && !candidate.matches('body,html'); candidate = candidate.parentElement) {
      if (candidate.contains(heading)) {
        if (oneAction(controls.filter(control => candidate!.contains(control)), heading)) return candidate;
        break;
      }
      if (candidate.matches('section,article,[itemscope]')) break;
    }
  }
  const boundary = button.closest('section,article,form,[itemscope]');
  if (boundary?.matches('form') && textOf(boundary) === textOf(button)) {
    return boundary.parentElement?.closest('section,article,[itemscope]') || boundary;
  }
  if (boundary) return boundary;
  const parent = button.parentElement;
  return parent && !parent.matches('body,html') ? parent : null;
}

function layout(root: ParentNode) {
  const controls = Array.from(root.querySelectorAll('button,a[href],[role="button"]')).filter(isCommitmentControl);
  const heading = primaryHeading(root);
  const controlContexts = new Map(controls.map(control => [control, context(control, heading, controls)]));
  const contexts = [...new Set(Array.from(controlContexts.values()).filter((value): value is Element => !!value))];
  return { controls, heading, controlContexts, contexts };
}

function globalProduct(root: ParentNode): ReturnType<typeof structured> {
  // Body metadata can contradict the head or introduce another variant.
  return structured(root);
}

/** A chosen control scopes capture. Without one, ambiguous replay stays unknown. */
export function extractMeasures(root: ParentNode, selectedControl?: Element): Measures {
  if (isSensitiveDocument(root)) return {};
  const { controls, heading, controlContexts, contexts } = layout(root);
  if (selectedControl && !controls.includes(selectedControl)) return {};
  if (!selectedControl && contexts.length > 1) return {};
  const scope = selectedControl ? controlContexts.get(selectedControl) : contexts[0];
  if (selectedControl && !scope) return {};
  if (scope && !oneAction(controls.filter(control => controlContexts.get(control) === scope), heading)) return {};
  return extractScope(root, scope, contexts, !!selectedControl, heading);
}

function extractScope(root: ParentNode, scope: Element | null | undefined, contexts: Element[], contextual: boolean, heading?: Element, replayName?: string): Measures {
  const textCache = new Map<Element, string>();
  // Two independent old-price annotations exclude a current-price candidate;
  // they do not prove CSS visibility or justify recording a crossed price.
  // This replay exception requires the original identity, unique H1 and one
  // independently identified Product/Offer, never equality to the old amount.
  const identity = replayName && scope && heading && scope.contains(heading) &&
    sameProductName(productName(textOf(heading)), replayName) ? globalProduct(root) : undefined;
  const nonCurrent = new Set<Element>(identity && !identity.ambiguous && sameProductName(identity.measures.product, replayName!)
    ? Array.from(scope!.querySelectorAll('.product-price--old.text-decoration-line-through')) : []);
  const readText = (element: Element) => textOf(element, textCache, nonCurrent);
  const shopOnly = (): Measures => {
    if (!contextual || replayName) return {};
    const policies = policyMeasures(shopStatements(root, scope!, contexts, readText));
    // A public shipping threshold is retainable without an identified variant.
    // It is neither charged fees nor a comparable product observation.
    return policies.shippingOffer ? { shippingOffer: policies.shippingOffer } : {};
  };
  const metadata = structured(contextual ? scope! : root);
  const result = { ...metadata.measures };
  if (!scope) return metadata.ambiguous ? {} : result;
  const otherContexts = contexts.filter(candidate => candidate !== scope && scope.contains(candidate));
  const regularPrices: string[] = [], buttonPrices: string[] = [];
  const prices: string[] = [], totals: string[] = [], crossed: string[] = [], timers: string[] = [], stocks: string[] = [], terms: string[] = [], fees: string[] = [];
  let hasTotal = false, invalidPrice = false;
  const lines: string[] = [];
  const statements: string[] = [];
  // Some delivery accordions place their complete port statement after a BR,
  // following unrelated logistics prose. Keep only a complete final line;
  // a trailing qualifier cancels it rather than being silently dropped.
  const finalLine = (element: Element): string => {
    const parts = [''];
    const visit = (node: Element): void => {
      if (ignored(node)) return;
      if (node.matches('br')) { parts.push(''); return; }
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3) parts[parts.length - 1] += child.textContent || '';
        else if (child.nodeType === 1) visit(child as Element);
      }
    };
    visit(element);
    // Only the observed neutral logistics prefix is separable. An unknown
    // preceding sentence may restrict eligibility and must not be discarded.
    const prefix = normalize(parts.slice(0, -1).join(' '));
    if (prefix !== 'Pour des questions logistiques, votre commande peut être livrée en plusieurs colis.') return '';
    return normalize(parts[parts.length - 1]!);
  };
  const walk = (element: Element, policiesBlocked = false): void => {
    if (nonCurrent.has(element) || ignored(element) || element.matches('button,a,[role="button"],aside') || otherContexts.includes(element)) return;
    const whole = readText(element);
    if (!policiesBlocked && !statementStart(whole) && element.matches('p') && element.querySelector('br')) {
      const tail = finalLine(element);
      if (statementStart(tail)) statements.push(unknownFollowing(element, readText) ? tail + ' [qualification inconnue]' : tail);
    }
    if (statementStart(whole) && !element.querySelector('button,[role="button"],h1,h2,input,select') &&
        !independentStatements(element, readText)) {
      const complete = unknownFollowing(element, readText) ? statementText(whole) + ' [qualification inconnue]' : statementText(whole);
      const legacyFee = /^livraison gratuite[.!]?$/i.test(complete) || new RegExp(`^livraison\\s*:?\\s*${moneyPattern}[.!]?$`, 'i').test(complete);
      if (statementKey(complete) || legacyFee) {
        if (!policiesBlocked) { lines.push(complete); statements.push(complete); }
        return;
      }
      // An unknown qualifier cancels this policy, not independent descendant
      // prices, charged fees, cancellation terms, timers or crossed prices.
      if (!policiesBlocked) statements.push(complete);
      policiesBlocked = true;
      if (!element.querySelector('div,p,section,article,li,tr,del,s')) return;
    }
    if (element.matches('del,s')) { crossed.push(...readMoney(readText(element))); return; }
    // Table rows preserve the relationship between label and amount.
    if (element.matches('tr')) { lines.push(readText(element)); return; }
    let line = '';
    const flush = (): void => { if (line.trim()) lines.push(normalize(line)); line = ''; };
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === 3) line += node.textContent || '';
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (child.tagName.includes('-') || child.matches('h1,h2,h3,div,p,section,article,form,li,ul,ol,dl,dt,dd,table,thead,tbody,tfoot,tr,br,del,s,aside')) { flush(); walk(child, policiesBlocked); }
        else if (!child.matches('button,a,[role="button"]')) line += ' ' + readText(child);
      }
    }
    flush();
  };
  walk(scope);
  for (const control of Array.from(scope.querySelectorAll('button,a[href],[role="button"]')).filter(isCommitmentControl)) {
    if (otherContexts.some(other => other.contains(control))) continue;
    const amount = commitmentAmount(readText(control));
    if (amount) { prices.push(amount); buttonPrices.push(amount); }
  }
  for (const line of lines.slice(0, 200)) {
    if (line.length > 500 || personal.test(fold(line))) continue;
    const timer = /(?:expire(?: dans)?|se termine dans|temps restant|offre valable encore|time left|ends in)\s*:?\s*(\d{1,2}:[0-5]\d(?::[0-5]\d)?)(?!\d)/i.exec(line);
    if (timer) timers.push(timer[1]!);
    const stock = /\b(?:plus que|il reste|seulement)\s+\d{1,5}\s+(?:articles?|produits?|pieces?|pièces?|places?|chambres?)(?:\s+(?:en stock|disponibles?))?\b/i.exec(line);
    if (stock) stocks.push(stock[0]);
    else if (/^(?:disponibilit[ée]\s*:\s*)?(?:en stock|rupture de stock|indisponible|out of stock|in stock)$/i.test(line)) stocks.push(line.replace(/^disponibilit[ée]\s*:\s*/i, ''));
    // Full-line matching preserves negations and excludes personal exceptions.
    if (/^(?:(?:annulation|cancellation)\s+(?:gratuite|payante|sans frais|non remboursable|impossible|free|non-refundable)(?:\s+(?:sous|jusqu['’]à|avant|within)\s+\d{1,3}\s+(?:jours?|heures?|days?|hours?))?|retours?\s+(?:gratuits?|payants?|sans frais|impossibles?)(?:\s+(?:sous|pendant|dans les)\s+\d{1,3}\s+jours?)?)[.!]?$/i.test(line)) terms.push(line);
    if (/^total\b|^montant (?:total|[àa] payer)\b/i.test(line)) {
      hasTotal = true;
      const total = line.replace(/^(?:total(?: TTC| [àa] payer| de (?:la|ma) commande)?|montant (?:total|[àa] payer))\s*:?\s*/i, '');
      totals.push(...readMoney(total));
      // An unreadable total poisons the total set instead of selecting another.
      if (!readMoney(total).length) totals.push('');
      continue;
    }
    const fee = new RegExp(`^(frais(?: de (?:livraison|service|dossier|reservation|réservation|retour))?|livraison|shipping|delivery fee)\\s*:?\\s*${moneyPattern}[.!]?$`, 'i').exec(line);
    if (fee) fees.push(`${fee[1]} : ${money(fee[2], fee[3])}`);
    else if (/^(?:sans frais|livraison gratuite|free shipping|aucun frais)[.!]?$/i.test(line)) fees.push(line);
    else if (!timer && !stock && !/^(?:annulation|cancellation|retours?|remboursement|satisfait|frais|port|livraison|shipping|delivery|sous-total)\b/i.test(line)) {
      const priceText = line.replace(/^prix(?: TTC| de vente| habituel| promotionnel)?\s*:?\s*/i, '').replace(/^[^—–]+ [—–] /, '');
      const amounts = readMoney(priceText);
      const competing = Array.from(line.matchAll(new RegExp(moneyPattern, 'gi'))).length > 1;
      if (competing || (!amounts.length && (/^prix\b/i.test(line) || (/^[-+\d€$£]/.test(line) && /€|\$|£|\b(?:EUR|USD|GBP|CHF|CAD|AUD|JPY)\b/i.test(line))))) invalidPrice = true;
      if (/^prix habituel\b/i.test(line)) regularPrices.push(...amounts);
      else prices.push(...amounts);
    }
  }
  if (regularPrices.length) {
    const global = heading && scope.contains(heading) ? globalProduct(root) : undefined;
    const current = global && !global.ambiguous && sameProductName(global.measures.product, readText(heading!))
      ? global.measures.price : undefined;
    // "Prix habituel" may be an old price during a sale. Its label alone never
    // establishes a current amount, even when it is the only number in view.
    for (const regular of regularPrices) {
      if (regular === unique(buttonPrices) || regular === current || (metadata.measures.product && regular === metadata.measures.price)) prices.push(regular);
      else invalidPrice = true;
    }
  }
  // Cart totals describe the basket, never one Product's name or stock metadata.
  if (hasTotal) {
    for (const key of Object.keys(result)) delete result[key as keyof Measures];
    crossed.length = 0; stocks.length = 0;
  } else if (metadata.ambiguous) return shopOnly();
  else if (invalidPrice || new Set(prices).size > 1) {
    return replayName ? replayGlobalConditions(root, scope, contexts, heading, replayName, readText) : shopOnly();
  }
  for (const [key, values] of Object.entries({ crossedPrice: crossed, timer: timers, stock: stocks, terms, fees })) {
    const value = unique(values);
    if (value) result[key as keyof Measures] = value;
  }
  const price = unique(hasTotal ? totals : prices);
  if (!hasTotal && contextual && heading && scope.contains(heading) && !otherContexts.some(other => other.contains(heading))) {
    const global = globalProduct(root);
    const name = productName(readText(heading));
    if (!global.ambiguous && name && sameProductName(global.measures.product, name)) {
      if ((price && global.measures.price && price !== global.measures.price) ||
          (result.price && global.measures.price && result.price !== global.measures.price) ||
          (result.product && !sameProductName(result.product, name))) return {};
      Object.assign(result, { ...global.measures, ...result });
    }
  }
  if (price && result.price && price !== result.price) return {};
  if (price && !result.price) result.price = price;
  if (result.price) {
    statements.push(...shopStatements(root, scope, contexts, readText));
    const policies = policyMeasures(statements);
    for (const [key, value] of Object.entries(policies)) {
      if (value !== result.terms && value !== result.fees) result[key as keyof Measures] = value;
    }
  } else Object.assign(result, shopOnly());
  return result;
}


function policyMeasures(statements: string[]): Measures {
  const result: Measures = {};
  const shipping = statements.filter(line => statementKey(line) === 'shippingOffer' && !personal.test(fold(line)));
  if (new Set(shipping).size > 1) result.shippingConflict = 'Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu.';
  for (const key of ['shippingOffer', 'deliveryTime', 'returns'] as const) {
    const values = statements.filter(line => statementFamily(line) === key);
    const value = values.every(line => !personal.test(fold(line)) && statementKey(line) === key) ? unique(values) : undefined;
    if (value) result[key] = value;
  }
  return result;
}


/** A price conflict cannot erase independently attributable shop conditions.
 * This path is replay-only and deliberately returns no price, stock or fees. */
function replayGlobalConditions(root: ParentNode, scope: Element, contexts: Element[], heading: Element | undefined,
  name: string, read: (element: Element) => string): Measures {
  const metadata = structured(root);
  if (metadata.ambiguous || !heading || !scope.contains(heading) ||
      !sameProductName(productName(read(heading)), name) || !sameProductName(metadata.measures.product, name) || !metadata.measures.price) return {};
  // Require one visible price atom corroborating this single Product/Offer. A
  // different metadata price or a malformed amount is not identity evidence.
  const atoms = Array.from(scope.querySelectorAll('p,span,bdi'));
  if (!atoms.some(element => readMoney(read(element)).includes(metadata.measures.price!))) return {};
  const completeText = (element: Element): string => {
    const visible = read(element);
    // Hidden text could be a qualification. No partial replay through that gap,
    // including live CSS; external CSS remains unresolved in an inert document.
    return normalize(headingText(element)) === visible ? visible : '';
  };
  const statements = shopStatements(root, scope, contexts, completeText);
  const result: Measures = {};
  for (const key of ['shippingOffer', 'deliveryTime', 'returns'] as const) {
    const values = statements.filter(line => statementFamily(line) === key);
    if (!values.length) continue;
    const value = unique(values);
    if (!value || values.some(line => personal.test(fold(line)) || statementKey(line) !== key)) return {};
    result[key] = value;
  }
  return Object.keys(result).length ? { product: name, ...result } : {};
}

/** Replay needs the original identity; anonymous baskets and ambiguous names stay unknown. */
export function extractMeasuresForReplay(root: ParentNode, original: Measures): Measures {
  const name = productName(original.product);
  if (!name || name !== original.product || isSensitiveDocument(root)) return {};
  const { controls, heading, controlContexts, contexts } = layout(root);
  if (!controls.length) {
    const metadata = structured(root);
    return !metadata.ambiguous && sameProductName(metadata.measures.product, name) ? { ...metadata.measures, product: name } : {};
  }
  const matches: Measures[] = [];
  for (const scope of contexts) {
    // Never substitute a same-named recommendation for the primary product.
    if (heading && sameProductName(productName(textOf(heading)), name) && !scope.contains(heading)) continue;
    if (!oneAction(controls.filter(control => controlContexts.get(control) === scope), heading)) continue;
    const measures = extractScope(root, scope, contexts, true, heading, name);
    if (sameProductName(measures.product, name) && Object.keys(measures).some(key => key !== 'product' && key !== 'shippingConflict')) matches.push({ ...measures, product: name });
  }
  return matches.length === 1 ? matches[0]! : {};
}
