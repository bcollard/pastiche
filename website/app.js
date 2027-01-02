/* Pastiche site: theme toggle, copy buttons, clock, feature tabs, Keyboard
   Viewer, the working popup in the hero and the image viewer.
   No dependencies. Everything degrades to a static page without it. */
(() => {
  "use strict";
  const $ = (sel, root = document) => root.querySelector(sel);
  const root = document.documentElement;

  /* ---------- Theme toggle ---------- */
  const isDark = () =>
    root.dataset.theme === "dark" ||
    (root.dataset.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);

  $("#themeToggle")?.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* private mode: fine */ }
  });

  /* ---------- Copy buttons ---------- */
  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;left:-999px;top:0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    area.remove();
    return ok;
  }

  document.querySelectorAll(".copy").forEach((button) => {
    button.addEventListener("click", async () => {
      const text = button.dataset.copy || "";
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; }
      catch (e) { ok = fallbackCopy(text); }
      if (ok) document.dispatchEvent(new CustomEvent("pastiche:copied", { detail: text }));
      const label = button.textContent;
      button.textContent = ok ? "Copied" : "Select & ⌘C";
      setTimeout(() => { button.textContent = label; }, 1400);
    });
  });

  /* ---------- Menu bar clock ---------- */
  const clock = $("#clock");
  if (clock) {
    const day = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
    const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
    const tick = () => {
      const now = new Date();
      clock.textContent = day.format(now).replace(",", "") + "  " + time.format(now);
    };
    tick();
    setInterval(tick, 10000);
  }

  /* ---------- Feature tabs ----------
     Without JS every pane is shown, one after the other. */
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  if (tabs.length) root.classList.add("js");
  function selectTab(tab) {
    tabs.forEach((t) => {
      t.setAttribute("aria-selected", t === tab);
      t.tabIndex = t === tab ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).classList.toggle("on", t === tab);
    });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });

  /* ---------- Keyboard Viewer ----------
     Lights the keys of the shortcut under the pointer, and the keys really
     being pressed. Key names are KeyboardEvent.code values. */
  const board = $("#board");
  if (board) {
    const letters = (s) => [...s].map((c) => ["Key" + c, c]);
    const layout = [
      [["Escape", "esc", 1.5], ...[..."1234567890"].map((d) => ["Digit" + d, d]), ["Minus", "-"], ["Equal", "="], ["Backspace", "⌫", 1.5]],
      [["Tab", "⇥", 1.5], ...letters("QWERTYUIOP"), ["BracketLeft", "["], ["BracketRight", "]"], ["Backslash", "\\", 1.5]],
      [["CapsLock", "⇪", 1.8], ...letters("ASDFGHJKL"), ["Semicolon", ";"], ["Quote", "'"], ["Enter", "↩", 2.2]],
      [["ShiftLeft", "⇧", 2.4], ...letters("ZXCVBNM"), ["Comma", ","], ["Period", "."], ["Slash", "/"], ["ShiftRight", "⇧", 2.6]],
      [["Fn", "fn"], ["ControlLeft", "⌃"], ["AltLeft", "⌥"], ["MetaLeft", "⌘", 1.3], ["Space", "", 5.6], ["MetaRight", "⌘", 1.3], ["AltRight", "⌥"],
        ["ArrowLeft", "←"], [["ArrowUp", "↑"], ["ArrowDown", "↓"]], ["ArrowRight", "→"]],
    ];
    const keyEls = {};
    const makeKey = ([code, label, width]) => {
      const el = document.createElement("span");
      el.className = "key";
      el.textContent = label;
      if (width) el.style.setProperty("--w", width);
      return (keyEls[code] = el);
    };
    layout.forEach((cells) => {
      const line = document.createElement("div");
      cells.forEach((cell) => {
        if (!Array.isArray(cell[0])) { line.append(makeKey(cell)); return; }
        const half = document.createElement("span");
        half.className = "half";
        half.append(...cell.map(makeKey));
        line.append(half);
      });
      board.append(line);
    });
    const shortcuts = [...document.querySelectorAll("#keys li")];
    const light = (codes) => Object.entries(keyEls).forEach(([code, el]) => el.classList.toggle("lit", codes.includes(code)));
    const rest = () => light(shortcuts[0].dataset.keys.split(" "));
    shortcuts.forEach((li) => {
      li.addEventListener("pointerenter", () => light(li.dataset.keys.split(" ")));
      li.addEventListener("pointerleave", rest);
    });
    const held = new Set();
    document.addEventListener("keydown", (e) => { held.add(e.code); light([...held]); });
    document.addEventListener("keyup", (e) => {
      // macOS sends no keyup for keys released while ⌘ is down
      if (e.key === "Meta") held.clear(); else held.delete(e.code);
      held.size ? light([...held]) : rest();
    });
    window.addEventListener("blur", () => { held.clear(); rest(); });
    rest();
  }

  /* ---------- The popup demo ----------
     Works like the app: arrows, type to search, Return copies, ⌫ deletes, Esc
     clears then closes, ⌘' toggles. Text copied on this page joins the list.
     It plays by itself until the visitor uses it. Nothing here touches the real
     clipboard: after Return, a paste into the note inserts the picked item. */
  const popup = $("#popup");
  if (!popup) return;
  const list = $("#rows"), query = $("#query"), searchBox = query.parentElement, empty = $("#empty");
  const note = $("#note"), status = $("#statusItem"), pasteBtn = $("#pasteBtn"), captionText = $("#captionText");
  const segs = [...$("#seg").children];
  const types = ["all", "text", "image"];
  const PAGE = 8;
  const hasMouse = matchMedia("(hover: hover)").matches;   // and so, most likely, a keyboard
  const HINT = hasMouse ? "Arrows to move, type to search, Return to copy." : "Tap an item to copy it.";
  let rows = [...list.children];
  let visible = rows.slice();
  let selected = 0, type = "all", clip = null, nextId = rows.length;

  const say = (text) => { captionText.textContent = text; };
  const isOpen = () => !popup.classList.contains("closed");

  function render() {
    const terms = query.value.toLowerCase().split(/\s+/).filter(Boolean);
    visible = rows.filter((row) =>
      (type === "all" || row.dataset.type === type) &&
      terms.every((term) => row.textContent.toLowerCase().includes(term)));
    selected = Math.max(0, Math.min(selected, visible.length - 1));
    list.replaceChildren(...visible);
    visible.forEach((row, i) => {
      row.classList.toggle("sel", i === selected);
      row.setAttribute("aria-selected", i === selected);
      row.querySelector(".num").textContent = i < 10 ? String((i + 1) % 10) : "";
    });
    const current = visible[selected];
    if (current) {
      list.setAttribute("aria-activedescendant", current.id);
      // scroll the list only, never the page
      if (current.offsetTop < list.scrollTop) list.scrollTop = current.offsetTop;
      else if (current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = current.offsetTop + current.offsetHeight - list.clientHeight;
    } else list.removeAttribute("aria-activedescendant");
    empty.hidden = visible.length > 0;
    empty.textContent = query.value ? `Nothing matches “${query.value}”.` : "Nothing copied yet.\nCopy some text on this page and it will show up here.";
    $("#count").textContent = String(visible.length);
    segs.forEach((b) => b.setAttribute("aria-pressed", b.dataset.type === type));
  }
  const move = (to) => { selected = to; render(); };
  const setType = (t) => { type = t; selected = 0; render(); };

  function setOpen(open) {
    popup.classList.toggle("closed", !open);
    status.setAttribute("aria-expanded", open);
    if (open) { query.value = ""; selected = 0; render(); list.scrollTop = 0; }
  }
  function commit() {
    const row = visible[selected];
    if (!row) return;
    clip = row;
    setOpen(false);
    pasteBtn.hidden = false;
  }
  function paste() {
    const text = clip.querySelector(".txt");
    note.append("\n", text ? text.textContent : clip.querySelector("svg").cloneNode(true));
    note.scrollTop = note.scrollHeight;
    if (rows.includes(clip)) rows = [clip, ...rows.filter((row) => row !== clip)];   // moves to the top, as in the app
  }

  /* --- used by the visitor --- */
  function openByHand() {
    takeOver();
    setOpen(true);
    pasteBtn.hidden = true;
    say(HINT);
    list.focus({ preventScroll: true });
  }
  function commitByHand() {
    if (!visible.length) return;
    commit();
    say(hasMouse ? "Copied. Press ⌘V in the note, or" : "Copied.");
    if (hasMouse) {
      note.focus({ preventScroll: true });
      getSelection().selectAllChildren(note);
      getSelection().collapseToEnd();
    }
  }
  function pasteByHand() {
    paste();
    pasteBtn.hidden = true;
    say("Press ⌘' or the menu bar icon to reopen it.");
    if (innerWidth <= 760) openByHand();     // no menu bar icon on small screens
  }

  popup.addEventListener("pointerdown", takeOver);
  popup.addEventListener("focusin", takeOver);
  note.addEventListener("pointerdown", takeOver);
  note.addEventListener("focusin", takeOver);
  list.addEventListener("click", (e) => {
    const row = e.target.closest(".row");
    if (!row) return;
    selected = visible.indexOf(row);
    render();
    commitByHand();
  });
  segs.forEach((b) => b.addEventListener("click", () => setType(b.dataset.type)));
  query.addEventListener("input", () => { selected = 0; render(); });
  pasteBtn.addEventListener("click", pasteByHand);
  status.addEventListener("click", () => {
    const scrolled = scrollY > 200;
    if (scrolled) scrollTo({ top: 0 });
    if (scrolled || !isOpen()) openByHand(); else { takeOver(); setOpen(false); }
  });

  popup.addEventListener("keydown", (e) => {
    const inSearch = e.target === query;
    if (e.target.closest("button") && (e.key === "Enter" || e.key === " ")) return;
    const last = visible.length - 1;
    let handled = true;
    if (e.key === "ArrowDown") move(Math.min(selected + 1, last));
    else if (e.key === "ArrowUp") move(Math.max(selected - 1, 0));
    else if (e.key === "PageDown") move(Math.min(selected + PAGE, last));
    else if (e.key === "PageUp") move(Math.max(selected - PAGE, 0));
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(last);
    else if (e.key === "Enter") commitByHand();
    else if (e.key === "Escape") {
      if (query.value) { query.value = ""; render(); list.focus({ preventScroll: true }); }
      else { setOpen(false); status.focus({ preventScroll: true }); say("Press ⌘' or the menu bar icon to reopen it."); }
    }
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !(inSearch && query.value) && !e.metaKey && !e.altKey) {
      const to = types.indexOf(type) + (e.key === "ArrowRight" ? 1 : -1);
      if (types[to]) setType(types[to]);
    }
    else if (e.key === "Backspace" && e.metaKey && e.shiftKey) { rows = []; render(); }
    else if (e.key === "Backspace" && (!inSearch || e.metaKey)) {
      const row = visible[selected];
      rows = rows.filter((r) => r !== row);
      render();
    }
    else if (!inSearch && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey) {
      query.focus({ preventScroll: true });   // the character then lands in the field
      handled = false;
    }
    else handled = false;
    if (handled) e.preventDefault();
  });

  document.addEventListener("keydown", (e) => {
    if (!e.metaKey || e.code !== "Quote" || e.shiftKey) return;
    e.preventDefault();
    if (isOpen() && popup.contains(document.activeElement)) { setOpen(false); status.focus({ preventScroll: true }); }
    else { if (scrollY > 200) scrollTo({ top: 0 }); openByHand(); }
  });

  note.addEventListener("paste", (e) => {
    e.preventDefault();
    if (clip) { pasteByHand(); return; }
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  });
  // Something newer is on the real clipboard: let ⌘V paste that instead.
  window.addEventListener("blur", () => { if (!auto) clip = null; });
  function record(text) {
    text = text.trim();
    if (!text) return;
    takeOver();
    clip = null;
    pasteBtn.hidden = true;
    rows = rows.filter((r) => r.querySelector(".txt")?.textContent !== text);
    const row = document.createElement("li");
    row.className = "row"; row.id = "clip-" + nextId++; row.dataset.type = "text";
    row.setAttribute("role", "option");
    row.innerHTML = '<div class="body"><span class="txt"></span><span class="src">This page</span></div><span class="num"></span>';
    row.querySelector(".txt").textContent = text;
    rows.unshift(row);
    selected = 0;
    render();
  }
  document.addEventListener("copy", () => record(String(getSelection())));
  document.addEventListener("pastiche:copied", (e) => record(e.detail));

  /* --- plays by itself --- */
  let auto = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let token = 0;                                    // bumped to cancel the running loop
  const initialNote = note.textContent;
  const initialRows = rows.slice();

  function resetDemo() {
    searchBox.classList.remove("focus");
    rows = initialRows.slice();
    type = "all"; clip = null;
    pasteBtn.hidden = true;
    note.textContent = initialNote;
    setOpen(true);
  }
  function takeOver() {
    if (!auto) return;
    auto = false;
    token++;
    resetDemo();
    say(HINT);
  }

  async function play(mine) {
    const wait = (ms) => new Promise((resolve, reject) => setTimeout(() => (mine === token ? resolve() : reject()), ms));
    resetDemo();
    setOpen(false);
    say("Click the popup to try it.");
    await wait(1200);
    say("⌘' opens it"); setOpen(true);
    await wait(1300);
    for (let i = 0; i < 3; i++) { say("↓ moves down"); move(selected + 1); await wait(750); }
    say("↩ copies it"); await wait(900);
    commit(); pasteBtn.hidden = true; await wait(700);
    say("⌘V pastes it"); paste(); await wait(2000);
    say("⌘' opens it again"); setOpen(true); await wait(1100);
    searchBox.classList.add("focus");
    for (const ch of "ssh") { query.value += ch; selected = 0; say("Typing searches"); render(); await wait(320); }
    await wait(1000);
    say("↩ copies it"); commit(); pasteBtn.hidden = true; searchBox.classList.remove("focus"); await wait(700);
    say("⌘V pastes it"); paste(); await wait(2600);
  }
  async function start() {
    const mine = ++token;
    try { while (auto && mine === token) await play(mine); } catch (e) { /* cancelled */ }
  }
  function stop() { if (auto) { token++; resetDemo(); } }

  // Only play while the popup is on screen and the tab is in front.
  let onScreen = false;
  new IntersectionObserver((entries) => {
    onScreen = entries[0].isIntersecting;
    if (auto) onScreen ? start() : stop();
  }, { threshold: 0.35 }).observe($("#demo"));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop(); else if (onScreen && auto) start();
  });
})();

