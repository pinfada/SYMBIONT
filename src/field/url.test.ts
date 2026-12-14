import { captureUrl } from './url';

test('strip only recognized tracking parameters; preserve the product and variant', () => {
  expect(captureUrl('https://shop.example/p?utm_source=x&variant=blue&gclid=y&FBCLID=z&utm_source=twice')).toBe('https://shop.example/p?variant=blue');
  expect(captureUrl('https://shop.example/p?utm_term=x&msclkid=z')).toBe('https://shop.example/p');
  expect(captureUrl('https://shop.example/p?utm_medium=x&token=secret')).toBeUndefined();
  expect(captureUrl('https://doctolib.fr/p?utm_source=x')).toBeUndefined();
  expect(captureUrl('https://shop.example/p?id=42#access_token=secret')).toBeUndefined();
});

test('distinguish French descriptive slugs from dedicated sign-in routes', () => {
  for (const path of ['v/connexion-masquee', 'produit/connexion-sans-fil']) {
    expect(captureUrl('https://shop.example/' + path)).toBe('https://shop.example/' + path);
  }
  for (const path of ['connexion', 'fr/connexion.php', 'espace-connexion', 'connexion-client', 'connexion-securisee', 'connexion/secret']) {
    expect(captureUrl('https://shop.example/' + path)).toBeUndefined();
  }
  expect(captureUrl('https://connexion.shop.example/produits')).toBeUndefined();
});
