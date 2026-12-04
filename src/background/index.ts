// Open Side Panel automatically whenever the toolbar action icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Listen for messages from Floating Pill and Content Scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'OPEN_SIDEPANEL') {
    const windowId = sender.tab?.windowId;
    const tabId = sender.tab?.id;

    if (windowId) {
      chrome.sidePanel.open({ windowId })
        .then(() => sendResponse({ success: true }))
        .catch(() => {
          if (tabId) {
            chrome.sidePanel.open({ tabId })
              .then(() => sendResponse({ success: true }))
              .catch(() => sendResponse({ success: false }));
          }
        });
      return true;
    }
  }

  if (message.type === 'SWITCH_CONTEXT') {
    handleSwitchContext(message.data)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function handleSwitchContext(data: { destinationUrl: string; payload: any }): Promise<void> {
  await chrome.storage.session.set({ pending_injection: data.payload });
  await chrome.tabs.create({ url: data.destinationUrl, active: true });
}