import { NavigationLearningQueue } from '../NavigationLearningQueue';
import type { KVStorage } from '../KnowledgeStore';

function memoryStorage(): KVStorage {
  const data: Record<string, unknown> = {};
  return {
    get: async (key) => ({ [key]: data[key] }),
    set: async (items) => { Object.assign(data, items); },
  };
}

const item = (url: string, text = 'contenu '.repeat(20)) => ({
  url,
  domain: 'example.test',
  title: url,
  text,
  visitedAt: 1,
});

describe('NavigationLearningQueue', () => {
  it('déduplique une URL et conserve sa version la plus récente', async () => {
    const queue = new NavigationLearningQueue(memoryStorage());
    await queue.enqueue(item('/a'));
    await queue.enqueue({ ...item('/a'), title: 'récent', visitedAt: 2 });
    const result = await queue.load();
    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe('récent');
  });

  it('borne la file et ignore les pages sans contenu exploitable', async () => {
    const queue = new NavigationLearningQueue(memoryStorage());
    await queue.enqueue(item('/vide', 'court'));
    for (let i = 0; i < 15; i++) await queue.enqueue(item(`/p${i}`));
    expect(await queue.load()).toHaveLength(12);
  });

  it('retire uniquement la page assimilée', async () => {
    const queue = new NavigationLearningQueue(memoryStorage());
    await queue.enqueue(item('/a'));
    await queue.enqueue(item('/b'));
    await queue.remove('/a');
    expect((await queue.load()).map((entry) => entry.url)).toEqual(['/b']);
  });
});
