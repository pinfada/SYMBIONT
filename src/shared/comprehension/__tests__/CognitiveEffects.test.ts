import { applyReadingEffects, CognitiveMurmurStore } from '../CognitiveEffects';
import type { KVStorage } from '../KnowledgeStore';
import type { ReadingOutcome } from '../readingService';

function memoryStorage(seed: Record<string, unknown> = {}): KVStorage {
  const values = { ...seed };
  return {
    get: async (key) => key in values ? { [key]: values[key] } : {},
    set: async (items) => { Object.assign(values, items); },
  };
}

function outcome(surface: boolean): ReadingOutcome {
  return {
    score: surface ? 0.9 : 0.1,
    surface,
    dominantKind: surface ? 'contredit' : 'nouveau',
    revisions: surface ? [{ claimText: 'Une croyance est remise en cause', kind: 'contredit', confidence: 0.9, rationale: 'La source apporte une objection.' }] : [],
    verdicts: [],
    claimCount: 2,
    modelSize: 7,
    addedClaims: 2,
  };
}

describe('CognitiveEffects', () => {
  it('nourrit et fait évoluer l’organisme après assimilation', async () => {
    const storage = memoryStorage({ organism_state: {
      energy: 40, consciousness: 50, mood: 'hungry', evolutionStage: 1,
      experience: 95, lastFeedTime: 1, pagesVisited: 2, knowledgeGained: 5,
      socialInteractions: 0, size: 120, position: 'bottom-right', behavior: 'curious',
      visible: true, currentPageType: 'learning', isActive: true, lastUpdate: 1,
    } });

    await applyReadingEffects(outcome(true), { now: 1000, domain: 'example.test', storage });
    const state = (await storage.get('organism_state')).organism_state as Record<string, unknown>;
    expect(state.energy).toBeGreaterThan(40);
    expect(state.lastFeedTime).toBe(1000);
    expect(state.knowledgeGained).toBe(7);
    expect(state.evolutionStage).toBe(2);
    expect(state.mood).toBe('excited');
  });

  it('crée un murmure uniquement pour une révision qui fait surface', async () => {
    const storage = memoryStorage();
    const store = new CognitiveMurmurStore(storage);
    await store.append(outcome(false), { now: 1 });
    expect(await store.load()).toHaveLength(0);
    await store.append(outcome(true), { now: 2, domain: 'example.test', sourceUrl: 'https://example.test/article', sourceText: 'Introduction. Une croyance est remise en cause par cette étude.' });
    expect(await store.load()).toEqual([expect.objectContaining({ kind: 'contredit', read: false, domain: 'example.test', sourceUrl: 'https://example.test/article', excerpt: expect.stringContaining('croyance') })]);
  });
});
