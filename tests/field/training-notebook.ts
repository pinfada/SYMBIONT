import { expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// Le vrai popup n'est pas un onglet Playwright. CDP actionne le bouton de la
// barre Chrome, puis le bouton de consentement du popup effectivement affiché.
export async function enableShop(context: BrowserContext, worker: Worker, tab: Page, inspectWelcome = false) {
  const id = new URL(worker.url()).host;
  const browser = await context.browser()!.newBrowserCDPSession();
  try {
    const manager = await context.newPage();
    try {
      await manager.goto('chrome://extensions/shortcuts');
      await manager.evaluate(async extensionId => {
        await (chrome as any).developerPrivate.updateExtensionCommand({
          extensionId, commandName: '_execute_action', keybinding: 'Alt+Shift+Y',
        });
      }, id);
    } finally { await manager.close(); }
    await tab.bringToFront();
    execFileSync('python3', ['tests/field/chrome-display.py', '--open-action']);
    const popupUrl = 'chrome-extension://' + id + '/popup.html';
    const findPopup = async () => (await browser.send('Target.getTargets')).targetInfos.find(t => t.url === popupUrl);
    await expect.poll(findPopup).toBeTruthy();
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId: (await findPopup())!.targetId });
    let count = 0;
    async function evaluate(expression: string, userGesture = false) {
      const command = ++count;
      const response = new Promise<any>(resolve => {
        function receive(event: { sessionId: string; message: string }) {
          const message = JSON.parse(event.message);
          if (event.sessionId === sessionId && message.id === command) {
            browser.off('Target.receivedMessageFromTarget', receive);
            resolve(message.result?.result?.value);
          }
        }
        browser.on('Target.receivedMessageFromTarget', receive);
      });
      await browser.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({
        id: command, method: 'Runtime.evaluate', params: { expression, userGesture, returnByValue: true },
      }) });
      return response;
    }
    await expect.poll(() => evaluate("document.querySelector('#enable-site:not(:disabled)')?.getClientRects().length")).toBeTruthy();
    if (inspectWelcome) expect.soft(await evaluate("document.querySelector('details.welcome')?.open")).toBe(true);
    await evaluate("document.querySelector('#enable-site').click()", true);
    // Selon la version de Chromium, le popup se ferme ou reste ouvert derrière
    // la boîte native. Le registre doit activer la boutique dans les deux cas.
    await new Promise(resolve => setTimeout(resolve, 750));
    execFileSync('python3', ['tests/field/chrome-display.py', '--confirm-permission']);
    await expect.poll(() => worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts()).length)).toBe(1);
  } finally { await browser.detach(); }
}

export async function openNotebook(context: BrowserContext, worker: Worker) {
  const waiting = context.waitForEvent('page');
  await worker.evaluate(async () => {
    await chrome.tabs.create({ active: false, url: chrome.runtime.getManifest().action!.default_popup! });
  });
  const popup = await waiting;
  await popup.waitForLoadState();
  return popup;
}

