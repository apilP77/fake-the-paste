'use strict';

const textArea = document.getElementById('text');
const counts = document.getElementById('counts');
const lineNumbers = document.getElementById('lineNumbers');
const caretInfo = document.getElementById('caretInfo');
const status = document.getElementById('status');
const savedState = document.getElementById('savedState');
const insertButton = document.getElementById('insert');
const copyButton = document.getElementById('copy');
const clearButton = document.getElementById('clear');
const autoIndent = document.getElementById('autoIndent');
const indentSize = document.getElementById('indentSize');
const themeToggle = document.getElementById('themeToggle');
const themeIcon = document.getElementById('themeIcon');
const typingSpeed = document.getElementById('typingSpeed');
const typingSpeedValue = document.getElementById('typingSpeedValue');
const typingSpeedHint = document.getElementById('typingSpeedHint');
const insertProgress = document.getElementById('insertProgress');
const progressTitle = document.getElementById('progressTitle');
const progressDetail = document.getElementById('progressDetail');
const progressFill = document.getElementById('progressFill');
const stopInsertButton = document.getElementById('stopInsert');

let activeInsertTabId = null;

let saveTimer = null;
let isInserting = false;

function getIndent() {
  return indentSize.value === 'tab' ? '\t' : ' '.repeat(Number(indentSize.value) || 4);
}

function setStatus(message, type = '') {
  status.textContent = message;
  status.className = type;
}

function setSavedState(saved) {
  const label = savedState.querySelector('span');
  label.textContent = saved ? 'Saved' : 'Saving…';
  savedState.style.color = saved ? 'var(--good)' : 'var(--muted)';
}

function updateTypingSpeedLabel() {
  const wpm = Number(typingSpeed.value) || 50;
  const ms = Math.round(60000 / (wpm * 5));
  typingSpeedValue.textContent = `${wpm} WPM`;
  typingSpeedHint.textContent = `Steady pace · about ${ms} ms per character`;
}

function updateEditorInfo() {
  const value = textArea.value;
  const lines = value.split('\n').length;
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  counts.textContent = `${lines} ${lines === 1 ? 'line' : 'lines'} · ${words} ${words === 1 ? 'word' : 'words'} · ${value.length.toLocaleString()} characters`;
  lineNumbers.textContent = Array.from({ length: lines }, (_, index) => index + 1).join('\n');
  updateCaretInfo();
}

function updateCaretInfo() {
  const cursor = textArea.selectionStart || 0;
  const before = textArea.value.slice(0, cursor);
  const line = before.split('\n').length;
  const lastBreak = before.lastIndexOf('\n');
  const column = cursor - lastBreak;
  caretInfo.textContent = `Ln ${line}, Col ${column}`;
}

function saveSettings() {
  chrome.storage.local.set({
    autoIndent: autoIndent.checked,
    indentSize: indentSize.value,
    theme: document.documentElement.dataset.theme || 'dark',
    typingWpm: Number(typingSpeed.value) || 50
  });
}

function saveDraft() {
  setSavedState(false);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    chrome.storage.local.set({ savedText: textArea.value }).then(() => setSavedState(true));
  }, 160);
}

function applyTheme(theme) {
  const selected = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = selected;
  themeIcon.innerHTML = selected === 'dark'
    ? '<path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.6 8.6 0 1 0 20.2 15.2Z"/>'
    : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>';
  themeToggle.title = selected === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
}

chrome.storage.local.get({ savedText: '', autoIndent: true, indentSize: '4', theme: 'dark', typingWpm: 50 }, (settings) => {
  textArea.value = settings.savedText || '';
  autoIndent.checked = settings.autoIndent !== false;
  indentSize.value = ['2', '4', 'tab'].includes(String(settings.indentSize)) ? String(settings.indentSize) : '4';
  applyTheme(settings.theme);
  typingSpeed.value = String(Math.max(20, Math.min(100, Number(settings.typingWpm) || 50)));
  updateTypingSpeedLabel();
  updateEditorInfo();
  setSavedState(true);
});

