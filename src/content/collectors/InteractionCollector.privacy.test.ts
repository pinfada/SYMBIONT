import { InteractionCollector } from './InteractionCollector';

describe('legacy collector does not collect typing', () => {
  test('never installs keyboard/input/change listeners, even explicitly enabled', () => {
    jest.useFakeTimers();
    const listen = jest.spyOn(document, 'addEventListener');
    const collector = new InteractionCollector();
    collector.start({ keypresses: true, forms: true });
    const received = jest.fn();
    collector.addEventListener('interaction', received);
    const input = document.createElement('input');
    input.type = 'password'; document.body.append(input);
    for (const key of ['s', 'e', 'c', 'r', 'e', 't', 'Enter', 'Tab']) {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }
    input.value = 'secret';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(received).not.toHaveBeenCalled();
    expect(listen.mock.calls.map(([type]) => type)).not.toEqual(expect.arrayContaining(['keydown']));
    expect(listen.mock.calls.map(([type]) => type).filter(type => ['keydown', 'keyup', 'input', 'change', 'beforeinput'].includes(type))).toEqual([]);
    collector.stop(); input.remove(); jest.clearAllTimers(); jest.useRealTimers();
  });
});
