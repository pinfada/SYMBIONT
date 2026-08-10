import type { Claim } from './types';

const OVERVIEW_PATTERNS = [
  /\b(?:quels?|quelles?|liste|montre|affiche)\b[\s\S]*\bcroyances?\b/i,
  /\b(?:résume|resume|résumer|resumer|synthèse|synthese)\b[\s\S]*\b(?:croyances?|mémoire|memoire)\b/i,
  /\b(?:croyances?|mémoire|memoire)\b[\s\S]*\b(?:résume|resume|synthèse|synthese)\b/i,
  /\bque (?:sais|sait)\b/i,
];

const MAX_OVERVIEW_CLAIMS = 80;
const MAX_OVERVIEW_CHARS = 12_000;

/** Une demande globale doit parcourir le modèle, pas faire une recherche de similarité. */
export function isMemoryOverviewRequest(prompt: string): boolean {
  return OVERVIEW_PATTERNS.some((pattern) => pattern.test(prompt));
}

export interface ChatMemoryContext {
  text: string;
  overview: boolean;
}

function selectOverviewClaims(claims: Claim[]): { selected: Claim[]; omitted: number } {
  const candidates = [...claims].sort(
    (a, b) => b.salience - a.salience || b.lastSeen - a.lastSeen,
  );
  const selected: Claim[] = [];
  let chars = 0;
  for (const claim of candidates) {
    if (selected.length >= MAX_OVERVIEW_CLAIMS) break;
    const addition = claim.text.length + 10;
    if (selected.length > 0 && chars + addition > MAX_OVERVIEW_CHARS) break;
    selected.push(claim);
    chars += addition;
  }
  return { selected, omitted: candidates.length - selected.length };
}

export function buildChatMemoryContext(
  prompt: string,
  allClaims: Claim[],
  relevantClaims: Claim[],
): ChatMemoryContext {
  const overview = isMemoryOverviewRequest(prompt);
  const candidates = overview ? selectOverviewClaims(allClaims).selected : relevantClaims;

  if (candidates.length === 0) {
    return {
      overview,
      text:
        '\n\nMÉMOIRE DE NAVIGATION : vide. Si la question porte sur les pages consultées ou les croyances, dis clairement que la mémoire ne contient encore aucune croyance.',
    };
  }

  const selected = candidates;

  const list = selected.map((claim, index) => `${index + 1}. ${claim.text}`).join('\n');
  const omitted = overview ? allClaims.length - selected.length : 0;

  if (overview) {
    return {
      overview: true,
      text:
        `\n\nMÉMOIRE DE NAVIGATION — ${allClaims.length} croyance(s) au total, ${selected.length} fournie(s) ci-dessous :\n${list}` +
        (omitted > 0 ? `\n(${omitted} croyance(s) omise(s) à cause de la limite de contexte.)` : '') +
        '\n\nINSTRUCTION DE FIDÉLITÉ : résume exclusivement les croyances numérotées ci-dessus. Regroupe-les par thèmes sans ajouter de fait, de capacité ou de limitation qui ne figure pas dans la liste. Ne transforme pas le mot « croyance » en personne. Si un élément est ambigu, indique-le au lieu de le compléter.',
    };
  }

  return {
    overview: false,
    text:
      `\n\nEXTRAITS PERTINENTS DE LA MÉMOIRE DE NAVIGATION :\n${list}` +
      '\n\nINSTRUCTION DE FIDÉLITÉ : utilise ces extraits seulement s’ils répondent à la question. N’invente aucun fait, visite, capacité ou limitation absent des extraits.',
  };
}
