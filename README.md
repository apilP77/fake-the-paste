<div align="center">

# Human Typer

**A Chrome side panel that types your text into any text box the way a person would: one key at a time, with changing speed, random pauses and a few mistakes it notices and fixes.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-7b8cff)
![Chrome 114+](https://img.shields.io/badge/Chrome-114%2B-blue)
![No dependencies](https://img.shields.io/badge/dependencies-none-5fcf94)

</div>

<!-- Add a screenshot of the side panel here:  ![Side panel](docs/side-panel.png) -->

## Features

- **Side panel.** Opens on the right of your window, full height, and stays open while you work on the page. Your text, controls and live progress are always in view.
- **Real keystrokes, no pasting.** Every character is sent as its own key event plus a text-input event. The clipboard is never used on the page.
- **Mistakes at random moments, with a hard cap.** Set a maximum (default 3) per window (default 20 s). Mistakes land at random times and it never exceeds the cap inside any window. It backspaces after a random delay: sometimes right away, sometimes a few characters later.
- **Four kinds of slip.** Wrong neighbouring key, two letters swapped, a doubled letter, or a skipped letter.
- **Changing speed.** It drifts between fast bursts, slow patches and normal stretches. Common pairs like `th` and `er` go faster, new words and capitals go slower, with natural pauses after sentences and the odd "thinking" break.
- **Pause and resume.** Hold the typing mid-way and carry on from the same spot.
- **Presets.** Relaxed, Natural and Fast typist set speed and mistakes in one click.
- **Live status.** The panel shows a countdown, progress bar, live WPM and how many typos were fixed. A small card on the page shows the same, with a Stop button.
- **Code editor mode.** Skips closing tags and brackets that the editor already added (`</html>`, `)`, `}`) and avoids doubled indentation after Enter.
- **Rhythm preview.** Bars in the panel show the fast and slow pattern for your settings.
- **Works in frames.** Runs in all frames, including iframes and shadow DOM text boxes.
- **Private.** No network requests, no tracking. Your text is only saved locally in the browser.

## Install

The extension is not on the Chrome Web Store, so you load it from source. It needs **Chrome 114 or newer** because it uses the Side Panel API.

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.
5. Pin **Human Typer** from the puzzle-piece menu.

Click the toolbar icon to open the side panel.

## Usage

1. Open the side panel and type or paste your text into the box.
2. Pick a preset or adjust the settings.
3. Click **Start**.
4. Click into the text box you want to fill on the page before the countdown ends.
5. Watch the status card. Use **Pause** and **Stop** in the panel, or press **Esc** while the page has focus.

> The **Paste** button only fills the panel's own text box with your clipboard. What gets typed on the page is still sent key by key.

## Settings

| Setting | Range | What it does |
| --- | --- | --- |
| Start delay | 0–30 s | Countdown that gives you time to click into the text box |
| Typing speed | 1–100 | Base speed before pauses. Roughly 14 ≈ 70 WPM, 22 ≈ 110 WPM, 30 ≈ 170 WPM |
| Speed changes | 0–100% | How much it speeds up and slows down. 0 is perfectly steady |
| Mistakes | 0–6 | Most mistakes allowed inside one window. 0 turns them off |
| Mistake window | 5–60 s | Length of the window the cap applies to (default 20 s) |
| Human mode | on / off | Turns pauses, changing speed and mistakes on or off together |
| Code editor mode | on / off | Handles auto-closed tags, brackets and auto-indent |

Settings are remembered between sessions. In code editor mode, mistakes are limited to quick wrong-key slips inside words and happen less often, because editors react badly to stray keys.

## How it works

- `content.js` runs in every frame. After the countdown it finds the focused field (including inside shadow roots) and types each character with `keydown`, `keypress`, `document.execCommand("insertText")` and `keyup`. If `execCommand` is unavailable it falls back to `setRangeText` and an `input` event.
- Speed comes from a small rhythm model: a target multiplier is picked for a few characters at a time and eased toward, so changes feel gradual.
- Mistakes are scheduled at random moments and checked against a sliding window, so the cap holds no matter how the timing falls. Each one is planned as "type this wrong text, maybe a few correct characters, then Backspace N times and resume", so the final text always matches what you wrote.
- `background.js` opens the side panel from the toolbar icon and relays progress and Stop messages between frames.
- `sidepanel.html`, `sidepanel.css` and `sidepanel.js` are the panel UI. Nothing is bundled or built.

## Project structure

```
human-typer/
├── manifest.json     Manifest V3 config
├── background.js     Service worker: opens the side panel, relays messages
├── content.js        The typing engine and on-page status card
├── sidepanel.html    Side panel markup
├── sidepanel.css     Side panel styles
├── sidepanel.js      Side panel logic, presets and settings storage
└── icons/            16, 48 and 128 px icons
```

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `sidePanel` | Show the panel on the right of the window |
| `storage` | Remember your text and settings locally |
| `activeTab` | Send Start, Pause and Stop to the tab you are on |
| `scripting` + all-sites access | Inject the script into tabs that were open before install, and run it in any page or frame you click into |

## Troubleshooting

- **The panel does not open**: check you are on Chrome 114 or newer. Other Chromium browsers may handle side panels differently.
- **"Can't type on this page"**: browser pages (`chrome://`) and the Chrome Web Store block extensions. Try a normal website.
- **"No text box selected"**: click inside the text box before the countdown ends, then press Start again.
- **Nothing happens after updating the extension**: reload it in `chrome://extensions`, then refresh the page you want to type in.
- **A site ignores the typing**: keystrokes are generated by script, so apps that only accept trusted hardware input, or that draw their own text area on a canvas, may not respond. Results vary by site.
- **Esc does nothing**: Esc only works while the page has focus. Use **Stop** in the panel instead.

## Responsible use

Use Human Typer where automated typing is allowed, for example demos, screen recordings, testing, accessibility and filling your own forms. Do not use it to break the rules of an exam, a workplace or any platform you are using.

## Contributing

Issues and pull requests are welcome. There is no build step: edit the files, click the reload icon on the extension in `chrome://extensions`, refresh your test page and try it.
