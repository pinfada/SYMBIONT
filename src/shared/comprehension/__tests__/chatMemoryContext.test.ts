import {
  buildChatMemoryContext,
  isMemoryOverviewRequest,
} from '../chatMemoryContext';
import type { Claim } from '../types';

const claim = (text: string, salience = 1, lastSeen = 1): Claim => ({
  id: text,
  text,
  embedding: [1],
  salience,
  firstSeen: 1,
  lastSeen,
  sources: [],
});

describe('chatMemoryContext', () => {
  it.each([
    'Quelles sont les croyances ?',
    'Quels sont les croyances ?',
    'Liste mes croyances',
    'Résume la mémoire',
    'Que sait mon organisme ?',
  ])('reconnaît une demande globale : %s', (prompt) => {
    expect(isMemoryOverviewRequest(prompt)).toBe(true);
  });

  it('fournit toutes les croyances pour une demande globale', () => {
    const all = [claim('Les oiseaux migrent'), claim('Le réseau est distribué')];
    const result = buildChatMemoryContext('Quelles sont les croyances ?', all, [all[0]]);

    expect(result.overview).toBe(true);
    expect(result.text).toContain('1. Les oiseaux migrent');
    expect(result.text).toContain('2. Le réseau est distribué');
    expect(result.text).toContain('résume exclusivement');
  });

  it('ne fournit que les résultats pertinents pour une question précise', () => {
    const all = [claim('Alpha'), claim('Bêta')];
    const result = buildChatMemoryContext('Que disait la page sur Alpha ?', all, [all[0]]);

    expect(result.overview).toBe(false);
    expect(result.text).toContain('Alpha');
    expect(result.text).not.toContain('Bêta');
  });

});
