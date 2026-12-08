'use strict';

// The built-in auto-open behavior consumes the toolbar click before our
// listener can prepare the page. Disable it so this listener can do both.
async function disableAutomaticPanelOpening() {
  try {
    if (chrome.sidePanel?.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
    }
  } catch (error) {
    console.warn('Could not configure side panel click behavior:', error);
  }
}

// Run on installation/update and browser startup. The action handler below
// still opens the panel synchronously in direct response to the toolbar click.
void disableAutomaticPanelOpening();
chrome.runtime.onInstalled.addListener(() => {
  void disableAutomaticPanelOpening();
});
chrome.runtime.onStartup.addListener(() => {
  void disableAutomaticPanelOpening();
});

chrome.action.onClicked.addListener((tab) => {
  if (!tab || typeof tab.id !== 'number' || typeof tab.windowId !== 'number') {
    return;
  }

  // Start injecting before opening the panel. This lets the page remember the
  // field that was focused when the user clicked the extension button.
  const preparePage = chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content.js']
  }).catch((error) => {
    console.warn('Could not prepare the active page:', error);
  });

  // Do not await anything before this call: Chromium requires the panel to be
  // opened directly in the toolbar-click user gesture.
  const openPanel = chrome.sidePanel.open({ windowId: tab.windowId });

  Promise.allSettled([preparePage, openPanel]).then((results) => {
    for (const result of results) {
      if (result.status === 'rejected') {
        console.error('Text Inserter toolbar action failed:', result.reason);
      }
    }
  });
});