/* ---------- Image viewer ----------
   Clicking any image in <main> opens it full screen (same viewer as the
   jwks-bridge docs). Bare <img>s are wrapped in <a class="zoomable" href=src>
   so they are focusable and cmd-click still opens a new tab. Pinch or
   ctrl+wheel zooms around the pointer, scroll or drag pans, +/-/0 keys,
   Esc closes. The image is resized (not CSS-scaled) so SVGs stay sharp. */
(() => {
  "use strict";
  document.querySelectorAll("main img").forEach((image) => {
    if (image.closest("a")) return;
    const link = document.createElement("a");
    link.className = "zoomable";
    link.href = image.currentSrc || image.src;
    link.title = "Open full screen";
    image.replaceWith(link);
    link.appendChild(image);
  });
  const links = document.querySelectorAll("a.zoomable");
  if (!links.length) return;

  const viewer = document.createElement("div");
  viewer.className = "zoom-viewer";
  viewer.hidden = true;
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.innerHTML = '<div class="zoom-bar"><span class="zoom-level"></span>' +
    '<button type="button" data-z="out" aria-label="Zoom out">−</button>' +
    '<button type="button" data-z="fit" aria-label="Fit to screen">Fit</button>' +
    '<button type="button" data-z="in" aria-label="Zoom in">+</button>' +
    '<button type="button" data-z="close" aria-label="Close">✕</button></div>' +
    '<div class="zoom-stage"><img alt=""></div>';
  document.body.appendChild(viewer);
  const stage = viewer.querySelector(".zoom-stage");
  const img = stage.querySelector("img");
  const level = viewer.querySelector(".zoom-level");
  let natW = 1, natH = 1, fit = 1, scale = 1, opener = null;

  function apply(next, cx, cy) {
    next = Math.min(Math.max(next, fit * 0.5), 8);
    // keep the point under (cx, cy) in place
    const r = stage.getBoundingClientRect();
    cx = cx === undefined ? r.width / 2 : cx - r.left;
    cy = cy === undefined ? r.height / 2 : cy - r.top;
    const fx = (stage.scrollLeft + cx) / (natW * scale);
    const fy = (stage.scrollTop + cy) / (natH * scale);
    scale = next;
    img.style.width = Math.round(natW * scale) + "px";
    img.style.height = Math.round(natH * scale) + "px";
    stage.scrollLeft = fx * natW * scale - cx;
    stage.scrollTop = fy * natH * scale - cy;
    level.textContent = Math.round(scale * 100) + "%";
  }
  function fitScale() {
    const r = stage.getBoundingClientRect();
    return Math.min((r.width - 32) / natW, (r.height - 24) / natH);
  }
  function open(href, alt, link) {
    opener = link;
    img.alt = alt || "";
    viewer.hidden = false;
    document.documentElement.style.overflow = "hidden";
    img.onload = () => {
      natW = img.naturalWidth || 1200; natH = img.naturalHeight || 800;
      fit = fitScale(); scale = fit; apply(fit);
    };
    img.src = href;
    viewer.querySelector('[data-z="close"]').focus();
  }
  function close() {
    viewer.hidden = true;
    document.documentElement.style.overflow = "";
    opener?.focus();
  }

  links.forEach((link) => {
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // let new-tab clicks through
      e.preventDefault();
      open(link.getAttribute("href"), link.querySelector("img")?.alt, link);
    });
  });
  viewer.addEventListener("click", (e) => {
    const z = e.target.getAttribute?.("data-z");
    if (z === "in") apply(scale * 1.25);
    else if (z === "out") apply(scale / 1.25);
    else if (z === "fit") apply(fit);
    else if (z === "close" || e.target === stage) close();
  });
  // trackpad pinch arrives as ctrl+wheel; plain scrolling pans natively
  stage.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    apply(scale * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  }, { passive: false });
  document.addEventListener("keydown", (e) => {
    if (viewer.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "+" || e.key === "=") apply(scale * 1.25);
    else if (e.key === "-") apply(scale / 1.25);
    else if (e.key === "0") apply(fit);
  });
  window.addEventListener("resize", () => { if (!viewer.hidden) fit = fitScale(); });

  // drag to pan with one pointer, pinch to zoom with two
  const pts = {};
  let last = null, pinch = 0, moved = false;
  stage.addEventListener("pointerdown", (e) => {
    pts[e.pointerId] = e; stage.setPointerCapture(e.pointerId);
    stage.classList.add("dragging"); last = e; moved = false;
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = e;
    const ids = Object.keys(pts);
    if (ids.length === 2) {
      const a = pts[ids[0]], b = pts[ids[1]];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) apply(scale * d / pinch, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      pinch = d; moved = true;
    } else if (last) {
      stage.scrollLeft -= e.clientX - last.clientX;
      stage.scrollTop -= e.clientY - last.clientY;
      if (Math.abs(e.clientX - last.clientX) + Math.abs(e.clientY - last.clientY) > 0) moved = true;
      last = e;
    }
  });
  function up(e) {
    delete pts[e.pointerId];
    if (Object.keys(pts).length < 2) pinch = 0;
    if (!Object.keys(pts).length) { stage.classList.remove("dragging"); last = null; }
  }
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
  // a click on the backdrop closes, but not the end of a drag
  stage.addEventListener("click", (e) => { if (moved) e.stopPropagation(); }, true);
})();
