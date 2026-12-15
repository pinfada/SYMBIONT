// Shared by the worker, popup and content script. No DOM access here.
const sensitiveWords = 'bank|banking|banque|bancaire|credit-agricole|creditmutuel|bnpparibas|boursorama|bourso|lcl|societegenerale|caisse-epargne|lapostebanque|laposte-banque|health|medical|sante|patient|doctolib|ameli|hopital|hospital|pharmacie|pharmacy|impots|gouv|gov|administration|admin|fiscal|assurance-maladie|account|compte|private|prive|profile|profil|login|signin|auth|oauth|authentification|identification|se-connecter|sign-in|log-in|password|reset-password|inbox|messagerie';
const wordBoundary = (words: string): RegExp => new RegExp(`(?:^|[^a-z])(?:${words})(?:[^a-z]|$)`);
export const sensitive = wordBoundary(sensitiveWords + '|connexion');
const sensitivePath = wordBoundary(sensitiveWords);
// “Connexion” also describes products (e.g. connexion sans fil). On a path,
// distinguish sign-in endpoints from product slugs. Visible credentials and
// sensitive document headings are independently excluded at the time of click.
const signInPath = /(?:^|\/)(?:connexion(?:[-_](?:securisee?|client|utilisateur|membre|sso|pro|(?:ou[-_])?inscription|espace[-_]client))?|(?:espace|page|user)[-_]connexion)(?:[./;]|$)/;
export const personal = /@|https?:|\b(?:client|customer|patient|beneficiaire|titulaire|adresse|address|email|telephone|tel|iban|carte bancaire)\b|\b(?:\d[ .-]?){9,}\b/i;

const tracking = /^(?:utm_[a-z0-9_]+|gclid|dclid|fbclid|msclkid|gbraid|wbraid|mc_cid|mc_eid|yclid|srsltid|ttclid|twclid)$/i;
const productParameter = /^(?:id|pid|sku|product|product_id|variant|lang|currency)$/i;

/** The only form of a visited address that may enter the ledger or a replay. */
export function captureUrl(raw: string): string | undefined {
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.hash) return;
    let path = url.pathname;
    for (let i = 0; i < 2; i++) path = decodeURIComponent(path);
    const folded = path.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (path.includes(';') || sensitive.test(url.hostname) || sensitivePath.test(folded) || signInPath.test(folded) || personal.test(url.hostname + path)) return;
    const discard = new Set<string>();
    for (const [key, value] of url.searchParams) {
      if (tracking.test(key)) discard.add(key);
      else if (!productParameter.test(key) || !/^[a-z0-9_-]{1,64}$/i.test(value)) return;
    }
    for (const key of discard) url.searchParams.delete(key);
    return url.href.length <= 2048 ? url.href : undefined;
  } catch { return undefined; }
}

export function allowedPage(raw: string): boolean {
  return captureUrl(raw) !== undefined;
}
