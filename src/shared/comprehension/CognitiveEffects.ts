import { logger } from '@shared/utils/secureLogger';
import type { OrganismState } from '@shared/services/OrganismStateManager';
import type { DeltaKind } from './types';
import type { ReadingOutcome } from './readingService';
import type { KVStorage } from './KnowledgeStore';

export interface CognitiveMurmur {
  id: string;
  ts: number;
  kind: DeltaKind;
  text: string;
  rationale: string;
  domain?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  excerpt?: string;
  read: boolean;
}

const MURMUR_KEY = 'symbiont_cognitive_murmurs';
const ORGANISM_KEY = 'organism_state';
const MAX_MURMURS = 30;

function chromeStorage(): KVStorage | undefined {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return undefined;
  return {
    get: (key) => chrome.storage.local.get(key) as Promise<Record<string, unknown>>,
    set: (items) => chrome.storage.local.set(items) as Promise<void>,
  };
}

export class CognitiveMurmurStore {
  constructor(private readonly storage: KVStorage | undefined = chromeStorage()) {}

  async load(): Promise<CognitiveMurmur[]> {
    if (!this.storage) return [];
    const raw = await this.storage.get(MURMUR_KEY);
    return Array.isArray(raw[MURMUR_KEY]) ? raw[MURMUR_KEY] as CognitiveMurmur[] : [];
  }

  async append(outcome: ReadingOutcome, opts: { now: number; domain?: string; sourceUrl?: string; sourceTitle?: string; sourceText?: string }): Promise<CognitiveMurmur[]> {
    if (!this.storage || !outcome.surface) return this.load();
    const current = await this.load();
    const fresh = outcome.revisions.map((revision, index): CognitiveMurmur => ({
      id: `${opts.now}-${index}-${revision.kind}`,
      ts: opts.now,
      kind: revision.kind,
      text: revision.claimText,
      rationale: revision.rationale,
      ...(opts.domain ? { domain: opts.domain } : {}),
      ...(opts.sourceUrl ? { sourceUrl: opts.sourceUrl } : {}),
      ...(opts.sourceTitle ? { sourceTitle: opts.sourceTitle } : {}),
      ...(opts.sourceText ? { excerpt: findExcerpt(opts.sourceText, revision.claimText) } : {}),
      read: false,
    }));
    const next = [...fresh, ...current].slice(0, MAX_MURMURS);
    await this.storage.set({ [MURMUR_KEY]: next });
    return next;
  }

  async markAllRead(): Promise<void> {
    if (!this.storage) return;
    const items = await this.load();
    if (!items.some((item) => !item.read)) return;
    await this.storage.set({ [MURMUR_KEY]: items.map((item) => ({ ...item, read: true })) });
  }
}

function findExcerpt(source: string, claim: string): string {
  const sentences = source.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]?/g) ?? [];
  const words = new Set(claim.toLowerCase().split(/\W+/).filter((word) => word.length > 4));
  let best = '';
  let score = -1;
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    const current = [...words].filter((word) => lower.includes(word)).length;
    if (current > score) { score = current; best = sentence.trim(); }
  }
  return (best || source.trim()).slice(0, 320);
}

function evolutionStage(experience: number): number {
  const thresholds = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500];
  let stage = 1;
  thresholds.forEach((threshold, index) => {
    if (experience >= threshold) stage = index + 1;
  });
  return stage;
}

/** Relie une digestion réussie à la voix et au métabolisme visibles. */
export async function applyReadingEffects(
  outcome: ReadingOutcome,
  opts: { now: number; domain?: string; sourceUrl?: string; sourceTitle?: string; sourceText?: string; storage?: KVStorage },
): Promise<void> {
  const storage = opts.storage ?? chromeStorage();
  if (!storage) return;

  try {
    await new CognitiveMurmurStore(storage).append(outcome, opts);

    if (outcome.addedClaims > 0) {
      const raw = await storage.get(ORGANISM_KEY);
      const current = raw[ORGANISM_KEY] as OrganismState | undefined;
      if (current) {
        const revisionBonus = outcome.revisions.length * 3;
        const experience = current.experience + outcome.addedClaims * 4 + revisionBonus;
        const next: OrganismState = {
          ...current,
          energy: Math.min(100, current.energy + Math.min(12, 3 + outcome.addedClaims)),
          consciousness: Math.min(100, current.consciousness + Math.min(6, outcome.addedClaims * 0.5 + revisionBonus * 0.2)),
          experience,
          evolutionStage: evolutionStage(experience),
          knowledgeGained: Math.max(current.knowledgeGained, outcome.modelSize),
          lastFeedTime: opts.now,
          lastUpdate: opts.now,
          mood: outcome.surface ? 'excited' : 'curious',
          behavior: outcome.surface ? 'focused' : current.behavior,
        };
        await storage.set({ [ORGANISM_KEY]: next });
      }
    }

    if (outcome.surface && typeof chrome !== 'undefined' && chrome.action?.setBadgeText) {
      await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
      await chrome.action.setBadgeText({ text: String(Math.min(9, outcome.revisions.length)) });
    }
  } catch (error) {
    logger.warn('Effets cognitifs non appliqués', error as Error);
  }
}
