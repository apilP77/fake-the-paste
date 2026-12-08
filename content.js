(() => {
  'use strict';

  // Bump this marker for each extension build. Reload the webpage after updating
  // so an older isolated-world content script is not left running beside this one.
  const BUILD_MARKER = '1.5.0';
  if (window.__BRAVE_TEXT_INSERTER_READY__ === BUILD_MARKER) return;
  window.__BRAVE_TEXT_INSERTER_READY__ = BUILD_MARKER;

  let lastEditable = null;
  let activeJob = null;

  function findEditable(node) {
    if (!(node instanceof HTMLElement)) return null;
    const candidate = node.closest('textarea, input, [contenteditable="true"], [contenteditable=""]');
    if (!candidate) return null;
    if (candidate instanceof HTMLTextAreaElement) return candidate;
    if (candidate instanceof HTMLInputElement) {
      const allowed = new Set(['text', 'search', 'url', 'tel', 'email']);
      return allowed.has(candidate.type) ? candidate : null;
    }
    return candidate.isContentEditable ? candidate : null;
  }

  lastEditable = findEditable(document.activeElement);
  document.addEventListener('focusin', (event) => {
    const editable = findEditable(event.target);
    if (editable) lastEditable = editable;
  }, true);

  function sendInputEvent(target, type, character) {
    let event;
    try {
      event = new InputEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: type === 'beforeinput',
        inputType: 'insertText',
        data: character
      });
    } catch {
      event = new Event(type, { bubbles: true, composed: true, cancelable: type === 'beforeinput' });
    }
    target.dispatchEvent(event);
  }

  function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function emitProgress(job, inserted, total) {
    try {
      const percent = total === 0 ? 100 : Math.floor((inserted / total) * 100);
      void chrome.runtime.sendMessage({
        type: 'BRAVE_TEXT_INSERTER_PROGRESS',
        inserted,
        total,
        percent
      }).catch(() => {});
    } catch {
      // Progress UI is optional; insertion must continue if the panel is closed.
    }
  }

  function assertJobCanContinue(job, element) {
    if (job.cancelled) throw new Error(`Insertion stopped. Inserted ${job.inserted} of ${job.total} characters.`);
    if (!element.isConnected) throw new Error('The target field was removed during insertion.');
  }

  async function insertIntoTextControl(element, characters, job) {
    element.focus();
    for (const character of characters) {
      assertJobCanContinue(job, element);
      const start = element.selectionStart ?? element.value.length;
      const end = element.selectionEnd ?? start;
      sendInputEvent(element, 'beforeinput', character);
      if (typeof element.setRangeText === 'function') {
        element.setRangeText(character, start, end, 'end');
      } else {
        const value = element.value;
        element.value = value.slice(0, start) + character + value.slice(end);
        const caret = start + character.length;
        element.setSelectionRange(caret, caret);
      }
      sendInputEvent(element, 'input', character);
      job.inserted += character.length;
      if (job.inserted === job.total || job.inserted % 5 === 0) emitProgress(job, job.inserted, job.total);
      await wait(job.delayMs);
    }
    assertJobCanContinue(job, element);
    return job.inserted;
  }

  function makeContentEditableRange(element) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      const current = selection.getRangeAt(0);
      if (element.contains(current.startContainer)) return current.cloneRange();
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    return range;
  }

  async function insertIntoContentEditable(element, characters, job) {
    element.focus();
    const selection = window.getSelection();
    const range = makeContentEditableRange(element);

    for (const character of characters) {
      assertJobCanContinue(job, element);
      sendInputEvent(element, 'beforeinput', character);
      range.deleteContents();
      const node = character === '\n' ? document.createElement('br') : document.createTextNode(character);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      sendInputEvent(element, 'input', character);
      job.inserted += character.length;
      if (job.inserted === job.total || job.inserted % 5 === 0) emitProgress(job, job.inserted, job.total);
      await wait(job.delayMs);
    }
    assertJobCanContinue(job, element);
    return job.inserted;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'BRAVE_TEXT_INSERTER_STOP') {
      if (activeJob) activeJob.cancelled = true;
      sendResponse({ ok: true });
      return;
    }

    if (message?.type !== 'BRAVE_LOCAL_TEXT_INSERTER_INSERT') return;
    if (activeJob) {
      sendResponse({ ok: false, error: 'An insertion is already running in this tab.' });
      return;
    }

    (async () => {
      const text = typeof message.text === 'string' ? message.text : '';
      const target = (lastEditable && lastEditable.isConnected && findEditable(lastEditable))
        || findEditable(document.activeElement);
      if (!target) {
        throw new Error('Click inside a textarea, text field, or editable area, then click the extension toolbar icon to prepare this tab.');
      }
      if (!text) return { ok: true, inserted: 0 };

      const wpm = Math.max(20, Math.min(100, Number(message.wpm) || 50));
      // Standard typing-speed convention: one word is approximately five characters.
      // This is predictable pacing for testing/accessibility, not human-event simulation.
      const delayMs = 60000 / (wpm * 5);
      const characters = Array.from(text);
      const job = { cancelled: false, inserted: 0, total: text.length, delayMs };
      activeJob = job;
      emitProgress(job, 0, job.total);
      const inserted = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement
        ? await insertIntoTextControl(target, characters, job)
        : await insertIntoContentEditable(target, characters, job);
      return { ok: true, inserted, wpm };
    })().then(sendResponse).catch(error => {
      sendResponse({ ok: false, error: error.message || 'Insertion failed.' });
    }).finally(() => {
      activeJob = null;
    });

    return true;
  });
})();
