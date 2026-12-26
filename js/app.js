// Page logic: the board, the bar above it, and what happens after a mine or a win. Rules live in mines.js.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = key => i18n.t(key);
  const fill = (key, values) => t(key).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const LEVELS = { beginner: { cols: 9, cells: 81, mines: 10 }, intermediate: { cols: 16, cells: 256, mines: 40 }, expert: { cols: 16, cells: 480, mines: 99 } };
  const NAMES = Object.keys(LEVELS);
  const SAVE = "minesweeper_v2", BEST = "minesweeper-best-times";
  const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V3" stroke="#22303A" stroke-width="2.6" stroke-linecap="round"/><path d="M8 3.5l12 5-12 5z" fill="#E2442B"/></svg>';
  const MINE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19" stroke="#141E25" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="7" fill="#22303A"/><circle cx="9.6" cy="9.6" r="1.9" fill="#fff"/></svg>';
  const once = new Set();

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* storage is off */ } },
    remove(key) { try { localStorage.removeItem(key); } catch (_) { /* storage is off */ } }
  };
  const parse = text => { try { return JSON.parse(text); } catch (_) { return null; } };

  function track(name, details = {}) {
    if (/_(view|start|complete)$/.test(name)) { if (once.has(name)) return; once.add(name); }
    if (typeof gtag === "function") gtag("event", name, { event_category: "game", content_language: i18n.currentLang, entry_source: window.__minesweeperEntrySource || "direct", ...details });
  }

  let game, near = [], cells = [], mode = "open", focus = 0, message = null;

  /* ---------- time ---------- */
  const elapsed = () => game.spent + (game.since ? Date.now() - game.since : 0);
  const clock = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function pause() { if (game.since) { game.spent = elapsed(); game.since = 0; } }
  function resume() { if (game.state === "play" && !document.hidden) game.since = game.since || Date.now(); }
  setInterval(() => { if (game && game.since) $("timer").textContent = clock(elapsed()); }, 250);

  /* ---------- board ---------- */
  // A phone gets a tall board with cells of at least 44px instead of one that scrolls sideways.
  // Seven columns with 99 mines rarely come out solvable without guessing, so the narrowest phones get 91.
  function size(level) {
    const { cols, cells: count, mines } = LEVELS[level];
    const fit = Math.max(7, Math.min(cols, Math.floor((document.documentElement.clientWidth - 8) / 44)));
    const rows = Math.round(count / fit);
    return { cols: fit, rows, mines: level === "expert" && fit === 7 ? 91 : mines };
  }

  function fresh(level) {
    game = { level, ...size(level), state: "ready", mine: null, value: null, open: [], flag: [], spent: 0, since: 0, helped: false, hit: -1 };
    game.open = Array(game.rows * game.cols).fill(false);
    game.flag = game.open.slice();
    store.set("minesweeper_level", level);
    store.remove(SAVE);
    message = null;
    setMode("open");
    build();
  }

  function build() {
    near = Mines.neighbours(game.rows, game.cols);
    focus = Math.floor(game.rows / 2) * game.cols + Math.floor(game.cols / 2);
    const board = $("game-board");
    board.style.setProperty("--cols", game.cols);
    board.innerHTML = near.map((_, cell) => `<button type="button" class="ms-cell" data-cell="${cell}" tabindex="${cell === focus ? 0 : -1}"></button>`).join("");
    cells = [...board.children];
    paintAll();
    render();
  }

  function paint(cell) {
    const el = cells[cell], open = game.open[cell], value = game.value ? game.value[cell] : 0;
    const over = game.state === "lost" || game.state === "won";
    const shown = over && game.mine[cell] && !open;
    el.className = "ms-cell" + (open ? " open" : "") + (open && value > 0 ? ` n${value}` : "") + (cell === game.hit ? " hit" : "") + (over && game.flag[cell] && !game.mine[cell] ? " wrong" : "") + (game.state === "won" && game.mine[cell] ? " found" : "");
    el.innerHTML = open ? (value > 0 ? value : "") : game.flag[cell] || (game.state === "won" && shown) ? FLAG : shown ? MINE : "";
    const what = open ? (value || t("cell.empty")) : game.flag[cell] ? t("cell.flag") : shown ? t("cell.mine") : t("cell.closed");
    el.setAttribute("aria-label", `${fill("cell.at", { r: Math.floor(cell / game.cols) + 1, c: cell % game.cols + 1 })}, ${what}`);
  }
  const paintAll = () => cells.forEach((_, cell) => paint(cell));
  const clearMarks = () => cells.forEach(el => el.classList.remove("ms-why", "ms-safe", "ms-danger"));
  function mark(cell, name) { cells[cell].classList.add(name); }

  function openCells(start) {
    for (const [cell, distance] of Mines.flood(near, game.value, game.open, start, game.flag)) {
      paint(cell);
      cells[cell].classList.add("pop");
      cells[cell].style.setProperty("--d", Math.min(distance, 14));
    }
  }

  function act(cell) {
    if (game.state === "won" || game.state === "lost" || game.state === "dealing") return;
    say(null);
    if (game.open[cell]) return chord(cell);
    if (mode === "flag" && game.state === "play") return toggleFlag(cell);
    if (game.flag[cell]) return;
    if (game.state === "ready") return begin(cell);
    const before = game.open.slice();
    if (game.mine[cell]) return lose(cell, before);
    openCells(cell);
    settle();
  }

  function begin(cell) {
    game.state = "dealing";
    $("game-board").setAttribute("aria-busy", "true");
    const deal = () => {
      const board = Mines.deal(game.rows, game.cols, game.mines, cell, true, Infinity);
      $("game-board").removeAttribute("aria-busy");
      Object.assign(game, { mine: board.mine, value: board.value, state: "play" });
      game.flag.fill(false);
      resume();
      track("minesweeper_start");
      openCells(cell);
      settle();
    };
    // The largest board can take a moment on a phone, so the tap is drawn first.
    if (game.level === "expert") { cells[cell].classList.add("open"); setTimeout(deal, 30); } else deal();
  }

  function chord(cell) {
    const value = game.value[cell];
    if (value <= 0 || near[cell].filter(other => game.flag[other]).length !== value) return;
    const before = game.open.slice(), closed = near[cell].filter(other => !game.open[other] && !game.flag[other]);
    const mine = closed.find(other => game.mine[other]);
    if (mine !== undefined) return lose(mine, before);
    closed.forEach(openCells);
    settle();
  }

  function toggleFlag(cell) {
    if (game.state !== "play" || game.open[cell]) return;
    clearMarks();
    game.flag[cell] = !game.flag[cell];
    paint(cell);
    if (navigator.vibrate) navigator.vibrate(12);
    save();
    render();
  }

  function settle() {
    clearMarks();
    if (game.open.filter(Boolean).length === game.open.length - game.mine.filter(Boolean).length) return win();
    save();
    render();
  }

  function win() {
    pause();
    game.state = "won";
    const best = parse(store.get(BEST)) || {}, seconds = Math.floor(game.spent / 1000);
    game.record = !game.helped && !(best[game.level] <= seconds);
    if (game.record) { best[game.level] = seconds; store.set(BEST, JSON.stringify(best)); }
    finish();
    cells.forEach((el, cell) => el.style.setProperty("--d", Math.floor(cell / game.cols) + cell % game.cols));
    $("game-board").classList.add("won");
  }

  // After a mine, say whether the open numbers already gave it away.
  function lose(cell, before) {
    pause();
    game.state = "lost";
    game.hit = cell;
    const { safe, mines } = Mines.prove(near, game.value, before);
    finish();
    if (mines.has(cell)) { mines.get(cell).forEach(other => mark(other, "ms-why")); game.reason = "known"; }
    else { if (safe.size) mark(nearest([...safe.keys()], cell), "ms-safe"); game.reason = "sure"; }
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    render();
  }

  function nearest(list, cell) {
    const far = other => Math.hypot(Math.floor(other / game.cols) - Math.floor(cell / game.cols), other % game.cols - cell % game.cols);
    return list.reduce((a, b) => (far(b) < far(a) ? b : a));
  }

  function finish() {
    track("minesweeper_complete");
    store.remove(SAVE);
    paintAll();
    clearMarks();
    $("after").hidden = false;
    render();
  }

  function keepGoing() {
    if (game.state !== "lost") return;
    Object.assign(game, { state: "play", helped: true });
    game.flag[game.hit] = true;
    game.hit = -1;
    paintAll();
    clearMarks();
    resume();
    save();
    render();
  }

  function hint() {
    if (game.state === "ready") return say("say.first");
    if (game.state !== "play") return;
    clearMarks();
    game.helped = true;
    const { safe, mines } = Mines.prove(near, game.value, game.open);
    const free = [...safe.keys()], hidden = [...mines.keys()].filter(cell => !game.flag[cell]);
    let cell;
    if (free.length) {
      // Prefer a proof that takes one number.
      cell = free.find(other => safe.get(other).length === 1) ?? free[0];
      if (game.flag[cell]) { game.flag[cell] = false; paint(cell); }
      safe.get(cell).forEach(other => mark(other, "ms-why"));
      mark(cell, "ms-safe");
      say("say.safe");
    } else if (hidden.length) {
      cell = hidden[0];
      mines.get(cell).forEach(other => mark(other, "ms-why"));
      mark(cell, "ms-danger");
      say("say.mine");
    } else return;
    const box = cells[cell].getBoundingClientRect();
    if (box.top < 130 || box.bottom > innerHeight - 20) cells[cell].scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    save();
    $("mines").textContent = game.mines - game.flag.filter(Boolean).length;
  }

  /* ---------- the bar ---------- */
  function say(key) { message = key; $("say").textContent = key ? t(key) : ""; }

  function setMode(next) {
    mode = next;
    $("mode-open").setAttribute("aria-pressed", next === "open");
    $("mode-flag").setAttribute("aria-pressed", next === "flag");
  }

  function render() {
    const over = game.state === "won" || game.state === "lost";
    document.querySelectorAll("#levels button").forEach(button => button.setAttribute("aria-pressed", button.dataset.level === game.level));
    $("tools").hidden = over;
    $("result").hidden = !over;
    $("game-board").classList.toggle("won", game.state === "won");
    $("timer").textContent = clock(elapsed());
    $("mines").textContent = game.mines - game.flag.filter(Boolean).length;
    $("say").textContent = message ? t(message) : "";
    if (!over) return;
    const won = game.state === "won", best = (parse(store.get(BEST)) || {})[game.level];
    const next = NAMES[NAMES.indexOf(game.level) + 1];
    $("resultTitle").textContent = won ? `${t("won.title")} ${clock(game.spent)}` : t("lost.title");
    $("resultText").textContent = won
      ? game.record ? t("won.record") : game.helped ? t("won.helped") : best >= 0 ? fill("won.best", { time: clock(best * 1000) }) : ""
      : t(`lost.${game.reason}`);
    $("mainBtn").textContent = won ? (next ? fill("won.next", { level: t(`level.${next}`) }) : t("app.new")) : t("lost.keep");
    $("newBtn").hidden = won && !next;
  }

  /* ---------- keep the board between visits ---------- */
  const bits = list => list.map(on => (on ? 1 : 0)).join("");
  function save() {
    if (game.state !== "play") return;
    store.set(SAVE, JSON.stringify({ level: game.level, rows: game.rows, cols: game.cols, mines: game.mines, mine: bits(game.mine), open: bits(game.open), flag: bits(game.flag), spent: elapsed(), helped: game.helped }));
  }
  function restore() {
    const saved = parse(store.get(SAVE));
    if (!saved || !LEVELS[saved.level]) return false;
    const now = size(saved.level), count = saved.rows * saved.cols;
    if (saved.cols > now.cols || [saved.mine, saved.open, saved.flag].some(list => typeof list !== "string" || list.length !== count)) return false;
    const list = text => [...text].map(bit => bit === "1");
    game = { level: saved.level, rows: saved.rows, cols: saved.cols, mines: saved.mines, state: "play", mine: list(saved.mine), open: list(saved.open), flag: list(saved.flag), spent: saved.spent || 0, since: 0, helped: !!saved.helped, hit: -1 };
    game.value = Mines.numbers(Mines.neighbours(game.rows, game.cols), game.mine);
    build();
    resume();
    return true;
  }

  /* ---------- input ---------- */
  function wireBoard() {
    const board = $("game-board");
    let timer = 0, from = null, swallow = false;
    const cellOf = event => { const el = event.target.closest(".ms-cell"); return el ? Number(el.dataset.cell) : -1; };
    const stop = () => { clearTimeout(timer); timer = 0; };
    board.addEventListener("pointerdown", event => {
      swallow = false;
      stop();
      const cell = cellOf(event);
      if (event.pointerType === "mouse" || cell < 0) return;
      from = [event.clientX, event.clientY];
      timer = setTimeout(() => { timer = 0; swallow = true; toggleFlag(cell); }, 380);
    });
    board.addEventListener("pointermove", event => { if (timer && from && Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 10) stop(); });
    for (const name of ["pointerup", "pointercancel", "pointerleave"]) board.addEventListener(name, stop);
    board.addEventListener("contextmenu", event => {
      event.preventDefault();
      if (event.pointerType !== "touch" && !swallow && cellOf(event) >= 0) toggleFlag(cellOf(event));
    });
    board.addEventListener("click", event => {
      if (swallow) { swallow = false; return; }
      const cell = cellOf(event);
      if (cell < 0) return;
      setFocus(cell, false);
      act(cell);
    });
    board.addEventListener("keydown", event => {
      const step = { ArrowUp: -game.cols, ArrowDown: game.cols, ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const side = Math.abs(step) === 1, next = focus + step;
      if (next < 0 || next >= cells.length || (side && Math.floor(next / game.cols) !== Math.floor(focus / game.cols))) return;
      setFocus(next, true);
    });
    document.addEventListener("keydown", event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "f" && document.activeElement?.classList.contains("ms-cell")) toggleFlag(focus);
      else if (key === "h") hint();
      else if (key === "r") fresh(game.level);
    });
  }
  function setFocus(cell, move) {
    cells[focus].tabIndex = -1;
    focus = cell;
    cells[cell].tabIndex = 0;
    if (move) cells[cell].focus();
  }

  async function share() {
    const won = game.state === "won";
    const text = won ? fill("share.won", { level: t(`level.${game.level}`), time: clock(game.spent) }) : t("share.text");
    const url = `https://dopabrain.com/minesweeper/?lang=${i18n.currentLang}`;
    const status = $("share-status");
    const native = async () => { await navigator.share({ text, url }); track("minesweeper_share", { method: "native" }); };
    const copy = async () => { if (!await SaveShare.copy(`${text}\n${url}`)) throw new DOMException("", "AbortError"); status.textContent = t("share.copied"); track("minesweeper_share", { method: "clipboard" }); };
    const ways = matchMedia("(pointer: coarse)").matches && navigator.share ? [native, copy] : [copy, native];
    for (const way of ways) {
      try { return await way(); } catch (error) { if (error && error.name === "AbortError") return; }
    }
    status.textContent = t("share.error");
  }

  function wirePage() {
    document.querySelectorAll("#levels button").forEach(button => button.addEventListener("click", () => fresh(button.dataset.level)));
    $("mode-open").addEventListener("click", () => setMode("open"));
    $("mode-flag").addEventListener("click", () => setMode("flag"));
    $("hint-btn").addEventListener("click", hint);
    $("newBtn").addEventListener("click", () => { fresh(game.level); toBoard(); });
    $("mainBtn").addEventListener("click", () => {
      if (game.state === "lost") return keepGoing();
      fresh(NAMES[NAMES.indexOf(game.level) + 1] || game.level);
      toBoard();
    });
    $("shareBtn").addEventListener("click", share);
    document.querySelectorAll("a[data-target-slug]").forEach(link => link.addEventListener("click", () => track("minesweeper_related_click", { target_slug: link.dataset.targetSlug })));
    document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); save(); } else resume(); });
    addEventListener("pagehide", () => { pause(); save(); });

    $("themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("theme", next);
      themeIcon();
    });
    const menu = $("langMenu"), button = $("langBtn");
    const toggle = open => { menu.hidden = !open; button.setAttribute("aria-expanded", open); };
    button.addEventListener("click", () => toggle(menu.hidden));
    document.addEventListener("click", event => { if (!event.target.closest(".ms-lang")) toggle(false); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !menu.hidden) { toggle(false); button.focus(); } });
    menu.addEventListener("click", async event => {
      const lang = event.target.dataset.lang;
      if (!lang) return;
      toggle(false);
      try { await i18n.setLanguage(lang); } catch (error) { console.warn("i18n", error); return; }
      history.replaceState(null, "", `${location.pathname}?lang=${lang}`);
      texts();
    });
  }
  const toBoard = () => { if ($("levels").getBoundingClientRect().top < 0) $("levels").scrollIntoView({ block: "start" }); };
  const themeIcon = () => { $("themeToggle").textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙"; };

  // Four languages have their own strategy guide.
  const GUIDES = { ko: ["ko/minesweeper-strategy-guide", "ko_minesweeper_guide"], ja: ["ja/minesweeper-strategy-guide", "ja_minesweeper_guide"], fr: ["fr/minesweeper-strategy", "fr_minesweeper_guide"], zh: ["zh/minesweeper-strategy-guide", "zh_minesweeper_guide"] };
  function texts() {
    const guide = GUIDES[i18n.currentLang], link = $("guide");
    link.parentElement.hidden = !guide;
    if (guide) { link.href = `/portal/blog/${guide[0]}.html`; link.dataset.targetSlug = guide[1]; }
    document.querySelectorAll(".ms-next a, .ms-foot a, .ms-brand").forEach(a => { a.href = `${a.pathname}?lang=${i18n.currentLang}`; });
    if (game) { cells.forEach((_, cell) => { const marks = ["ms-why", "ms-safe", "ms-danger"].filter(name => cells[cell].classList.contains(name)); paint(cell); cells[cell].classList.add(...marks); }); render(); }
  }

  async function start() {
    const theme = store.get("theme");
    if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
    themeIcon();
    try { await i18n.init(); } catch (error) { console.warn("i18n", error); }
    store.remove("minesweeper_gameState");
    if (!restore()) { const level = store.get("minesweeper_level"); fresh(LEVELS[level] ? level : "beginner"); }
    wireBoard();
    wirePage();
    texts();
    $("app-loader").remove();
    track("minesweeper_view");
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* the page works without it */ });
  }
  start();
})();
