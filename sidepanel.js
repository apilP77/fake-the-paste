const $ = id => document.getElementById(id);
const DEFAULTS = { text: "", delay: 10, speed: 30, human: true, code: true, mistakes: 3, windowSec: 20, variation: 60 };
const IDS = Object.keys(DEFAULTS);
const PRESETS = {
  relaxed: { speed: 14, variation: 70, mistakes: 3, windowSec: 20 },
  natural: { speed: 22, variation: 60, mistakes: 3, windowSec: 20 },
  fast:    { speed: 34, variation: 45, mistakes: 2, windowSec: 20 }
};
const BARS = 56;
const baseMs = sp => Math.max(2, 400 * Math.pow(0.5, sp / 12)); // same curve as content.js
const IDLE = "Ready\nPress Start, then click the text box on the page";

function settings() {
  return { text: $("text").value, delay: +$("delay").value, speed: +$("speed").value,
           human: $("human").checked, code: $("code").checked,
           mistakes: +$("mistakes").value, windowSec: +$("windowSec").value, variation: +$("variation").value };
}
function save() { chrome.storage.local.set(settings()); }
function setStatus(msg) { $("status").textContent = msg || ""; }
function fmt(sec) {
  sec = Math.round(sec);
  return sec < 60 ? sec + " s" : Math.floor(sec / 60) + " min " + (sec % 60) + " s";
}

/* live status, sent by the page while typing */
function showStatus(text, progress) {
  const [title, ...rest] = (text || IDLE).split("\n");
  const state = !text ? "idle" : /^(Stopped|No text)/.test(title) ? "bad" : /^Done/.test(title) ? "ok"
              : /^(Typing in|Paused)/.test(title) ? "wait" : "go";
  $("dot").className = "dot " + state;
  $("liveTitle").textContent = title;
  $("liveSub").textContent = rest.join(" ");
  $("bar").style.display = typeof progress === "number" ? "block" : "none";
  if (typeof progress === "number") $("barFill").style.width = Math.round(progress * 100) + "%";
  $("pause").disabled = !/^(Typing…|Paused)/.test(title);
  $("pause").textContent = /^Paused/.test(title) ? "▶ Resume" : "⏸ Pause";
}
chrome.runtime.onMessage.addListener(m => { if (m && m.type === "HT_STATUS") showStatus(m.text, m.progress); });

/* rhythm preview: same idea as the real typing (fast bursts, slow patches) */
let raw = [];
function reshuffle() {
  raw = [];
  while (raw.length < BARS) {
    const r = Math.random();
    const g = r < 0.28 ? 0.3 + Math.random() * 0.3 : r < 0.52 ? 1.6 + Math.random() * 1.2 : 0.85 + Math.random() * 0.35;
    const len = 4 + Math.floor(Math.random() * 9);
    for (let k = 0; k < len && raw.length < BARS; k++) raw.push(g * (0.85 + Math.random() * 0.3));
  }
  drawRhythm();
}
function drawRhythm() {
  const on = $("human").checked, v = on ? $("variation").value / 100 : 0;
  $("rhythm").classList.toggle("off", !on);
  let m = 1;
  [...$("rhythm").children].forEach((el, i) => {
    m += (1 + (raw[i] - 1) * v - m) * 0.5;
    el.style.height = Math.max(10, Math.min(100, 30 / m)) + "%";
  });
}

function refresh() {
  const s = settings(), n = s.text.length, ms = baseMs(s.speed);
  const t = n * ms * (s.human ? 1.3 : 1) / 1000;
  const slips = s.human ? Math.min(n / 10, t / s.windowSec * s.mistakes * 0.6) : 0;
  $("meta").textContent = n.toLocaleString() + (n === 1 ? " char" : " chars") + (n ? ", about " + fmt(t + slips * 1.2) : "");
  $("delayVal").textContent = s.delay + " s";
  $("speedVal").textContent = "about " + Math.round(12000 / ms) + " WPM";
  $("variationVal").textContent = s.variation ? s.variation + "%" : "Steady";
  $("mistakesVal").textContent = s.mistakes ? "up to " + s.mistakes + " per " + s.windowSec + " s" : "None";
  $("windowSecVal").textContent = s.windowSec + " s";
  document.querySelectorAll("[data-human]").forEach(el => {
    el.classList.toggle("off", !s.human);
    el.querySelector("input").disabled = !s.human;
  });
  drawRhythm();
}

$("rhythm").innerHTML = "<i></i>".repeat(BARS);
reshuffle();
showStatus("");

chrome.storage.local.get(DEFAULTS, s => {
  IDS.forEach(id => { const el = $(id); if (el.type === "checkbox") el.checked = s[id]; else el.value = s[id]; });
  refresh();
});

IDS.forEach(id => $(id).addEventListener("input", () => { refresh(); save(); }));
$("rhythm").onclick = reshuffle;
document.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
  Object.entries(PRESETS[b.dataset.preset]).forEach(([k, v]) => { $(k).value = v; });
  $("human").checked = true;
  reshuffle(); refresh(); save();
});

$("clear").onclick = () => { $("text").value = ""; refresh(); save(); $("text").focus(); };
// "Paste" only fills THIS box with your clipboard; the typing on the page is still key by key.
$("paste").onclick = async () => {
  try { $("text").value = await navigator.clipboard.readText(); refresh(); save(); }
  catch { setStatus("Clipboard blocked. Paste with Ctrl+V instead."); }
};

async function send(msg) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) throw new Error("No active tab");
  try {
    await chrome.tabs.sendMessage(tab.id, msg);
  } catch {
    // Tab was opened before the extension was installed: inject, then retry (no reload needed).
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["content.js"] });
    await chrome.tabs.sendMessage(tab.id, msg);
  }
}

$("start").onclick = async () => {
  const s = settings();
  if (!s.text) { setStatus("Add some text first."); return; }
  setStatus(""); save();
  try { await send({ type: "HT_START", ...s }); }
  catch { setStatus("Can't type on this page (browser pages and the Web Store are blocked)."); }
};
$("pause").onclick = () => send({ type: "HT_PAUSE" }).catch(() => {});
$("stop").onclick = async () => {
  try { await send({ type: "HT_STOP" }); showStatus("Stopped\nTyping cancelled"); setTimeout(() => showStatus(""), 1200); }
  catch { setStatus("Nothing to stop on this page."); }
};
