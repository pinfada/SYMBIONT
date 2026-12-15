/** Whole statements from a closed grammar; never free prose or inferred charges. */
export type StatementKey = 'shippingOffer' | 'deliveryTime' | 'returns';
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const statementText = (text: string): string => text.replace(/^[✓✔]\s*/, '');
const clean = (text: string) => fold(statementText(text));

export function statementStart(text: string): boolean {
  return /^(?:livraison\b|frais de port\b|port offert\b|delais? de livraison\b|retours?\b|remboursement\b|satisfait ou rembourse\b|(?:colissimo domicile|mondial relay)\s*:)/.test(clean(text));
}

const amount = '\\d{1,6}(?:[.,]\\d{1,2})?\\s*€';
const territory = 'en (?:france(?: metropolitaine)?|europe)';
const carrier = '(?:en|avec|par) (?:mondial relay|colissimo(?: domicile)?|chronopost)';
const threshold = `(?:des|a partir de) ${amount}(?: d['’]achat)?`;
const exclusion = '(?:sauf (?:les )?(?:iles|produits volumineux|produits soldes)|hors (?:pros|commandes professionnelles)|\\(hors pros et commandes specifiques realisees sur-mesure hors du eshop\\))';
const shipping = new RegExp(`^(?:livraison (?:offerte|gratuite)|frais de port offerts|port offert)(?: (?:${threshold}|${territory}|${carrier}|${exclusion}|sinon ${amount}))+[.!]?$`);
const duration = '\\d{1,3}(?: a \\d{1,3})?\\s*(?:h|heures?|jours?|semaines?)(?: ouvre(?:e)?s?)?';
const delivery = new RegExp(`^(?:(?:colissimo domicile|mondial relay) : )?livraison (?:en|sous|dans) ${duration}(?: ${territory})?[.!]?$`);
const returns = new RegExp(`^(?:satisfait ou rembourse(?: sous \\d{1,3} jours?)?(?: hors frais de retour)?|retours? (?:gratuits?|payants?|sans frais|impossibles?)(?: (?:sous|pendant|dans les) \\d{1,3} jours?)?(?: sauf produits soldes)?|remboursement de ${amount}(?: hors frais de retour(?: de ${amount})?)?)[.!]?$`);

export function statementKey(text: string): StatementKey | undefined {
  if (text.length > 500) return undefined;
  const label = clean(text);
  if (shipping.test(label) &&
      (label.match(/(?:des|a partir de) \d/g) || []).length <= 1 &&
      (label.match(new RegExp(territory, 'g')) || []).length <= 1 &&
      (label.match(new RegExp(carrier, 'g')) || []).length <= 1) return 'shippingOffer';
  if (delivery.test(label)) return 'deliveryTime';
  if (returns.test(label)) return 'returns';
  return undefined;
}

/** Broad family is used only to poison ambiguous sets, never to accept text. */
export function statementFamily(text: string): StatementKey | undefined {
  const label = clean(text);
  if (/^(?:frais de port|port offert|livraison (?:offerte|gratuite|pas offerte))\b/.test(label)) return 'shippingOffer';
  if (/^(?:livraison|delais? de livraison|colissimo domicile|mondial relay)\b/.test(label)) return 'deliveryTime';
  if (/^(?:retours?|remboursement|satisfait ou rembourse)\b/.test(label)) return 'returns';
  return undefined;
}

const neutralReassurance = (text: string): boolean => /^(?:paiement securise|transaction securisee|produit certifie|achats solidaires|aide et contact|emballage soigne pour vos commandes|100% made in normandie|emballages recyclables)[.!]?$/.test(clean(text));

export function independentStatements(element: Element, read: (element: Element) => string): boolean {
  if (element.querySelectorAll('*').length > 100) return true;
  const count = (node: Element): number => Math.max(statementStart(read(node)) || neutralReassurance(read(node)) ? 1 : 0,
    Array.from(node.children).reduce((sum, child) => sum + count(child), 0));
  return count(element) > 1;
}

/** An adjoining unknown block may qualify the statement; never drop it. */
export function unknownFollowing(element: Element, read: (element: Element) => string): boolean {
  const next = element.nextElementSibling;
  if (!next || next.matches('button,[role="button"],h1,h2,h3,form') || next.querySelector('button,[role="button"],input,select')) return false;
  const text = read(next);
  return !!text && !statementStart(text) &&
    !neutralReassurance(text) &&
    !/^(?:annulation|cancellation|frais|total|prix|en stock|disponibilite|rupture de stock)\b/.test(clean(text)) &&
    !/^\d+(?:[.,]\d{1,2})?\s*(?:€|EUR)(?: TTC)?$/.test(text);
}

// Only explicit shop-wide landmarks/reassurance strips. Arbitrary nearby prose,
// product descriptions, recommendation cards and third-party offers are not global.
const landmark = 'header,footer,[role="banner"]';
const reassurance = '.reassurance,.woocommerce-store-notice,.page-bottom .jy_reassurance_default,.announcement-bar';
const shopStrip = landmark + ',' + reassurance;
const productBoundary = 'article,form,main,aside,[itemscope][itemtype*="Product"]';

export function shopStatements(root: ParentNode, scope: Element, contexts: Element[], read: (element: Element) => string): string[] {
  const statements: string[] = [];
  const walk = (element: Element): void => {
    if (element === scope || contexts.includes(element) || element.matches(productBoundary)) return;
    // A heading can assign every descendant to another seller. No partial salvage.
    if (element.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]')) return;
    const text = read(element);
    if (!text) return;
    if (statementStart(text) && !element.querySelector(`button,[role="button"],h1,h2,input,select,${productBoundary}`) && !independentStatements(element, read)) {
      // Invalid statements still participate in ambiguity; no shorter fallback.
      statements.push(unknownFollowing(element, read) ? statementText(text) + ' [qualification inconnue]' : statementText(text));
      return;
    }
    // A generic footer can contain other products under plain text titles.
    // Only descend into a declared shop notice inside a mixed landmark.
    if (element.matches(landmark) && !element.matches(reassurance)) {
      for (const notice of Array.from(element.querySelectorAll(reassurance))) {
        if (!notice.closest(productBoundary)) walk(notice);
      }
      return;
    }
    for (const child of Array.from(element.children)) walk(child);
  };
  const strips = Array.from(root.querySelectorAll(shopStrip)).filter(element =>
    !scope.contains(element) && !element.closest(productBoundary) &&
    !contexts.some(context => context.contains(element)));
  const outer = strips.filter(element => !strips.some(other => other !== element && other.contains(element)));
  // Refuse oversized areas altogether, never salvage a truncated condition.
  if (outer.length > 12 || outer.reduce((sum, strip) => sum + strip.querySelectorAll('*').length, 0) > 800) return [];
  for (const strip of outer) walk(strip);
  // Product reassurance may be a sibling of the title/actions wrapper. Only
  // the same explicit product container with one H1 and one offer may own it.
  const product = scope.closest('.product-info-main');
  if (product && product.querySelectorAll('h1').length === 1 && scope.contains(product.querySelector('h1')) &&
      !contexts.some(other => other !== scope && product.contains(other))) {
    for (const strip of Array.from(product.querySelectorAll('.jy_product_reassurance,.product-reassurance'))) {
      if (!scope.contains(strip) && !strip.querySelector('button,[role="button"],input,select') && strip.querySelectorAll('*').length <= 100) walk(strip);
    }
  }
  return statements;
}
