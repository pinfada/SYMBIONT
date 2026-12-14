import { allowedPage, extractMeasures, isCommitmentControl, isSensitiveDocument } from './extract';

// This entry is injected by the worker only after per-origin consent. The marker
// lives in the extension's isolated world and survives reinjection in this page.
const state = globalThis as typeof globalThis & { __symbiontParoleTenueInstalled?: boolean };
if (!state.__symbiontParoleTenueInstalled && window.top === window && !chrome.extension?.inIncognitoContext) {
  state.__symbiontParoleTenueInstalled = true;
  let clicked: Element | undefined;
  const capture = (event: Event, control: Element | null): boolean => {
    if (!event.isTrusted || window.top !== window || chrome.extension?.inIncognitoContext ||
      !allowedPage(window.location.href) || isSensitiveDocument(document) ||
      !control || !isCommitmentControl(control)) return false;
    const measures = extractMeasures(document, control);
    if (!Object.keys(measures).some(key => key !== 'product')) return false;
    try {
      chrome.runtime.sendMessage({ type: 'PT_CAPTURE', measures }, () => { void chrome.runtime.lastError; });
      return true;
    } catch { return false; /* Reload/disable must never interfere with the action. */ }
  };
  document.addEventListener('click', (event: MouseEvent) => {
    if (!event.isTrusted || event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest('button,a[href],[role="button"]') || null;
    clicked = undefined;
    if (capture(event, control)) {
      clicked = control!;
      // A native submit follows its click in the same task. Keep no history of
      // interactions and permit subsequent keyboard submissions independently.
      setTimeout(() => { clicked = undefined; }, 0);
    }
  }, true);
  document.addEventListener('submit', (event: SubmitEvent) => {
    if (!event.isTrusted) return;
    const control = event.submitter;
    if (!(control instanceof HTMLButtonElement) || !(event.target instanceof HTMLFormElement) || control.form !== event.target) return;
    if (clicked === control) { clicked = undefined; return; }
    // Never inspect FormData, input values, or guess a button on implicit submit.
    capture(event, control);
  }, true);
}
