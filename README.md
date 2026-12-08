# Brave Text Inserter — Side Panel Edition

A Manifest V3 extension that opens a draft editor in Brave's side panel, keeping your writing space beside the active webpage.

## Install or update

1. Extract the ZIP file.
2. Open `brave://extensions` in Brave.
3. Enable **Developer mode**.
4. For an update, replace the previous extension files with this version's files, then click **Reload**. For a new installation, click **Load unpacked** and select the extracted `brave-local-text-inserter` folder.
5. Click the extension toolbar icon to open the side panel.

## Features

- Persistent side-panel editor with dark and light themes.
- Automatically saves the draft locally in the browser.
- Character, word, line, and cursor-position counters.
- Copy and clear controls.
- Tab indents the current selection; Shift+Tab outdents it.
- Enter continues indentation and adds a level after basic opening HTML tags. When the caret is between a matching opening and closing tag, Enter creates an indented inner line.
- Choose 2 spaces, 4 spaces, or a tab character for indentation.
- Ctrl+Enter inserts the draft into the focused page field.
- Ctrl+S saves the draft.

## Use

1. Open your website in a normal Brave tab.
2. Click inside its textarea, text input, or editable area.
3. Click the extension toolbar icon to open the side panel.
4. Prepare your draft in the side panel and click **Insert into page** (or press Ctrl+Enter).

## Permissions and limitations

- Uses `activeTab` and `scripting` to work with the tab where you invoke the extension; it does not request permanent access to every website.
- Uses `sidePanel` to display the editor beside the page, `storage` to save the draft and preferences locally, and `clipboardWrite` for the explicit Copy button.
- Browser-internal pages such as `brave://extensions` cannot be edited.
- Insertion dispatches synthetic `beforeinput` and `input` events. They are not physical keyboard events and may be recognized as automated by a website; this extension does not hide or disable website monitoring.
- Basic `textarea`, text inputs, and `contenteditable` fields are supported. Complex rich-text editors may use custom editing models and may not accept direct DOM insertion correctly.


## Paced insertion (v1.5.0)

The default insertion pace is 50 WPM. The speed control can be adjusted from 20 to 100 WPM. The estimate uses the conventional five-characters-per-word calculation (50 WPM is about 240 ms per character). A visible progress bar and Stop button are shown while inserting. The pacing is fixed and predictable; it does not simulate human keyboard hardware or conceal script-generated events.

After updating the extension, reload it at `brave://extensions` and refresh the webpage before testing so the previous content script is no longer running in that tab.