textArea.addEventListener('input', () => {
  updateEditorInfo();
  saveDraft();
  setStatus('');
});

textArea.addEventListener('scroll', () => {
  document.querySelector('.gutter').scrollTop = textArea.scrollTop;
});

textArea.addEventListener('click', updateCaretInfo);
textArea.addEventListener('keyup', updateCaretInfo);
textArea.addEventListener('select', updateCaretInfo);

// Indent/outdent the selected block, or insert one indent unit at the caret.
function handleTab(event) {
  if (event.key !== 'Tab') return;
  event.preventDefault();

  const value = textArea.value;
  const start = textArea.selectionStart;
  const end = textArea.selectionEnd;
  const indent = getIndent();

  if (start === end && !event.shiftKey) {
    textArea.setRangeText(indent, start, end, 'end');
    textArea.dispatchEvent(new Event('input', { bubbles: true }));
    updateCaretInfo();
    return;
  }

  const blockStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  let blockEnd = value.indexOf('\n', end);
  if (blockEnd < 0) blockEnd = value.length;
  if (end > start && value[end - 1] === '\n') blockEnd = end - 1;

  const block = value.slice(blockStart, blockEnd);
  const lines = block.split('\n');
  const adjusted = lines.map(line => {
    if (!event.shiftKey) return indent + line;
    if (indent === '\t') return line.startsWith('\t') ? line.slice(1) : line;
    if (line.startsWith(indent)) return line.slice(indent.length);
    if (line.startsWith('\t')) return line.slice(1);
    const spaces = line.match(/^ {1,4}/);
    return spaces ? line.slice(spaces[0].length) : line;
  }).join('\n');

  textArea.setRangeText(adjusted, blockStart, blockEnd, 'select');
  textArea.dispatchEvent(new Event('input', { bubbles: true }));
  updateCaretInfo();
}

function handleEnter(event) {
  if (event.key !== 'Enter' || !autoIndent.checked || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;

  const value = textArea.value;
  const caret = textArea.selectionStart;
  const lineStart = value.lastIndexOf('\n', caret - 1) + 1;
  const lineEndIndex = value.indexOf('\n', caret);
  const lineEnd = lineEndIndex < 0 ? value.length : lineEndIndex;
  const lineBeforeCaret = value.slice(lineStart, caret);
  const lineAfterCaret = value.slice(caret, lineEnd);
  const indent = (lineBeforeCaret.match(/^\s*/) || [''])[0];
  const trimmed = lineBeforeCaret.trim();
  const openTag = trimmed.match(/^<([a-z][\w:-]*)(?:\s[^<>]*?)?>$/i);
  const isVoidTag = openTag && /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(openTag[1]);
  const selfClosing = /\/>$/.test(trimmed);
  const indentUnit = getIndent();
  const closeTagAhead = openTag && new RegExp(`^\\s*<\\/${openTag[1]}\\s*>`, 'i').test(lineAfterCaret);

  event.preventDefault();
  if (openTag && !isVoidTag && !selfClosing && closeTagAhead) {
    const innerIndent = indent + indentUnit;
    textArea.setRangeText(`\n${innerIndent}\n${indent}`, caret, textArea.selectionEnd, 'end');
    const newCaret = caret + 1 + innerIndent.length;
    textArea.setSelectionRange(newCaret, newCaret);
  } else {
    let nextIndent = indent;
    if (openTag && !isVoidTag && !selfClosing) nextIndent += indentUnit;
    if (/^\s*<\//.test(lineAfterCaret) && nextIndent.length >= indentUnit.length) {
      nextIndent = nextIndent.slice(0, -indentUnit.length);
    }
    textArea.setRangeText(`\n${nextIndent}`, caret, textArea.selectionEnd, 'end');
  }
  textArea.dispatchEvent(new Event('input', { bubbles: true }));
  updateCaretInfo();
}

textArea.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    insertDraft();
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    saveDraft();
    setStatus('Draft saved locally.', 'good');
  } else if (event.key === 'Tab') {
    handleTab(event);
  } else if (event.key === 'Enter') {
    handleEnter(event);
  }
});

