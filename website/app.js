/* Pastiche site: theme toggle, copy buttons, the hero demo and the image viewer.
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
      const label = button.textContent;
      button.textContent = ok ? "Copied" : "Select & ⌘C";
      setTimeout(() => { button.textContent = label; }, 1400);
    });
  });

  /* ---------- Hero demo ----------
     Plays the real interaction on the mock popup: open, arrow down, Tab into
     search, type, Return. Skipped for reduced motion, paused while off-screen
     or in a background tab. */
  const mock = $("#mock");
  if (!mock || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const rows = [...mock.querySelectorAll(".mock-row")];
  const list = $("#mockList");
  const search = $("#mockSearch");
  const queryEl = $("#mockQuery");
  const countEl = $("#mockCount");
  const keycap = $("#keycap");
  const PLACEHOLDER = "Search (⇥)";
  const QUERY = "ssh";

  let token = 0;          // bumped to cancel the running loop
  let selected = 0;
  let visible = rows.slice();

  const sleep = (ms, mine) => new Promise((resolve) => setTimeout(() => resolve(mine === token), ms));

  function cap(html) { keycap.innerHTML = html; }

  function render() {
    rows.forEach((row) => row.classList.remove("sel"));
    visible.forEach((row, i) => { row.querySelector(".num").textContent = String((i + 1) % 10); });
    if (visible[selected]) visible[selected].classList.add("sel");
    countEl.textContent = String(visible.length);
  }

  function filter(query) {
    const terms = query.toLowerCase().split(" ").filter(Boolean);
    visible = rows.filter((row) => terms.every((term) => row.dataset.q.includes(term)));
    rows.forEach((row) => { row.hidden = !visible.includes(row); });
    selected = 0;
    render();
  }

  function reset() {
    queryEl.textContent = PLACEHOLDER;
    search.classList.remove("focus");
    rows.forEach((row) => row.classList.remove("pasted"));
    filter("");
  }

  async function play(mine) {
    reset();
    cap("");
    if (!(await sleep(1400, mine))) return;

    cap("<kbd>⌘</kbd><kbd>'</kbd> opens it");
    if (!(await sleep(900, mine))) return;

    for (let i = 0; i < 2; i++) {
      cap("<kbd>↓</kbd> move down");
      selected = Math.min(selected + 1, visible.length - 1);
      render();
      if (!(await sleep(850, mine))) return;
    }

    cap("<kbd>⇥</kbd> search");
    search.classList.add("focus");
    queryEl.textContent = "";
    if (!(await sleep(700, mine))) return;

    let typed = "";
    for (const ch of QUERY) {
      typed += ch;
      queryEl.textContent = typed;
      filter(typed);
      cap("typing “" + typed + "”");
      if (!(await sleep(320, mine))) return;
    }
    if (!(await sleep(900, mine))) return;

    cap("<kbd>Return</kbd> pastes it");
    if (visible[selected]) visible[selected].classList.add("pasted");
    if (!(await sleep(1700, mine))) return;
  }

  async function loop() {
    const mine = ++token;
    while (mine === token) {
      await play(mine);
      if (mine !== token) return;
    }
  }

  function start() { if (!document.hidden) loop(); }
  function stop() { token++; reset(); cap(""); }

  // Only animate while the mock is actually on screen and the tab is in front.
  let onScreen = false;
  new IntersectionObserver((entries) => {
    onScreen = entries[0].isIntersecting;
    onScreen ? start() : stop();
  }, { threshold: 0.35 }).observe(mock);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop(); else if (onScreen) start();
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
