// src/shared/comprehension/readingService.ts
//
// L'acte de lecture *persistant* du symbiote : il lit une page (à la demande,
// sur geste — aucune permission invasive), la digère dans son modèle du monde
// persistant, et journalise ce qui a fait surface. Le modèle grossit d'une
// session à l'autre.

import type { ChatCapable } from '../llm/ContentAnalysis';
import { digestPage, type DigestResult } from './digest';
import type { EmbedFn } from './embedFn';
import type { KnowledgeStore } from './KnowledgeStore';
import type { SurfaceJournal } from './SurfaceJournal';

export interface ReadingDeps {
  store: KnowledgeStore;
  journal: SurfaceJournal;
}

export interface ReadingOutcome extends DigestResult {
  /** Taille du modèle du monde après digestion. */
  modelSize: number;
  /** Nombre de croyances réellement ajoutées pendant cette digestion. */
  addedClaims: number;
}

/**
 * Lit et digère une page dans le modèle persistant. Retourne le résultat +
 * la taille du modèle. `now` est injecté (déterminisme/testabilité).
 */
export async function readPage(
  engine: ChatCapable,
  deps: ReadingDeps,
  embed: EmbedFn,
  text: string,
  opts: { domain?: string; now: number; surfaceThreshold?: number },
): Promise<ReadingOutcome> {
  const model = await deps.store.load();
  const sizeBefore = model.size();

  const result = await digestPage(engine, model, embed, text, {
    now: opts.now,
    ...(opts.domain ? { domain: opts.domain } : {}),
  });

  await deps.store.save(model);

  const surface = result.surface && result.score >= (opts.surfaceThreshold ?? 0.5);
  const revisions = surface ? result.revisions : [];
  if (surface && revisions.length > 0) {
    await deps.journal.append(revisions, {
      now: opts.now,
      ...(opts.domain ? { domain: opts.domain } : {}),
    });
  }

  const modelSize = model.size();
  return { ...result, surface, revisions, modelSize, addedClaims: Math.max(0, modelSize - sizeBefore) };
}