autoIndent.addEventListener('change', saveSettings);
indentSize.addEventListener('change', saveSettings);
typingSpeed.addEventListener('input', () => { updateTypingSpeedLabel(); saveSettings(); });
themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  saveSettings();
});

async function insertDraft() {
  const draft = textArea.value;
  if (!draft) {
    setStatus('Write or paste something into the editor first.', 'error');
    textArea.focus();
    return;
  }
  if (isInserting) return;

  isInserting = true;
  insertButton.disabled = true;
  stopInsertButton.disabled = false;
  insertProgress.hidden = false;
  progressTitle.textContent = 'Preparing paced insertion…';
  progressDetail.textContent = '0%';
  progressFill.style.width = '0%';
  setStatus('Connecting to the active page…');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found.');
    activeInsertTabId = tab.id;

    const url = tab.url || '';
    if (/^(chrome|brave|edge|about|view-source|devtools):/i.test(url) || url.startsWith('chrome-extension://')) {
      throw new Error('Open your website in a normal browser tab first.');
    }

    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    const wpm = Number(typingSpeed.value) || 50;
    progressTitle.textContent = `Inserting at ${wpm} WPM…`;
    const result = await chrome.tabs.sendMessage(tab.id, {
      type: 'BRAVE_LOCAL_TEXT_INSERTER_INSERT',
      text: draft,
      wpm
    });

    if (!result?.ok) throw new Error(result?.error || 'No editable field is focused.');
    progressDetail.textContent = '100%';
    progressFill.style.width = '100%';
    setStatus(`Inserted ${result.inserted.toLocaleString()} characters at approximately ${result.wpm} WPM.`, 'good');
  } catch (error) {
    const message = error?.message || 'Could not connect to the active tab.';
    if (message.includes('Insertion stopped')) {
      setStatus(message, 'error');
    } else if (message.includes('Receiving end does not exist')) {
      setStatus('Could not connect. Refresh the webpage, focus its editor, and try again.', 'error');
    } else if (message.includes('Cannot access') || message.includes('cannot be scripted')) {
      setStatus('Brave does not allow extensions to edit this browser page. Open your website instead.', 'error');
    } else {
      setStatus(message, 'error');
    }
  } finally {
    isInserting = false;
    activeInsertTabId = null;
    insertButton.disabled = false;
    stopInsertButton.disabled = false;
    insertProgress.hidden = true;
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'BRAVE_TEXT_INSERTER_PROGRESS') return;
  if (activeInsertTabId !== null && sender.tab?.id === activeInsertTabId) {
    const percent = Math.max(0, Math.min(100, Number(message.percent) || 0));
    progressTitle.textContent = 'Inserting text…';
    progressDetail.textContent = `${percent}% · ${Number(message.inserted || 0).toLocaleString()} / ${Number(message.total || 0).toLocaleString()} characters`;
    progressFill.style.width = `${percent}%`;
  }
});

stopInsertButton.addEventListener('click', async () => {
  if (!isInserting || activeInsertTabId === null) return;
  stopInsertButton.disabled = true;
  setStatus('Stopping insertion…');
  try {
    await chrome.tabs.sendMessage(activeInsertTabId, { type: 'BRAVE_TEXT_INSERTER_STOP' });
  } catch {
    setStatus('Could not send stop command to the webpage.', 'error');
  }
});

insertButton.addEventListener('click', insertDraft);

copyButton.addEventListener('click', async () => {
  if (!textArea.value) {
    setStatus('There is no draft to copy.', 'error');
    return;
  }
  try {
    await navigator.clipboard.writeText(textArea.value);
    setStatus('Draft copied to clipboard.', 'good');
  } catch {
    setStatus('Clipboard access was blocked by the browser.', 'error');
  }
});

clearButton.addEventListener('click', async () => {
  textArea.value = '';
  updateEditorInfo();
  await chrome.storage.local.set({ savedText: '' });
  setSavedState(true);
  setStatus('Draft cleared.', 'good');
  textArea.focus();
});
