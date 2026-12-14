import { allowedPage, extractMeasures, isCommitmentControl, isSensitiveDocument } from './extract';

// This entry is injected by the worker only after per-origin consent. The marker
// lives in the extension's isolated world and survives reinjection in this page.
const state = globalThis as typeof globalThis & { __symbiontParoleTenueInstalled?: boolean };
if (!state.__symbiontParoleTenueInstalled && window.top === window && !chrome.extension?.inIncognitoContext) {
  state.__symbiontParoleTenueInstalled = true;
  document.addEventListener('click', (event: MouseEvent) => {
    if (!event.isTrusted || event.button !== 0 || window.top !== window || chrome.extension?.inIncognitoContext ||
      !allowedPage(window.location.href) || isSensitiveDocument(document)) return;
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest('button,a[href],[role="button"]');
    if (!control || !isCommitmentControl(control)) return;
    const measures = extractMeasures(document);
    if (!Object.keys(measures).some(key => key !== 'product')) return;
    try {
      chrome.runtime.sendMessage({ type: 'PT_CAPTURE', measures }, () => { void chrome.runtime.lastError; });
    } catch { /* Extension reload/disable must never interfere with a purchase. */ }
  }, true);
}
