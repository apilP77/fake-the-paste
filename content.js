(() => {
  if (window.__humanTyperLoaded) return;
  window.__humanTyperLoaded = true;

  const IS_TOP = window === window.top;
  let token = 0;          // bump to cancel any run in this frame
  let running = false;
  let typingSeen = false; // top frame: did some frame start typing?
  let overlay = null, ov = null, lastToast = 0;
  let paused = false, slips = 0;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const relay = msg => { try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (e) {} };

  /* ---------- overlay (top frame; other frames relay to it). Text: "Title\ndetail" ---------- */
  function renderToast(text, progress) {
    if (!text) { if (overlay) overlay.remove(); return; }
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.style.cssText = "all:initial;position:fixed;top:14px;right:14px;z-index:2147483647";
      const root = overlay.attachShadow({ mode: "closed" });
      root.innerHTML = `
        <style>
          .b{width:290px;box-sizing:border-box;background:#14161a;color:#eceef2;border:1px solid #2a2f39;border-radius:12px;
             padding:12px 14px;font:13px/1.4 "Segoe UI",system-ui,sans-serif;box-shadow:0 10px 30px #000a}
          .r{display:flex;gap:10px;align-items:center}
          .d{width:9px;height:9px;border-radius:50%;flex:none;background:#7b8cff}
          .d.go{animation:p 1.1s ease-in-out infinite}
          .d.wait{background:#e5b55a}.d.ok{background:#5fcf94}.d.bad{background:#e0707a}
          @keyframes p{50%{opacity:.3}}
          .m{flex:1;min-width:0}
          .t{font-weight:600;font-size:14px}
          .s{color:#8d94a3;font-size:12px;font-variant-numeric:tabular-nums}
          button{background:transparent;color:#e0707a;border:1px solid #5a3338;border-radius:7px;padding:4px 10px;font:inherit;cursor:pointer;white-space:nowrap}
          button:hover{background:#2a1a1d}
          .p{margin-top:10px;height:5px;border-radius:5px;background:#2a2f39;overflow:hidden;display:none}
          .p i{display:block;height:100%;width:0;background:#7b8cff;transition:width .15s}
          @media (prefers-reduced-motion:reduce){.d.go{animation:none}.p i{transition:none}}
        </style>
        <div class="b"><div class="r"><span class="d" id="d"></span>
          <div class="m"><div class="t" id="t"></div><div class="s" id="s"></div></div>
          <button id="x">Stop (Esc)</button></div>
          <div class="p" id="p"><i id="f"></i></div></div>`;
      const g = id => root.getElementById(id);
      ov = { d: g("d"), t: g("t"), s: g("s"), x: g("x"), p: g("p"), f: g("f") };
      ov.x.addEventListener("mousedown", e => e.preventDefault()); // keep focus in the text box
      ov.x.addEventListener("click", () => { stopLocal(); relay({ type: "HT_STOPALL" }); });
    }
    const [title, ...rest] = text.split("\n");
    const state = /^(Stopped|No text)/.test(title) ? "bad" : /^Done/.test(title) ? "ok" : /^(Typing in|Paused)/.test(title) ? "wait" : "go";
    ov.d.className = "d " + state;
    ov.x.style.display = (state === "bad" || state === "ok") ? "none" : "";
    ov.t.textContent = title;
    ov.s.textContent = rest.join(" ");
    ov.s.style.display = rest.length ? "block" : "none";
    if (typeof progress === "number") { ov.p.style.display = "block"; ov.f.style.width = Math.round(progress * 100) + "%"; }
    else ov.p.style.display = "none";
    if (!overlay.isConnected) document.documentElement.appendChild(overlay);
  }
  function toast(text, progress, typing) {
    relay({ type: "HT_STATUS", text, progress }); // mirrors the status into the side panel
    if (IS_TOP) { if (typing) typingSeen = true; renderToast(text, progress); }
    else relay({ type: "HT_TOAST", text, progress, typing });
  }
  function hideLater(ms) { setTimeout(() => toast(""), ms); }
  function progressToast(i, total, clock) {
    const now = performance.now();
    if (now - lastToast < 120 && i < total) return; // don't spam the overlay
    lastToast = now;
    const mins = (now - clock.t0) / 60000;
    const wpm = mins > 0.01 ? Math.round(i / 5 / mins) : 0;
    toast(`Typing…\n${Math.round(i / total * 100)}%, ${wpm || "–"} WPM, ${i} of ${total} chars${slips ? ", " + slips + " fixed" : ""}`, i / total, true);
  }

  /* ---------- finding the field ---------- */
  function deepActive() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }
  function typable(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName === "INPUT")
      return ["text","search","url","email","tel","password","number",""].includes((el.type || "").toLowerCase());
    return false;
  }
  const isField = el => el.tagName === "INPUT" || el.tagName === "TEXTAREA";
  const selFor = el => { const r = el.getRootNode(); return (r && r.getSelection) ? r.getSelection() : window.getSelection(); };

  /* ---------- reading / moving the caret (for code mode) ---------- */
  function afterCaret(el, max = 3000) {
    try {
      if (isField(el)) { const p = el.selectionEnd; return p == null ? "" : el.value.slice(p, p + max); }
      const sel = selFor(el);
      if (!sel || !sel.rangeCount) return "";
      const r = sel.getRangeAt(0).cloneRange();
      r.collapse(false);
      r.setEnd(el, el.childNodes.length);
      return r.toString().slice(0, max);
    } catch (e) { return ""; }
  }
  function moveForward(el, n) {
    if (isField(el)) { const p = el.selectionEnd; el.setSelectionRange(p + n, p + n); return; }
    const sel = selFor(el);
    if (!sel || !sel.rangeCount) return;
    const start = sel.getRangeAt(0).cloneRange(); start.collapse(false);
    for (let k = 0; k < 4000; k++) {
      const cur = sel.getRangeAt(0).cloneRange(); cur.collapse(false);
      const rr = start.cloneRange();
      try { rr.setEnd(cur.endContainer, cur.endOffset); } catch (e) { break; }
      if (rr.toString().length >= n) break;
      sel.modify("move", "forward", "character");
    }
  }
  // spaces/tabs the editor already put at the start of the caret's line (auto-indent)
  function lineIndent(el) {
    try {
      if (el.tagName === "INPUT") return 0;
      if (el.tagName === "TEXTAREA") {
        const p = el.selectionStart, v = el.value;
        return /^[ \t]*/.exec(v.slice(v.lastIndexOf("\n", p - 1) + 1, p))[0].length;
      }
      const sel = selFor(el);
      if (!sel || !sel.anchorNode) return 0;
      let b = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      while (b && b !== el && /^inline/.test(getComputedStyle(b).display)) b = b.parentElement;
      if (!b) return 0;
      const r = document.createRange();
      r.setStart(b, 0); r.setEnd(sel.anchorNode, sel.anchorOffset);
      return /^[ \t\u00a0]*/.exec(r.toString())[0].length;
    } catch (e) { return 0; }
  }

  /* ---------- ONE character at a time: real key events + text-input event, never the clipboard ---------- */
  function fire(el, type, key) {
    el.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, composed: true }));
  }
  function fallbackInsert(el, s) {
    if (typeof el.setRangeText === "function") {
      el.setRangeText(s, el.selectionStart, el.selectionEnd, "end");
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: s, inputType: "insertText" }));
    }
  }
  function typeChar(el, ch) {
    const key = ch === "\n" ? "Enter" : ch;
    fire(el, "keydown", key); fire(el, "keypress", key);
    let ok = false;
    if (ch === "\n") {
      if (el.tagName === "INPUT") ok = true; // single-line field: Enter is just a key press
      else if (el.isContentEditable) ok = document.execCommand("insertParagraph") || document.execCommand("insertLineBreak");
      else ok = document.execCommand("insertText", false, "\n");
      if (!ok) fallbackInsert(el, "\n");
    } else {
      ok = document.execCommand("insertText", false, ch);
      if (!ok) fallbackInsert(el, ch);
    }
    fire(el, "keyup", key);
  }
  function backspace(el) {
    fire(el, "keydown", "Backspace");
    if (!document.execCommand("delete")) {
      const p = el.selectionStart;
      if (typeof p === "number" && p > 0) {
        el.setRangeText("", p - 1, p, "end");
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      }
    }
    fire(el, "keyup", "Backspace");
  }

  /* ---------- human behaviour: wrong keys, typing rhythm ---------- */
  const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  function wrongKey(ch) {
    const lower = ch.toLowerCase();
    for (let r = 0; r < ROWS.length; r++) {
      const c = ROWS[r].indexOf(lower);
      if (c === -1) continue;
      const opts = [];
      if (ROWS[r][c - 1]) opts.push(ROWS[r][c - 1]);
      if (ROWS[r][c + 1]) opts.push(ROWS[r][c + 1]);
      if (ROWS[r - 1] && ROWS[r - 1][c]) opts.push(ROWS[r - 1][c]);
      if (ROWS[r + 1] && ROWS[r + 1][c]) opts.push(ROWS[r + 1][c]);
      const w = opts[Math.floor(Math.random() * opts.length)];
      return ch === lower ? w : w.toUpperCase();
    }
    return null;
  }
  // Common letter pairs fly off the fingers.
  const COMMON = new Set("th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng ou ha se le".split(" "));
  const SAFE = /^[A-Za-z ]*/;

  // A slip = what gets typed wrongly (+ a few correct chars typed before you notice),
  // how many Backspaces fix it, and where the normal typing resumes.
  function planMistake(text, i, inCode) {
    const cp = text[i], nx = text[i + 1] || "", prev = text[i - 1] || "";
    const tailFrom = from => Math.random() < 0.4 ? SAFE.exec(text.slice(from, from + Math.floor(rand(1, 6))))[0] : "";
    if (inCode) { // editors react to stray keys: only a quick wrong neighbour key inside a word
      const w = /\w/.test(prev) ? wrongKey(cp) : null;
      return w ? { typed: w, tail: "", back: 1, next: i } : null;
    }
    const r = Math.random();
    if (r < 0.5) { const w = wrongKey(cp), tail = tailFrom(i + 1); return { typed: w, tail, back: 1 + tail.length, next: i }; }
    if (r < 0.72 && /[a-z]/i.test(nx) && nx.toLowerCase() !== cp.toLowerCase()) { // swapped letters: "teh"
      const tail = tailFrom(i + 2); return { typed: nx + cp, tail, back: 2 + tail.length, next: i };
    }
    if (r < 0.88) return { typed: cp + cp, tail: "", back: 1, next: i + 1 };      // doubled letter
    const tail = SAFE.exec(text.slice(i + 1, i + 1 + Math.floor(rand(1, 5))))[0]; // skipped letter, noticed later
    return tail ? { typed: "", tail, back: tail.length, next: i } : null;
  }

  /* ---------- run ---------- */
  function stopLocal() { token++; running = false; paused = false; toast("Stopped\nTyping cancelled", undefined, true); hideLater(1200); }

  async function run({ text: raw, delay = 10, speed = 30, human = true, code = true, mistakes = 3, windowSec = 20, variation = 60 }) {
    const myToken = ++token;
    running = true;
    const text = raw.replace(/\r\n?/g, "\n");
    typingSeen = false; paused = false; slips = 0;

    for (let s = delay; s > 0; s--) {
      if (myToken !== token) return;
      if (IS_TOP) {
        const t = `Typing in ${s} s\nClick the text box you want to fill.`, p = (delay - s) / delay;
        renderToast(t, p); relay({ type: "HT_STATUS", text: t, progress: p });
      }
      await sleep(1000);
    }
    if (myToken !== token) return;

    let target = deepActive();
    if (!typable(target)) {
      if (IS_TOP) {
        await sleep(700); // an iframe that has focus gets a moment to announce itself
        if (!typingSeen && myToken === token) { toast("No text box selected\nClick one, then press Start again."); hideLater(3500); }
      }
      if (myToken === token) running = false;
      return;
    }

    target.focus();
    const base = Math.max(2, 400 * Math.pow(0.5, speed / 12)); // ms per character
    const v = variation / 100, winMs = windowSec * 1000;
    // Mistakes land at random moments, but never more than `mistakes` inside any `windowSec` window.
    const slipTimes = [];
    let nextSlipAt = performance.now() + rand(0.05, 0.35) * winMs;
    const canSlip = () => {
      const n = performance.now();
      while (slipTimes.length && n - slipTimes[0] > winMs) slipTimes.shift();
      return mistakes > 0 && n >= nextSlipAt && slipTimes.length < mistakes;
    };
    const markSlip = () => {
      const n = performance.now(); slipTimes.push(n); slips++;
      nextSlipAt = n + (winMs / mistakes) * rand(0.4, 2.2) * (code ? 2 : 1);
    };
    const pending = []; // closers the editor auto-inserted after the caret: "</html>", ")", "}"
    const rhythm = { mult: 1, goal: 1, left: 0 };
    // Speed drifts: fast bursts, slow patches, normal stretches; eased so it never jumps.
    const nextMult = () => {
      if (rhythm.left <= 0) {
        const r = Math.random();
        const g = r < 0.28 ? rand(0.3, 0.6) : r < 0.52 ? rand(1.6, 2.8) : rand(0.85, 1.2);
        rhythm.goal = 1 + (g - 1) * v;
        rhythm.left = Math.floor(rand(6, 30));
      }
      rhythm.left--;
      rhythm.mult += (rhythm.goal - rhythm.mult) * 0.25;
      return rhythm.mult;
    };
    async function slip(m) {
      for (const c of m.typed) { typeChar(target, c); await sleep(base * rand(0.6, 1.2)); }
      if (m.tail) {
        for (const c of m.tail) { if (myToken !== token) return; typeChar(target, c); await sleep(base * rand(0.5, 1.1)); }
        await sleep(rand(200, 900));  // ...then it dawns on you
      } else await sleep(rand(120, 600));
      for (let k = 0; k < m.back && myToken === token; k++) { backspace(target); await sleep(rand(40, 140)); }
      await sleep(rand(70, 220));
    }

    let i = 0;
    const clock = { t0: performance.now() };
    toast("Typing…\nStarting", 0, true);

    while (i < text.length && myToken === token) {
      if (paused) {
        const p0 = performance.now();
        toast(`Paused\nPress Resume to carry on from ${i} of ${text.length}`, i / text.length, true);
        while (paused && myToken === token) await sleep(150);
        if (myToken !== token) break;
        const dur = performance.now() - p0; clock.t0 += dur; nextSlipAt += dur;
      }
      // follow focus if the page swapped the element or you clicked another box
      const now = deepActive();
      if (now !== target) {
        if (typable(now)) target = now;
        else if (target.isConnected) target.focus();
        else break;
      }

      // Code mode: the editor already wrote the closing tag/bracket -> jump over it
      // (and over the newline before it) instead of typing it a second time.
      if (code && pending.length) {
        const closer = pending[pending.length - 1];
        const ws = /^\s*/.exec(text.slice(i, i + 400))[0];
        if (text.startsWith(closer, i + ws.length)) {
          const after = afterCaret(target);
          const trimmed = after.replace(/^\s+/, "");
          if (trimmed.startsWith(closer)) {
            moveForward(target, (after.length - trimmed.length) + closer.length);
            i += ws.length + closer.length;
            pending.pop();
            progressToast(i, text.length, clock);
            await sleep(base);
            continue;
          }
        }
      }

      const cp = String.fromCodePoint(text.codePointAt(i));
      const prev = text[i - 1] || "";

      // Human slip: wrong key / swapped / doubled / skipped letter, then Backspace and retype
      if (human && cp.length === 1 && /[a-z]/i.test(cp) && canSlip()) {
        const m = planMistake(text, i, code);
        if (m) { markSlip(); await slip(m); if (myToken !== token) break; i = m.next; continue; }
      }

      i += cp.length;
      const before = (code && cp !== "\n") ? afterCaret(target) : null;
      typeChar(target, cp);

      let wait = base;
      if (human) {
        wait = base * nextMult() * rand(0.6, 1.5);
        if (COMMON.has((prev + cp).toLowerCase())) wait *= 0.75;
        if (prev === " " || prev === "\n") wait *= 1.2;               // starting a new word
        if (/[A-Z]|[^\w\s]/.test(cp)) wait *= 1.25;                    // shift / symbols
        if (cp === " " && Math.random() < 0.2) wait += rand(80, 300);
        if (/[.!?]/.test(cp)) wait += rand(150, 500);
        if (cp === "\n") wait += rand(200, 600);
        if (Math.random() < 0.015 + 0.02 * v) wait += rand(600, 1800); // thinking pause
      }

      if (code) {
        if (cp === "\n") {
          // Enter: let the editor finish, then skip the part of our indentation it already added.
          await sleep(rand(120, 300));
          const have = lineIndent(target);
          const want = /^[ \t]*/.exec(text.slice(i, i + 200))[0].length;
          i += Math.min(have, want);
        } else if (before !== null && before.length < 2900) {
          await sleep(25);
          const after = afterCaret(target);
          if (after.length > before.length && after.endsWith(before)) {
            const extra = after.slice(0, after.length - before.length);
            if (extra.length <= 24 && extra.trim()) { pending.push(extra); if (pending.length > 50) pending.shift(); }
          }
        }
      }

      progressToast(i, text.length, clock);
      await sleep(wait);
    }

    if (myToken === token) {
      running = false;
      const done = i >= text.length;
      toast(done ? `Done\n${text.length} characters typed${slips ? `, ${slips} typo${slips > 1 ? "s" : ""} fixed` : ""}` : `Stopped\nTyped ${i} of ${text.length}`, done ? 1 : undefined, true);
      hideLater(done ? 2500 : 1500);
    }
  }

  window.addEventListener("keydown", e => {
    if (running && e.key === "Escape" && e.isTrusted) { stopLocal(); relay({ type: "HT_STOPALL" }); }
  }, true);

  chrome.runtime.onMessage.addListener(msg => {
    if (msg.type === "HT_START") run(msg);
    else if (msg.type === "HT_STOP") { token++; running = false; paused = false; if (IS_TOP) { toast("Stopped\nTyping cancelled"); hideLater(1200); } }
    else if (msg.type === "HT_PAUSE") { if (running) paused = !paused; }
    else if (msg.type === "HT_RENDER" && IS_TOP) { if (msg.typing) typingSeen = true; renderToast(msg.text, msg.progress); }
  });
})();
