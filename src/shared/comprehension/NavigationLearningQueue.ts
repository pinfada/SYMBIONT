import { logger } from '@shared/utils/secureLogger';
import type { KVStorage } from './KnowledgeStore';

export interface NavigationLearningItem {
  url: string;
  domain: string;
  title: string;
  text: string;
  visitedAt: number;
}

const KEY = 'symbiont_navigation_learning_queue';
const MAX_ITEMS = 12;
const MAX_TEXT_LENGTH = 12_000;

function chromeStorage(): KVStorage | undefined {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return undefined;
  const local = chrome.storage.local;
  return {
    get: (key) => local.get(key) as Promise<Record<string, unknown>>,
    set: (items) => local.set(items) as Promise<void>,
  };
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
}

export class NavigationLearningQueue {
  private readonly storage: KVStorage | undefined;

  constructor(storage?: KVStorage) {
    this.storage = storage ?? chromeStorage();
  }

  async load(): Promise<NavigationLearningItem[]> {
    if (!this.storage) return [];
    try {
      const raw = await this.storage.get(KEY);
      const items = raw?.[KEY];
      return Array.isArray(items) ? items as NavigationLearningItem[] : [];
    } catch (error) {
      logger.warn('NavigationLearningQueue: chargement échoué', error as Error);
      return [];
    }
  }

  async enqueue(item: NavigationLearningItem): Promise<void> {
    if (!this.storage) return;
    const text = normalizeText(item.text);
    if (text.length < 80) return;
    const items = await this.load();
    const withoutSameUrl = items.filter((candidate) => candidate.url !== item.url);
    const next = [{ ...item, text }, ...withoutSameUrl].slice(0, MAX_ITEMS);
    await this.storage.set({ [KEY]: next });
  }

  async remove(url: string): Promise<void> {
    if (!this.storage) return;
    const items = await this.load();
    await this.storage.set({ [KEY]: items.filter((item) => item.url !== url) });
  }
}
