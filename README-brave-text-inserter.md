# Brave Text Inserter

A lightweight **Manifest V3 extension for Brave** that keeps a writing editor in the browser side panel and inserts prepared text into a focused webpage field at a configurable pace.

The editor is designed for drafting code or text without repeatedly switching between tabs. It includes local draft saving, indentation helpers, insertion progress, and a stop control.

> **Note:** Insertion is performed by extension JavaScript and synthetic DOM input events. It is not physical keyboard input and does not disguise automation or bypass a website's detection. A website can identify the generated events.

<p align="center">
  <img src="docs/assets/side-panel-preview.svg" alt="Illustrative preview of Brave Text Inserter open beside a webpage" width="900">
  <br>
  <sub>Illustrative UI preview, not a live browser screenshot. The real layout may vary with Brave's panel width and theme.</sub>
</p>

## Features

| Feature | What it does |
|---|---|
| Brave side panel | Keeps the editor beside the active webpage instead of in a small popup. |
| Local autosave | Saves the draft and editor preferences with `chrome.storage.local`. |
| Dark and light themes | Switch the editor appearance. The selected theme is remembered. |
| Editor information | Shows line, word, and character counts, plus the current line and column. |
| Indentation helpers | `Tab` indents; `Shift+Tab` outdents selected lines. |
| HTML-aware Enter | Continues indentation and handles common opening/closing HTML tag patterns. |
| Indent preferences | Choose 2 spaces, 4 spaces, or a tab character. |
| Paced insertion | Choose a target pace from 20 to 100 WPM; the default is 50 WPM. |
| Progress and Stop | See insertion progress and stop an insertion that is in progress. |
| Copy and Clear | Copy the draft to the clipboard or clear it from the editor. |
| Keyboard shortcuts | Use `Ctrl+Enter` to insert and `Ctrl+S` to save. |

## How it works

```mermaid
flowchart TD
    A[Open a webpage in Brave] --> B[Click the webpage's editable field]
    B --> C[Open the Text Inserter side panel]
    C --> D[Write or paste a draft]
    D --> E[Choose indentation and insertion pace]
    E --> F[Select Insert into page]
    F --> G[Extension connects to the active tab]
    G --> H[Content script finds the last focused editable field]
    H --> I[Text is inserted progressively]
    I --> J[Progress is shown; Stop can cancel]
```

### In a few steps

1. Open the page where you want to enter text.
2. Click inside a supported text field or editable area on that page.
3. Open **Brave Text Inserter** from the browser toolbar.
4. Write or paste your draft in the side panel. The draft is saved locally as you edit.
5. Adjust the indentation options or insertion pace if needed.
6. Click **Insert into page** or press `Ctrl+Enter`.

The extension uses the active tab and a content script to locate the focused editable element, then inserts the draft one character at a time with a fixed delay derived from the selected WPM setting. The side panel displays progress and provides a Stop button.

## Insertion pace

The default is **50 WPM**. The extension uses the common estimate of five characters per word:

\[
\text{delay per character} = \frac{60{,}000}{\text{WPM} \times 5}\text{ ms}
\]

| Selected pace | Approximate delay per character |
|---:|---:|
| 20 WPM | 600 ms |
| 50 WPM | 240 ms |
| 100 WPM | 120 ms |

These are target delays, not a guarantee of an exact real-world WPM. Browser scheduling, page performance, and the target editor can affect the actual duration. This feature controls insertion pace; it does **not** create trusted physical keystrokes or make scripted input indistinguishable from human input.

## Editor shortcuts

| Shortcut | Action |
|---|---|
| `Tab` | Insert the configured indentation, or indent selected lines. |
| `Shift+Tab` | Outdent selected lines. |
| `Enter` | Continue the current indentation. Common HTML opening-tag patterns add one indentation level. |
| `Ctrl+Enter` | Insert the current draft into the active page field. |
| `Ctrl+S` | Save the draft locally. |

## Installation

### Load the extension in Brave

