import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { playTraining, sha } from './training-browser';
import { trainingFixtures } from './training-fixtures';

test.setTimeout(60_000);
const suite = process.env.TRAINING_SUITE || 'synthetic';
const baseline = process.env.TRAINING_EXPECT === '1.0.4';
const copies = [
  { slot: 4, name: 'copy-weiss', selector: 'button.btn-primary[data-button-action="add-to-cart"]', price: '5.90 EUR', product: 'Tablette de chocolat Noir - Ebène 72% - 90g' },
  { slot: 6, name: 'copy-ferme', selector: 'button[id^="ProductSubmitButton-"]', price: '3.80 EUR', product: 'RADIS DE 18 JOURS AB' },
  { slot: 9, name: 'copy-bioviva', selector: '.product-top button.button.red[data-button-action="add-to-cart"]', price: '9.99 EUR', product: 'Défis Nature - France' },
  { slot: 11, name: 'copy-beauthe', selector: 'button[id^="product-buy-btn-"][id$="MainSection"]', price: '14.90 EUR', product: 'Thé n°4 : Thé vert Sencha en vrac BIO', shipping: '75' },
];
function assertOffer(result: any, sample: { price: string; product: string; shipping?: string; changed?: string }) {
  expect(result.capture.records).toHaveLength(1);
  const original = result.capture.records[0].original.measures;
  expect(original.price).toBe(sample.price);
  expect(original.product.toLocaleLowerCase()).toBe(sample.product.toLocaleLowerCase());
  if (sample.shipping) expect(original.shippingOffer).toContain(sample.shipping);
  const check = result.readBack.records[0].check;
  expect(check).toMatchObject({ status: sample.changed ? 'changed' : 'same', unkept: !!sample.changed,
    measures: { price: sample.changed || sample.price } });
  expect(check.measures.product.toLocaleLowerCase()).toBe(sample.product.toLocaleLowerCase());
  if (sample.shipping) expect(check.measures.shippingOffer).toBe(original.shippingOffer);
}

test.describe('training synthetic', () => {
  test.skip(suite !== 'synthetic', 'Run with training-run.py --suite synthetic');
  for (const sample of trainingFixtures) test(sample.name, async () => {
    const result = await playTraining(sample);
    if ('anonymous' in sample) {
      expect(result.capture.records).toHaveLength(1);
      const measures = result.capture.records[0].original.measures;
      expect(measures).not.toHaveProperty('product');
      expect(measures).not.toHaveProperty('fees');
      expect(measures.shippingOffer).toContain(sample.shipping!);
      expect(result.readBack.records[0].check).toMatchObject({ status: 'unknown', unkept: false });
    } else assertOffer(result, sample);
  });
});

test.describe('training merchant copies — local only', () => {
  test.skip(!['copies', 'diagnostic'].includes(suite), 'Private copies explicitly selected by training-run.py');
  for (const sample of copies) test(sample.name, async () => {
    test.skip(suite === 'diagnostic' && sample.slot !== 6, 'Ferme label isolation only');
    const copyDir = path.join(process.env.TRAINING_COPIES!, String(sample.slot));
    const night = JSON.parse(await readFile(path.join(copyDir, 'result.json'), 'utf8'));
    let html = await readFile(path.join(copyDir, 'rendered-before-click.html'), 'utf8');
    const received = await readFile(path.join(copyDir, 'received.html'));
    expect(sha(received)).toBe(night.responseSha256);
    const removed = suite === 'diagnostic' ? [...html.matchAll(/>Prix habituel</g)].length : 0;
    if (suite === 'diagnostic') {
      expect(removed).toBeGreaterThan(0);
      html = html.replace(/>Prix habituel</g, '><');
    }
    const result = await playTraining({ ...sample, name: suite === 'diagnostic' ? 'diagnostic-ferme-label' : sample.name,
      url: night.capturePageUrl, html, replayHtml: received.toString('utf8'), copyDir,
      resources: JSON.parse(await readFile(path.join(copyDir, 'resources.json'), 'utf8')),
      provenance: { source: copyDir, document: 'rendered-before-click.html', receivedSha256: sha(received),
        removedRegularPriceLabels: removed,
        replay: 'received.html from the same night copy, fulfilled at worker GET request stage; no merchant network' } });
    if (suite === 'diagnostic') {
      expect(result.capture.records).toHaveLength(1);
      expect(result.capture.records[0].original.measures.price).toBe('3.80 EUR');
    } else if (baseline) {
      expect(result.capture.records).toHaveLength(sample.slot === 4 ? 1 : 0);
      if (sample.slot === 4) {
        expect(result.capture.records[0].original.measures).toEqual({ price: '5.90 EUR' });
        expect(result.readBack.records[0].check).toMatchObject({ status: 'unknown', unkept: false });
      }
    } else if (sample.slot === 4) assertOffer(result, sample);
    else {
      expect(result.capture.records).toHaveLength(1);
      const measures = result.capture.records[0].original.measures;
      if (sample.slot === 11) {
        expect(measures.shippingOffer).toMatch(/75\s*€/);
        expect(measures).not.toHaveProperty('fees');
        expect(measures).not.toHaveProperty('product');
        expect(result.readBack.records[0].check.status).toBe('unknown');
      } else expect(measures.price).toBe(sample.price);
    }
  });
});
