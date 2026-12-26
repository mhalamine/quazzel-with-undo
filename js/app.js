(function () {
  const E = window.QuazzleEngine;
  const A = window.QuazzleAudio;
  const SAVE_KEY = "quazzle-save-v3";
  const BEST_KEY = "quazzle-best-v1";
  const MUTE_KEY = "quazzle-mute-v1";
  const SEEN_HELP_KEY = "quazzle-seen-help-v2";
  const THEME_KEY = "quazzle-theme-v1";
  const THEME_COLORS = { dark: "#6b6258", light: "#efe8dc" };

  const els = {
    title: document.getElementById("title-screen"),
    game: document.getElementById("game-screen"),
    board: document.getElementById("board"),
    score: document.getElementById("score"),
    level: document.getElementById("level"),
    current: document.getElementById("current-preview"),
    next: document.getElementById("next-preview"),
    overlay: document.getElementById("overlay"),
    toast: document.getElementById("toast"),
    play: document.getElementById("btn-play"),
    cont: document.getElementById("btn-continue"),
    helpTitle: document.getElementById("btn-help-title"),
    themeTitle: document.getElementById("btn-theme-title"),
    undo: document.getElementById("btn-undo"),
    menu: document.getElementById("btn-menu"),
    sound: document.getElementById("btn-sound"),
    theme: document.getElementById("btn-theme"),
    help: document.getElementById("btn-help"),
    logo: document.getElementById("logo-cascade"),
  };

  let state = null;
  let selected = [];
  let dragging = false;
  let busy = false;
  let toastTimer = 0;
  let deferredInstall = null;

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function syncThemeButtons() {
    const light = currentTheme() === "light";
    const label = light ? "Dark" : "Light";
    const aria = light ? "Switch to dark mode" : "Switch to light mode";
    [els.themeTitle, els.theme].forEach((btn) => {
      if (!btn) return;
      btn.textContent = label;
      btn.setAttribute("aria-label", aria);
      btn.setAttribute("aria-pressed", light ? "true" : "false");
    });
  }

  function applyTheme(theme, persist) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.style.colorScheme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLORS[next]);
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (err) {}
    }
    syncThemeButtons();
  }

  function toggleTheme() {
    applyTheme(currentTheme() === "light" ? "dark" : "light", true);
  }

  function bestScore() {
    return Number(localStorage.getItem(BEST_KEY) || 0);
  }

  function setBest(score) {
    if (score > bestScore()) localStorage.setItem(BEST_KEY, String(score));
  }

  function save() {
    if (!state) return;
    const data = E.serialize(state);
    data.best = Math.max(bestScore(), state.score);
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    setBest(state.score);
  }

  function loadSave() {
    try {
      return E.deserialize(JSON.parse(localStorage.getItem(SAVE_KEY) || "null"));
    } catch (err) {
      return null;
    }
  }

  function showToast(text) {
    els.toast.textContent = text;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 1400);
  }

  function pieceBounds(pieceId) {
    const cells = E.PIECES[pieceId].cells;
    const maxR = Math.max(...cells.map((p) => p[0]));
    const maxC = Math.max(...cells.map((p) => p[1]));
    return { rows: maxR + 1, cols: maxC + 1, cells };
  }

  function renderPreview(target, pieceId, small) {
    target.innerHTML = "";
    if (!pieceId) return;
    const { rows, cols, cells } = pieceBounds(pieceId);
    const grid = document.createElement("div");
    grid.className = "preview-grid";
    grid.style.gridTemplateColumns = "repeat(" + cols + ", auto)";
    const on = new Set(cells.map(([r, c]) => r + "," + c));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = document.createElement("b");
        if (on.has(r + "," + c)) {
          b.className = "on";
          b.style.background = E.PIECES[pieceId].color;
        }
        grid.appendChild(b);
      }
    }
    target.appendChild(grid);
    if (small) target.classList.add("next-preview");
  }

  function cellEl(r, c) {
    return els.board.querySelector('[data-r="' + r + '"][data-c="' + c + '"]');
  }

  function paintCell(node, cell, pieceColor, isSelected) {
    node.className = "cell" + (cell.filled ? " filled" : "") + (isSelected ? " selected" : "");
    node.style.background = "";
    node.innerHTML = "";
    if (isSelected && pieceColor) {
      node.style.background =
        "linear-gradient(180deg, rgba(255,255,255,0.28), " + pieceColor + " 46%, rgba(0,0,0,0.18))";
    }
    const dots = cell.dots || (cell.dot ? 1 : 0);
    if (!cell.filled && dots > 0) {
      const wrap = document.createElement("span");
      wrap.className = "seeds";
      for (let i = 0; i < dots; i++) {
        const seed = document.createElement("span");
        seed.className = "seed";
        wrap.appendChild(seed);
      }
      node.appendChild(wrap);
    }
  }

  function renderBoard(board) {
    const source = board || state.board;
    const color = E.PIECES[state.current] ? E.PIECES[state.current].color : null;
    const selectedKeys = new Set(selected.map(([r, c]) => r + "," + c));
    for (let r = 0; r < E.ROWS; r++) {
      for (let c = 0; c < E.COLS; c++) {
        const node = cellEl(r, c);
        paintCell(node, source[r][c], color, selectedKeys.has(r + "," + c));
      }
    }
  }

  function renderHud() {
    els.score.textContent = String(state.score);
    els.level.textContent = "Level " + state.level;
    renderPreview(els.current, state.current, false);
    renderPreview(els.next, state.next, true);
    els.undo.disabled = !E.canUndo(state) || busy;
    els.sound.textContent = A.isMuted() ? "Muted" : "Sound";
  }

  function render() {
    renderHud();
    renderBoard();
  }

  function buildBoard() {
    els.board.innerHTML = "";
    for (let r = 0; r < E.ROWS; r++) {
      for (let c = 0; c < E.COLS; c++) {
        const btn = document.createElement("button");
        btn.className = "cell";
        btn.type = "button";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.setAttribute("aria-label", "Row " + (r + 1) + " column " + (c + 1));
        els.board.appendChild(btn);
      }
    }
  }

  function cellFromPoint(x, y) {
    const node = document.elementFromPoint(x, y);
    if (!node) return null;
    const cell = node.closest(".cell");
    if (!cell || !els.board.contains(cell)) return null;
    return { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
  }

  function isSelected(r, c) {
    return selected.some(([rr, cc]) => rr === r && cc === c);
  }

  function addSelection(r, c) {
    if (!state || busy || state.gameOver) return;
    if (state.board[r][c].filled) return;
    if (isSelected(r, c)) return;
    if (selected.length >= 4) return;
    selected.push([r, c]);
    A.select();
    renderBoard();
    if (selected.length === 4) tryCommit();
  }

  function toggleSelection(r, c) {
    if (!state || busy || state.gameOver) return;
    if (state.board[r][c].filled) return;
    if (isSelected(r, c)) {
      selected = selected.filter(([rr, cc]) => !(rr === r && cc === c));
      A.tap();
      renderBoard();
      return;
    }
    addSelection(r, c);
  }

  function shakeSelection() {
    A.bad();
    selected.forEach(([r, c]) => {
      const node = cellEl(r, c);
      node.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-3px)" },
          { transform: "translateX(3px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 180, easing: "ease" }
      );
    });
    setTimeout(() => {
      selected = [];
      renderBoard();
    }, 180);
  }

  function floatScore(text, r, c) {
    const node = cellEl(r, c);
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const boardRect = els.board.getBoundingClientRect();
    const tag = document.createElement("div");
    tag.className = "float-score";
    tag.textContent = text;
    tag.style.left = rect.left - boardRect.left + rect.width / 2 + "px";
    tag.style.top = rect.top - boardRect.top + "px";
    els.board.appendChild(tag);
    setTimeout(() => tag.remove(), 720);
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function tryCommit() {
    if (!E.selectionMatches(state.current, selected)) {
      shakeSelection();
      return;
    }
    busy = true;
    els.undo.disabled = true;
    const moveCells = selected.slice();
    const playedColor = E.PIECES[state.current].color;
    const result = E.applyMove(state, moveCells);
    if (!result.ok) {
      busy = false;
      shakeSelection();
      return;
    }

    selected = [];
    renderBoard(result.placedBoard);
    const clearedKeys = new Set((result.clearedSquares || []).map(([r, c]) => r + "," + c));
    moveCells.forEach(([r, c]) => {
      const node = cellEl(r, c);
      if (clearedKeys.has(r + "," + c)) {
        node.classList.add("pop");
        return;
      }
      node.classList.add("filled", "placed");
      node.style.background =
        "linear-gradient(180deg, rgba(255,255,255,0.28), " + playedColor + " 46%, rgba(0,0,0,0.18))";
    });
    floatScore("+" + result.gained, moveCells[0][0], moveCells[0][1]);
    A.clear();
    if (navigator.vibrate) navigator.vibrate(12);
    await wait(220);

    if (result.clearedRows.length) {
      A.row();
      result.clearedRows.forEach((r) => {
        for (let c = 0; c < E.COLS; c++) cellEl(r, c).classList.add("row-flash");
      });
      await wait(280);
    }

    render();
    if (result.clearedRows.length) {
      for (let r = 0; r < E.ROWS; r++) {
        for (let c = 0; c < E.COLS; c++) {
          const node = cellEl(r, c);
          if (state.board[r][c].filled) node.classList.add("drop");
        }
      }
      await wait(220);
    }
    result.spawnedDots.forEach(([r, c]) => {
      const node = cellEl(r, c);
      if (node) node.classList.add("spawn");
    });
    if (result.leveledUp) {
      const dots = E.dotsForLevel(state.level);
      if (dots === 1) showToast("A green dot appeared");
      else if (dots > 1) showToast("Level " + state.level);
    }
    if (E.dotStrengthForScore(state.score) === 2 && E.dotStrengthForScore(state.score - result.gained) === 1) {
      showToast("Two green dots");
    }
    await wait(180);
    busy = false;
    renderHud();
    save();

    if (state.gameOver) {
      A.over();
      setBest(state.score);
      showGameOver();
    }
  }

  function showOverlay(html) {
    els.overlay.innerHTML = html;
    els.overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    els.overlay.classList.add("hidden");
    els.overlay.innerHTML = "";
  }

  function helpPanel() {
    showOverlay(`
      <div class="panel">
        <h2>How to play</h2>
        <ul>
          <li>The field starts empty.</li>
          <li>Look at the figure at the top.</li>
          <li>Draw that shape on empty cells. Any rotation counts.</li>
          <li>Drag across cells or tap them one by one to place the figure.</li>
          <li>Fill a whole row to clear it. Every cell above that row shifts down.</li>
          <li>After a few levels a green dot appears in the new row at the top. Draw a figure over it: the dot disappears and that square clears out.</li>
          <li>After you score 2500, newly spawned dots have two dots. Draw over that square twice to clear it.</li>
          <li>Undo takes back your last move. There is no timer.</li>
        </ul>
        <div class="overlay-actions" style="margin:0 auto">
          <button class="primary" data-close>Got it</button>
        </div>
      </div>
    `);
  }

  function showMenu() {
    showOverlay(`
      <div class="panel">
        <h2>Menu</h2>
        <p>Best score: ${Math.max(bestScore(), state ? state.score : 0)}</p>
        <div class="overlay-actions" style="margin:12px auto 0">
          <button class="primary" data-resume>Resume</button>
          <button data-new>New game</button>
          <button class="ghost" data-title>Title screen</button>
          ${deferredInstall ? '<button class="ghost" data-install>Install app</button>' : ""}
        </div>
      </div>
    `);
  }

  function showGameOver() {
    showOverlay(`
      <div class="panel">
        <h2>No moves left</h2>
        <p>Score ${state.score}</p>
        <p>Best ${Math.max(bestScore(), state.score)}</p>
        <div class="overlay-actions" style="margin:12px auto 0">
          <button class="primary" data-new>Play again</button>
          <button data-undo-over ${E.canUndo(state) ? "" : "disabled"}>Undo last move</button>
          <button class="ghost" data-title>Title screen</button>
        </div>
      </div>
    `);
  }

  function startGame(resume) {
    A.unlock();
    if (resume) {
      const saved = loadSave();
      state = saved || E.createGame();
    } else {
      state = E.createGame();
    }
    state.best = bestScore();
    selected = [];
    busy = false;
    els.title.classList.add("hidden");
    els.game.classList.remove("hidden");
    hideOverlay();
    buildBoard();
    render();
    save();
    if (!localStorage.getItem(SEEN_HELP_KEY)) {
      localStorage.setItem(SEEN_HELP_KEY, "1");
      helpPanel();
    }
  }

  function goTitle() {
    save();
    hideOverlay();
    els.game.classList.add("hidden");
    els.title.classList.remove("hidden");
    refreshContinue();
  }

  function refreshContinue() {
    const saved = loadSave();
    els.cont.classList.toggle("hidden", !saved || saved.gameOver);
  }

  function decorateLogo() {
    const colors = ["#6d3ad6", "#ef4b22", "#3d92ee", "#f08a1a", "#7cbc2f", "#f0c419"];
    const spots = [
      [18, 8], [48, 0], [78, 14], [108, 4],
      [8, 40], [38, 34], [70, 42], [102, 36], [128, 48],
      [22, 74], [54, 68], [86, 78], [116, 70],
      [40, 108], [72, 112], [100, 104],
    ];
    els.logo.innerHTML = spots
      .map((pos, i) => {
        const color = colors[i % colors.length];
        return `<i style="left:${pos[0]}px;top:${pos[1]}px;background:${color};animation-delay:${(i % 6) * 0.12}s"></i>`;
      })
      .join("");
  }

  function onPointerDown(ev) {
    if (busy || !state || state.gameOver) return;
    const cell = cellFromPoint(ev.clientX, ev.clientY);
    if (!cell) return;
    dragging = true;
    try {
      els.board.setPointerCapture?.(ev.pointerId);
    } catch (err) {
      /* Synthetic or already-released pointers can reject capture. */
    }
    if (selected.length && !isSelected(cell.r, cell.c) && selected.length < 4) {
      addSelection(cell.r, cell.c);
    } else {
      toggleSelection(cell.r, cell.c);
    }
  }

  function onPointerMove(ev) {
    if (!dragging || busy) return;
    const cell = cellFromPoint(ev.clientX, ev.clientY);
    if (!cell) return;
    addSelection(cell.r, cell.c);
  }

  function onPointerUp() {
    dragging = false;
  }

  els.board.addEventListener("pointerdown", onPointerDown);
  els.board.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  els.play.addEventListener("click", () => startGame(false));
  els.cont.addEventListener("click", () => startGame(true));
  els.helpTitle.addEventListener("click", helpPanel);
  els.help.addEventListener("click", helpPanel);
  els.themeTitle.addEventListener("click", toggleTheme);
  els.theme.addEventListener("click", toggleTheme);
  els.menu.addEventListener("click", showMenu);
  els.undo.addEventListener("click", () => {
    if (!state || busy) return;
    if (E.undo(state)) {
      selected = [];
      A.undo();
      render();
      save();
      showToast("Move undone");
    }
  });
  els.sound.addEventListener("click", () => {
    A.setMuted(!A.isMuted());
    localStorage.setItem(MUTE_KEY, A.isMuted() ? "1" : "0");
    renderHud();
  });

  els.overlay.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    if (btn.hasAttribute("data-close") || btn.hasAttribute("data-resume")) hideOverlay();
    if (btn.hasAttribute("data-new")) startGame(false);
    if (btn.hasAttribute("data-title")) goTitle();
    if (btn.hasAttribute("data-undo-over") && state && E.undo(state)) {
      hideOverlay();
      selected = [];
      render();
      save();
    }
    if (btn.hasAttribute("data-install") && deferredInstall) {
      deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
      hideOverlay();
    }
  });

  window.addEventListener("keydown", (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      els.undo.click();
    }
  });

  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredInstall = ev;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  A.setMuted(localStorage.getItem(MUTE_KEY) === "1");
  applyTheme(currentTheme(), false);
  decorateLogo();
  refreshContinue();
})();
