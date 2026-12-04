import { PLATFORMS } from '../core/platforms';
import { PlatformId } from '../types';
import { InjectionPayload } from '../content/injector';

console.log('⚡ OmniContext AI Background Service Worker Activated');

// Handle Side Panel opening
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'OPEN_SIDEPANEL') {
    if (sender.tab?.windowId) {
      chrome.sidePanel.open({ windowId: sender.tab.windowId });
    }
    sendResponse({ success: true });
    return true;
  }

  // Handle Multi-AI Broadcast Context Switch
  if (request.action === 'SWITCH_CONTEXT') {
    const { targetPlatforms, customUrl, payload } = request as {
      targetPlatforms: PlatformId[];
      customUrl?: string;
      payload: InjectionPayload;
    };

    // Store payload in session storage for the content script to pick up on load
    chrome.storage.session.set({ pending_injection: payload }, () => {
      targetPlatforms.forEach((pid) => {
        const platform = PLATFORMS[pid];
        const targetUrl = pid === 'custom' && customUrl ? customUrl : platform?.newChatUrl;

        if (targetUrl) {
          chrome.tabs.create({ url: targetUrl });
        }
      });
      sendResponse({ success: true });
    });

    return true;
  }
});