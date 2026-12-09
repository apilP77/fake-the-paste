const $ = id => document.getElementById(id);
const DEFAULTS = { text: "", delay: 10, speed: 30, human: true, code: true, mistakes: 3, variation: 60 };
const IDS = Object.keys(DEFAULTS);
const BARS = 40;
const baseMs = sp => Math.max(2, 400 * Math.pow(0.5, sp / 12)); // same curve as content.js

function settings() {
  return { text: $("text").value, delay: +$("delay").value, speed: +$("speed").value,
           human: $("human").checked, code: $("code").checked,
           mistakes: +$("mistakes").value, variation: +$("variation").value };
}
function save() { chrome.storage.local.set(settings()); }
function setStatus(msg, err) {
  $("status").textContent = msg || "";
  $("status").classList.toggle("err", !!err);
}
function fmt(sec) {
  sec = Math.round(sec);
  return sec < 60 ? sec + " s" : Math.floor(sec / 60) + " min " + (sec % 60) + " s";
}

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
  const typos = s.human ? n * (s.mistakes / 100) * 800 : 0;
  const total = n * ms * (s.human ? 1.3 : 1) + typos;
  $("meta").textContent = n.toLocaleString() + (n === 1 ? " char" : " chars") + (n ? ", about " + fmt(total / 1000) : "");
  $("delayVal").textContent = s.delay + " s";
  $("speedVal").textContent = "about " + Math.round(12000 / ms) + " WPM";
  $("variationVal").textContent = s.variation ? s.variation + "%" : "Steady";
  $("mistakesVal").textContent = s.mistakes ? s.mistakes + "%" : "None";
  document.querySelectorAll("[data-human]").forEach(el => {
    el.classList.toggle("off", !s.human);
    el.querySelector("input").disabled = !s.human;
  });
  drawRhythm();
}

$("rhythm").innerHTML = "<i></i>".repeat(BARS);
reshuffle();

chrome.storage.local.get(DEFAULTS, s => {
  $("text").value = s.text; $("delay").value = s.delay; $("speed").value = s.speed;
  $("human").checked = s.human; $("code").checked = s.code;
  $("mistakes").value = s.mistakes; $("variation").value = s.variation;
  refresh();
});

IDS.forEach(id => $(id).addEventListener("input", () => { refresh(); save(); }));
$("rhythm").onclick = reshuffle;

$("clear").onclick = () => { $("text").value = ""; refresh(); save(); $("text").focus(); };
// "Paste" only fills THIS box with your clipboard; the typing on the page is still key by key.
$("paste").onclick = async () => {
  try { $("text").value = await navigator.clipboard.readText(); refresh(); save(); }
  catch { setStatus("Clipboard blocked. Paste with Ctrl+V instead.", true); }
};

async function send(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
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
  if (!s.text) { setStatus("Add some text first.", true); return; }
  save();
  try {
    await send({ type: "HT_START", ...s });
    setStatus(s.delay ? `Typing starts in ${s.delay} s. Click the text box now.` : "Typing into the focused box…");
  } catch {
    setStatus("Can't type on this page (browser pages and the Web Store are blocked).", true);
  }
};

$("stop").onclick = async () => {
  try { await send({ type: "HT_STOP" }); setStatus("Stopped."); }
  catch { setStatus("Nothing to stop on this page."); }
};
