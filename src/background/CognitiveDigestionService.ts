import { NavigationLearningQueue, KnowledgeStore, SurfaceJournal, readPage, applyReadingEffects, DietLog, decideAgency, getCognitivePrivacy, isDomainExcluded, setCognitiveStatus, getCalibratedSurfaceThreshold } from '@shared/comprehension';
import { HashingEmbedder, hashingEmbedFn } from '@shared/comprehension';
import { OffscreenLLMClient, llmPreferences } from '@shared/llm';
import { ensureOffscreenForLLM } from './CognitiveOffscreen';
import { logger } from '@shared/utils/secureLogger';

export const COGNITIVE_PAGE_READY = 'COGNITIVE_PAGE_READY';

let draining: Promise<void> | null = null;

async function drainNavigationQueue(): Promise<void> {
  await llmPreferences.load();
  const prefs = llmPreferences.get();
  if (!prefs.enabled || !prefs.downloadConsented) {
    await setCognitiveStatus({ state: 'unavailable', updatedAt: Date.now(), message: 'Le moteur cognitif local n’est pas activé.' });
    return;
  }

  // `ensure` injecté : depuis le service worker, un message runtime ne peut
  // pas atteindre son propre contexte — on garantit l'offscreen en direct.
  const engine = new OffscreenLLMClient({ timeoutMs: 180000, ensure: ensureOffscreenForLLM });
  await engine.syncStatus(5000);
  if (!engine.isReady()) {
    await setCognitiveStatus({ state: 'unavailable', updatedAt: Date.now(), message: 'Le moteur local est arrêté. Ouvre Cognition pour le relancer.' });
    return;
  }

  const queue = new NavigationLearningQueue();
  const store = new KnowledgeStore();
  const journal = new SurfaceJournal();
  const embed = hashingEmbedFn(new HashingEmbedder());
  const pending = (await queue.load()).slice().reverse();
  await setCognitiveStatus({ state: 'digesting', updatedAt: Date.now(), message: 'Digestion locale en cours…', queued: pending.length });

  for (const page of pending) {
    const privacy = await getCognitivePrivacy();
    if (isDomainExcluded(page.domain, privacy)) {
      await queue.remove(page.url);
      continue;
    }
    const stateRaw = await chrome.storage.local.get('organism_state');
    const energy = Number(stateRaw.organism_state?.energy ?? 75);
    const diet = new DietLog();
    const agency = decideAgency({ energy, recentDiet: await diet.load() });
    if (agency.stance === 'redirect') {
      await setCognitiveStatus({ state: 'queued', updatedAt: Date.now(), domain: page.domain, message: agency.reason, queued: pending.length });
      break;
    }
    const outcome = await readPage(engine, { store, journal }, embed, page.text, {
      now: page.visitedAt,
      domain: page.domain,
      surfaceThreshold: await getCalibratedSurfaceThreshold(),
    });
    await applyReadingEffects(outcome, { now: Date.now(), domain: page.domain, sourceUrl: page.url, sourceTitle: page.title, sourceText: page.text });
    await diet.record({ ts: Date.now(), surfaced: outcome.surface, dominantKind: outcome.dominantKind });
    await queue.remove(page.url);
    await setCognitiveStatus({ state: 'complete', updatedAt: Date.now(), domain: page.domain, message: outcome.surface ? `${outcome.revisions.length} révision(s) ont fait surface.` : 'Digérée en silence.', queued: Math.max(0, pending.length - 1), assimilated: outcome.addedClaims });
  }
}

export function installCognitiveDigestionService(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!message || typeof message !== 'object' || (message as { type?: string }).type !== COGNITIVE_PAGE_READY) {
      return false;
    }
    if (!draining) {
      draining = drainNavigationQueue()
        .catch(async (error) => {
          logger.warn('Digestion cognitive de fond interrompue', error as Error);
          await setCognitiveStatus({ state: 'error', updatedAt: Date.now(), message: 'La digestion a échoué ; la page reste en attente.' });
        })
        .finally(() => { draining = null; });
    }
    // Garder le service worker MV3 vivant jusqu'à la fin de l'inférence.
    void draining.then(() => sendResponse({ ok: true }));
    return true;
  });
}
