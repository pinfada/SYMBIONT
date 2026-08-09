import type { KVStorage } from './KnowledgeStore';

export interface CognitivePrivacySettings {
  paused: boolean;
  excludedDomains: string[];
}

export interface CognitiveStatus {
  state: 'idle' | 'queued' | 'digesting' | 'complete' | 'error' | 'unavailable';
  updatedAt: number;
  domain?: string;
  message: string;
  queued?: number;
  assimilated?: number;
}

export type MurmurFeedback = 'useful' | 'wrong';

const SETTINGS_KEY = 'symbiont_cognitive_privacy';
const STATUS_KEY = 'symbiont_cognitive_status';
const FEEDBACK_KEY = 'symbiont_cognitive_feedback';

function storage(): KVStorage | undefined {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return undefined;
  return { get: (key) => chrome.storage.local.get(key) as Promise<Record<string, unknown>>, set: (items) => chrome.storage.local.set(items) as Promise<void> };
}

export async function getCognitivePrivacy(store = storage()): Promise<CognitivePrivacySettings> {
  if (!store) return { paused: false, excludedDomains: [] };
  const raw = (await store.get(SETTINGS_KEY))[SETTINGS_KEY] as Partial<CognitivePrivacySettings> | undefined;
  return { paused: Boolean(raw?.paused), excludedDomains: Array.isArray(raw?.excludedDomains) ? raw.excludedDomains : [] };
}

export async function setCognitivePrivacy(value: CognitivePrivacySettings, store = storage()): Promise<void> {
  await store?.set({ [SETTINGS_KEY]: { paused: value.paused, excludedDomains: [...new Set(value.excludedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean))] } });
}

export function isDomainExcluded(domain: string, settings: CognitivePrivacySettings): boolean {
  const normalized = domain.toLowerCase();
  return settings.paused || settings.excludedDomains.some((item) => normalized === item || normalized.endsWith(`.${item}`));
}

export async function setCognitiveStatus(status: CognitiveStatus, store = storage()): Promise<void> {
  await store?.set({ [STATUS_KEY]: status });
}

export async function getCognitiveStatus(store = storage()): Promise<CognitiveStatus> {
  if (!store) return { state: 'idle', updatedAt: 0, message: 'Cognition inactive' };
  return ((await store.get(STATUS_KEY))[STATUS_KEY] as CognitiveStatus | undefined) ?? { state: 'idle', updatedAt: 0, message: 'Aucune digestion récente' };
}

export async function recordMurmurFeedback(id: string, feedback: MurmurFeedback, store = storage()): Promise<void> {
  if (!store) return;
  const existing = (await store.get(FEEDBACK_KEY))[FEEDBACK_KEY] as Record<string, MurmurFeedback> | undefined;
  await store.set({ [FEEDBACK_KEY]: { ...(existing ?? {}), [id]: feedback } });
}

export async function getMurmurFeedback(store = storage()): Promise<Record<string, MurmurFeedback>> {
  if (!store) return {};
  return ((await store.get(FEEDBACK_KEY))[FEEDBACK_KEY] as Record<string, MurmurFeedback> | undefined) ?? {};
}

/** Monte le seuil après plusieurs faux positifs, sans jamais le diminuer. */
export async function getCalibratedSurfaceThreshold(store = storage()): Promise<number> {
  const values = Object.values(await getMurmurFeedback(store));
  if (values.length < 3) return 0.5;
  const wrong = values.filter((value) => value === 'wrong').length;
  return wrong / values.length > 0.5 ? 0.68 : 0.5;
}