1. Clone or download this repository to your computer.
2. Open `brave://extensions` in Brave.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose the project folder that contains `manifest.json`.
6. Pin the extension to the toolbar if you want quick access.
7. Click the extension icon to open the side panel.

For local development, keep the project in a permanent folder and load it once using **Load unpacked**. After changing extension files, click **Reload** on the extension's card at `brave://extensions`. Refresh the webpage before retesting changes to the content script.

## Supported fields

The current content script supports:

- HTML `<textarea>` elements.
- Text-like `<input>` fields: `text`, `search`, `url`, `tel`, and `email`.
- Elements using `contenteditable`.

The extension cannot edit Brave's internal pages, such as `brave://extensions`, or other restricted browser pages.

## Pros and limitations

### Pros

- The editor stays beside the webpage, so you do not need to switch tabs to prepare a draft.
- Draft text and preferences are saved locally in the browser.
- Built-in indentation helpers make basic HTML and structured text easier to prepare.
- The insertion pace is configurable, with a progress indicator and a Stop control.
- No account, backend service, or remote API is required by the extension code.
- It requests access to the active tab when invoked instead of declaring broad access to every website.

### Cons / current limitations

- **Insertion is detectable as scripted input.** The extension dispatches synthetic `beforeinput` and `input` events; these events are not trusted physical keyboard events (`isTrusted` is false). It does not bypass website monitoring.
- **Rich-text compatibility is limited.** Some editors (including complex document editors and websites with custom editor frameworks) may ignore, transform, or reject direct DOM insertion.
- **The WPM value is approximate.** It is a fixed character-delay calculation, not a measurement or simulation of a person's actual typing rhythm.
- **Indentation is intentionally lightweight.** It handles common HTML patterns, but it is not a full code editor and does not provide syntax highlighting, autocomplete, bracket matching, or language-aware parsing.
- **The target must be focused first.** Click the intended field on the webpage before using Insert into page.
- **Browser-restricted pages are unavailable.** Browser settings pages and extension management pages cannot be edited.

## Permissions and privacy

The extension declares these permissions in `manifest.json`:

| Permission | Why it is used |
|---|---|
| `storage` | Save the draft and editor preferences locally using `chrome.storage.local`. |
| `activeTab` | Access the tab where the extension is invoked. |
| `scripting` | Inject the content script into the active tab when insertion is requested. |
| `sidePanel` | Display the editor in Brave's side panel. |
| `clipboardWrite` | Support the explicit Copy button. |

The current source contains no remote API integration or analytics service. Drafts and preferences are stored in the browser's extension storage. The Copy button writes to the clipboard only when you choose to copy. When you choose Insert, the draft is sent to the content script running in the active tab so it can be inserted into the selected field.

## Project structure

```text
brave-text-inserter/
├── manifest.json       # Extension metadata, permissions, and side-panel entry
├── background.js       # Side-panel toolbar behavior
├── sidepanel.html      # Side-panel interface and styles
├── sidepanel.js        # Editor, settings, autosave, and insertion controls
├── content.js          # Finds the target field and inserts the draft
├── icons/              # Extension icons
└── README.md
```

## Development workflow

This is a plain HTML, CSS, and JavaScript extension; no build step or package manager is currently required.

1. Open the project folder in your editor.
2. Modify the relevant file.
3. Save the change.
4. Open `brave://extensions` and click **Reload** on the extension.
5. Refresh the target webpage if you changed `content.js`.
6. Test the feature on a page you control.

## Current status

- Extension format: Chrome/Brave Manifest V3
- Extension version: `1.5.0`
- Primary browser: Brave (Chromium-based)
- License: **Not specified yet.** Add a `LICENSE` file before granting reuse or redistribution rights.

## Feedback and contributions

Bug reports and feature suggestions are welcome. When reporting an issue, include your Brave version, the type of field you tested (`textarea`, text input, or `contenteditable`), and the steps needed to reproduce it. Do not include private text or sensitive page contents in issue reports.
