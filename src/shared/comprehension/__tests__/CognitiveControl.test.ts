import { getCognitivePrivacy, getCognitiveStatus, isDomainExcluded, recordMurmurFeedback, getMurmurFeedback, getCalibratedSurfaceThreshold, setCognitivePrivacy, setCognitiveStatus } from '../CognitiveControl';
import type { KVStorage } from '../KnowledgeStore';

function memory(): KVStorage {
  const values: Record<string, unknown> = {};
  return { get: async (key) => key in values ? { [key]: values[key] } : {}, set: async (items) => { Object.assign(values, items); } };
}

describe('CognitiveControl', () => {
  it('suspend et exclut aussi les sous-domaines', async () => {
    const storage = memory();
    await setCognitivePrivacy({ paused: false, excludedDomains: ['private.example'] }, storage);
    const settings = await getCognitivePrivacy(storage);
    expect(isDomainExcluded('mail.private.example', settings)).toBe(true);
    expect(isDomainExcluded('public.example', settings)).toBe(false);
    expect(isDomainExcluded('public.example', { ...settings, paused: true })).toBe(true);
  });

  it('persiste statut et feedback utilisateur', async () => {
    const storage = memory();
    await setCognitiveStatus({ state: 'complete', updatedAt: 5, message: 'ok' }, storage);
    expect((await getCognitiveStatus(storage)).state).toBe('complete');
    await recordMurmurFeedback('m1', 'wrong', storage);
    expect(await getMurmurFeedback(storage)).toEqual({ m1: 'wrong' });
    await recordMurmurFeedback('m2', 'wrong', storage);
    await recordMurmurFeedback('m3', 'useful', storage);
    expect(await getCalibratedSurfaceThreshold(storage)).toBe(0.68);
  });
});
