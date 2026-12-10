// Clicking the toolbar icon opens the side panel on the right of the window.
if (chrome.sidePanel) chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Relays between frames of the same tab:
//  - HT_TOAST: progress from whichever frame is typing -> overlay in the top frame
//  - HT_STOPALL: Stop/Esc pressed in one frame -> every frame stops
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !sender.tab) return;
  if (msg.type === "HT_TOAST") {
    chrome.tabs.sendMessage(sender.tab.id,
      { type: "HT_RENDER", text: msg.text, progress: msg.progress, typing: msg.typing },
      { frameId: 0 }).catch(() => {});
  } else if (msg.type === "HT_STOPALL") {
    chrome.tabs.sendMessage(sender.tab.id, { type: "HT_STOP" }).catch(() => {});
  }
});
