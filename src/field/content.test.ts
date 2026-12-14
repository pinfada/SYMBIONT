/** @jest-environment jsdom */

describe('consented field content entry', () => {
  let click: EventListener | undefined;
  beforeEach(() => {
    jest.resetModules();
    delete (globalThis as Record<string, unknown>).__symbiontParoleTenueInstalled;
    document.body.innerHTML = '<main><section><p>49 €</p><button><span>Commander</span></button></section></main>';
    (chrome as any).extension = { inIncognitoContext: false };
    click = undefined;
    jest.spyOn(document, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'click') click = listener as EventListener;
    });
  });
  const fire = (trusted = true) => click?.({ target: document.querySelector('span'), isTrusted: trusted, button: 0 } as unknown as Event);
  test('captures trusted nested button click once, flat message without URL', () => {
    require('./content');
    fire();
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'PT_CAPTURE', measures: { price: '49 EUR' } }, expect.any(Function));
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
