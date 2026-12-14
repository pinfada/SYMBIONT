import { extractMeasures, isSensitiveDocument } from './extract';

describe('closed login panel outside the offer', () => {
  const markup = `<header><div inert aria-hidden="true" style="display:block;opacity:0;pointer-events:none">
    <h2>Connexion</h2><input type="password" disabled></div></header>
    <main><section><p>49 €</p><button>Commander</button></section></main>`;
  afterEach(() => document.body.replaceChildren());

  test('uses the rendered state without reading either field value', () => {
    document.body.innerHTML = markup;
    const field = document.querySelector('input')!;
    for (const key of ['value', 'defaultValue']) {
      Object.defineProperty(field, key, { get: () => { throw new Error('Unexpected field read'); } });
    }
    expect(extractMeasures(document, document.querySelector('button')!)).toEqual({ price: '49 EUR' });
  });

  test.each([
    markup.replace('display:block', 'display:contents'),
    markup.replace('opacity:0', 'opacity:1'),
    markup.replace('inert ', ''),
    markup.replace(' disabled', ''),
    markup.replace('<h2>', '<dialog open>Choix</dialog><h2>'),
  ])('excludes each page where the closed state cannot be proved: %#', html => {
    document.body.innerHTML = html;
    expect(isSensitiveDocument(document)).toBe(true);
  });

  test('inert HTML cannot establish the computed visibility of a transparent panel', () => {
    const template = document.createElement('template');
    template.innerHTML = markup;
    expect(isSensitiveDocument(template.content)).toBe(true);
  });
});
