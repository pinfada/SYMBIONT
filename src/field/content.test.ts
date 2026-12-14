/** @jest-environment jsdom */

describe('consented field content entry', () => {
  let click: EventListener | undefined;
  let submit: EventListener | undefined;
  beforeEach(() => {
    jest.resetModules();
    delete (globalThis as Record<string, unknown>).__symbiontParoleTenueInstalled;
    document.body.innerHTML = '<main><section><p>49 €</p><button><span>Commander</span></button></section></main>';
    (chrome as any).extension = { inIncognitoContext: false };
    click = undefined; submit = undefined;
    jest.spyOn(document, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'click') click = listener as EventListener;
      if (type === 'submit') submit = listener as EventListener;
    });
  });
  const fire = (trusted = true) => click?.({ target: document.querySelector('span'), isTrusted: trusted, button: 0 } as unknown as Event);
  test('captures trusted nested button click once, flat message without URL', () => {
    require('./content');
    fire();
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'PT_CAPTURE', measures: { price: '49 EUR' } }, expect.any(Function));
  });
  test('captures the chosen recommendation without global product metadata', () => {
    document.body.innerHTML += '<article><p>9 €</p><button id="suggestion">Acheter</button></article>';
    require('./content');
    click?.({ target: document.querySelector('#suggestion'), isTrusted: true, button: 0 } as unknown as Event);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'PT_CAPTURE', measures: { price: '9 EUR' } }, expect.any(Function));
  });
  test('captures a trusted submitter, without reading any field data', () => {
    document.body.innerHTML = '<section><p>49 €</p><form><input><textarea></textarea><button>Valider et payer</button></form></section>';
    for (const field of document.querySelectorAll('input,textarea')) {
      Object.defineProperty(field, 'value', { get: () => { throw new Error('Field read'); } });
      Object.defineProperty(field, 'textContent', { get: () => { throw new Error('Field text read'); } });
    }
    require('./content');
    submit?.({ target: document.querySelector('form'), submitter: document.querySelector('button'), isTrusted: true } as unknown as Event);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'PT_CAPTURE', measures: { price: '49 EUR' } }, expect.any(Function));
  });
  test('does not duplicate the submit following a captured click', () => {
    document.body.innerHTML = '<section><p>49 €</p><form><button><span>Commander</span></button></form></section>';
    require('./content'); fire();
    submit?.({ target: document.querySelector('form'), submitter: document.querySelector('button'), isTrusted: true } as unknown as Event);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });
  test('ignores synthetic submits and submits without an identified commitment control', () => {
    document.body.innerHTML = '<form><p>49 €</p><button>Commander</button></form>';
    require('./content');
    submit?.({ target: document.querySelector('form'), submitter: document.querySelector('button'), isTrusted: false } as unknown as Event);
    submit?.({ target: document.querySelector('form'), submitter: null, isTrusted: true } as unknown as Event);
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
  test('does not scan the document for an ordinary click', () => {
    require('./content');
    const target = document.querySelector('span')!;
    target.textContent = 'Découvrir les produits';
    const query = jest.spyOn(document, 'querySelectorAll');
    click?.({ target, isTrusted: true, button: 0 } as unknown as Event);
    expect(query).not.toHaveBeenCalled();
  });
  test('sends the primary product identity from head JSON-LD with a quantity form', () => {
    document.head.innerHTML = '<script type="application/ld+json">{"@type":"Product","name":"Lampe Atelier","offers":{"@type":"Offer","price":"18.9","priceCurrency":"EUR"}}</script>';
    document.body.innerHTML = '<div><h1>Lampe Atelier</h1><p>18,90 € TTC</p><form><label>Quantité<input></label><button><span>Ajouter au panier</span></button></form></div><article><p>9 €</p><button>Acheter</button></article>';
    const input = document.querySelector('input')!;
    Object.defineProperty(input, 'value', { get: () => { throw new Error('Field read'); } });
    try {
      require('./content'); fire();
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'PT_CAPTURE', measures: { product: 'Lampe Atelier', price: '18.90 EUR' } }, expect.any(Function));
    } finally { document.head.innerHTML = ''; }
  });
  test('ignores synthetic clicks', () => {
    require('./content'); fire(false);
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
  test('is idempotent on reinjection', () => {
    require('./content'); jest.resetModules(); require('./content');
    expect((document.addEventListener as jest.Mock).mock.calls.filter(([name]) => name === 'click')).toHaveLength(1);
  });
  test('excludes incognito', () => {
    (chrome as any).extension.inIncognitoContext = true;
    require('./content'); fire();
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
  test('rechecks sensitive fields appearing after injection', () => {
    require('./content'); document.body.insertAdjacentHTML('beforeend', '<input type="password">'); fire();
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
  test('ignores ordinary buttons and empty extraction', () => {
    require('./content'); document.querySelector('span')!.textContent = 'Valider mon email'; fire();
    document.body.innerHTML = '<button><span>Commander</span></button>'; fire();
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
});

test('does not install a listener in a child frame', () => {
  const { readFileSync } = require('fs');
  const { transpileModule, ModuleKind } = require('typescript');
  const { runInNewContext } = require('vm');
  const addEventListener = jest.fn();
  const source = transpileModule(readFileSync(`${__dirname}/content.ts`, 'utf8'), { compilerOptions: { module: ModuleKind.CommonJS } }).outputText;
  runInNewContext(source, { exports: {}, require: () => require('./extract'), window: { top: {} }, document: { addEventListener }, chrome });
  expect(addEventListener).not.toHaveBeenCalled();
});
