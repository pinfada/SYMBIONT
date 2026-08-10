import { evolutionStageForExperience } from './OrganismStateManager';

describe('evolutionStageForExperience', () => {
  it.each([
    [0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [4500, 10],
  ])('maps %i XP to stage %i', (experience, expected) => {
    expect(evolutionStageForExperience(experience)).toBe(expected);
  });
});
