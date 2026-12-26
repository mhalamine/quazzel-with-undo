(function (root) {
  const COLS = 8;
  const ROWS = 9;
  const PIECE_IDS = ["I", "O", "T", "S", "Z", "J", "L"];

  const PIECES = {
    I: { color: "#6d3ad6", cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
    O: { color: "#7a3fd0", cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
    T: { color: "#ef4b22", cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
    S: { color: "#f0c419", cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
    Z: { color: "#f08a1a", cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
    J: { color: "#3d92ee", cells: [[0, 0], [1, 0], [1, 1], [1, 2]] },
    L: { color: "#7cbc2f", cells: [[0, 2], [1, 0], [1, 1], [1, 2]] },
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function rotateCells(cells) {
    const rotated = cells.map(([r, c]) => [c, -r]);
    return normalize(rotated);
  }

  function normalize(cells) {
    let minR = Infinity;
    let minC = Infinity;
    for (const [r, c] of cells) {
      if (r < minR) minR = r;
      if (c < minC) minC = c;
    }
    return cells
      .map(([r, c]) => [r - minR, c - minC])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  function cellsEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false;
    }
    return true;
  }

  function uniqueRotations(pieceId) {
    const seen = new Set();
    const out = [];
    let cells = normalize(PIECES[pieceId].cells);
    for (let i = 0; i < 4; i++) {
      const key = cells.map((p) => p.join(",")).join("|");
      if (!seen.has(key)) {
        seen.add(key);
        out.push(cells);
      }
      cells = rotateCells(cells);
    }
    return out;
  }

  const ROTATIONS = {};
  for (const id of PIECE_IDS) ROTATIONS[id] = uniqueRotations(id);

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function emptyBoard() {
    return Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => ({ filled: false, dots: 0 }))
    );
  }

  function levelFromProgress(moves, rowsCleared) {
    return 1 + Math.floor(moves / 8) + Math.floor(rowsCleared / 3);
  }

  function dotsForLevel(level) {
    if (level >= 9) return 4;
    if (level >= 7) return 3;
    if (level >= 5) return 2;
    if (level >= 3) return 1;
    return 0;
  }

  function dotStrengthForScore(score) {
    return score >= 2500 ? 2 : 1;
  }

  function cellDots(cell) {
    if (!cell) return 0;
    if (typeof cell.dots === "number") return cell.dots;
    return cell.dot ? 1 : 0;
  }

  function findPlacements(board, pieceId) {
    const matches = [];
    const seen = new Set();
    for (const shape of ROTATIONS[pieceId]) {
      const maxR = Math.max(...shape.map((p) => p[0]));
      const maxC = Math.max(...shape.map((p) => p[1]));
      for (let r = 0; r <= ROWS - 1 - maxR; r++) {
        for (let c = 0; c <= COLS - 1 - maxC; c++) {
          const cells = shape.map(([dr, dc]) => [r + dr, c + dc]);
          if (cells.every(([rr, cc]) => !board[rr][cc].filled)) {
            const key = cells
              .map(([rr, cc]) => rr + "," + cc)
              .sort()
              .join("|");
            if (!seen.has(key)) {
              seen.add(key);
              matches.push(cells);
            }
          }
        }
      }
    }
    return matches;
  }

  function selectionMatches(pieceId, cells) {
    if (!cells || cells.length !== 4) return false;
    return ROTATIONS[pieceId].some((shape) => cellsEqual(shape, normalize(cells)));
  }

  function createBag(rand) {
    return shuffle(PIECE_IDS, rand);
  }

  function takeFromBag(state) {
    if (!state.bag.length) state.bag = createBag(state.rand);
    return state.bag.pop();
  }

  function countDots(board) {
    let n = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) if (cellDots(board[r][c]) > 0) n++;
    }
    return n;
  }

  function syncDots(state, newRowCount) {
    const want = dotsForLevel(state.level);
    const strength = dotStrengthForScore(state.score);
    if (strength === 2) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (cellDots(state.board[r][c]) === 1 && !state.board[r][c].hitOnce) {
            state.board[r][c].dots = 2;
          }
        }
      }
    } else {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (cellDots(state.board[r][c]) > 1) state.board[r][c].dots = 1;
        }
      }
    }
    let have = countDots(state.board);
    if (have > want) {
      const dotted = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (cellDots(state.board[r][c]) > 0) dotted.push([r, c]);
        }
      }
      for (const [r, c] of shuffle(dotted, state.rand).slice(0, have - want)) {
        state.board[r][c].dots = 0;
        state.board[r][c].hitOnce = false;
      }
      have = want;
    }
    if (have < want && newRowCount > 0) {
      const empties = [];
      for (let r = 0; r < newRowCount; r++) {
        for (let c = 0; c < COLS; c++) {
          if (!state.board[r][c].filled && cellDots(state.board[r][c]) === 0) empties.push([r, c]);
        }
      }
      for (const [r, c] of shuffle(empties, state.rand).slice(0, want - have)) {
        state.board[r][c].dots = strength;
        state.board[r][c].hitOnce = false;
      }
    }
  }

  function snapshot(state) {
    return {
      board: clone(state.board),
      current: state.current,
      next: state.next,
      bag: state.bag.slice(),
      score: state.score,
      rowsCleared: state.rowsCleared,
      level: state.level,
      combo: state.combo,
      moves: state.moves,
      gameOver: state.gameOver,
      rngState: state.rngState,
    };
  }

  function restore(state, snap) {
    state.board = clone(snap.board);
    state.current = snap.current;
    state.next = snap.next;
    state.bag = snap.bag.slice();
    state.score = snap.score;
    state.rowsCleared = snap.rowsCleared;
    state.level = snap.level;
    state.combo = snap.combo;
    state.moves = snap.moves;
    state.gameOver = snap.gameOver;
    state.rngState = snap.rngState;
    state.rand = mulberry32(state.rngState);
  }

  function createGame(seed) {
    const rngState = (seed == null ? (Date.now() ^ (Math.random() * 1e9)) : seed) >>> 0;
    const state = {
      seed: rngState,
      rngState,
      rand: mulberry32(rngState),
      board: emptyBoard(),
      bag: [],
      current: null,
      next: null,
      score: 0,
      rowsCleared: 0,
      level: 1,
      combo: 0,
      moves: 0,
      gameOver: false,
      history: [],
    };
    state.bag = createBag(state.rand);
    state.current = takeFromBag(state);
    state.next = takeFromBag(state);
    state.rngState = Math.floor(state.rand() * 1e9) >>> 0;
    state.rand = mulberry32(state.rngState);
    return state;
  }

  function dottedCells(board) {
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) if (cellDots(board[r][c]) > 0) cells.push([r, c]);
    }
    return cells;
  }

  function clearFullRows(board) {
    const kept = [];
    const cleared = [];
    for (let r = 0; r < ROWS; r++) {
      if (board[r].every((cell) => cell.filled)) cleared.push(r);
      else kept.push(board[r]);
    }
    while (kept.length < ROWS) {
      kept.unshift(Array.from({ length: COLS }, () => ({ filled: false, dots: 0 })));
    }
    return { board: kept, cleared };
  }

  function applyMove(state, cells) {
    if (state.gameOver) return { ok: false, reason: "over" };
    if (!selectionMatches(state.current, cells)) return { ok: false, reason: "shape" };
    if (!cells.every(([r, c]) => state.board[r] && state.board[r][c] && !state.board[r][c].filled)) {
      return { ok: false, reason: "blocked" };
    }

    state.history.push(snapshot(state));
    if (state.history.length > 120) state.history.shift();

    const clearedDots = [];
    const clearedSquares = [];
    for (const [r, c] of cells) {
      const cell = state.board[r][c];
      const dots = cellDots(cell);
      if (dots > 0) {
        cell.dots = dots - 1;
        cell.filled = false;
        cell.hitOnce = true;
        clearedDots.push([r, c]);
        clearedSquares.push([r, c]);
      } else {
        cell.filled = true;
        cell.dots = 0;
      }
    }
    const placedBoard = clone(state.board);

    let gained = 10 + clearedDots.length * 20;
    const rowResult = clearFullRows(state.board);
    state.board = rowResult.board;
    const clearedRows = rowResult.cleared;

    if (clearedRows.length) {
      state.combo += 1;
      state.rowsCleared += clearedRows.length;
      gained += clearedRows.length * 70 + (state.combo > 1 ? state.combo * 20 : 0);
    } else {
      state.combo = 0;
    }

    state.score += gained;
    state.moves += 1;
    const prevLevel = state.level;
    state.level = levelFromProgress(state.moves, state.rowsCleared);
    state.current = state.next;
    state.next = takeFromBag(state);
    const dotsBefore = dottedCells(state.board);
    syncDots(state, clearedRows.length);
    const spawnedDots = dottedCells(state.board).filter(
      ([r, c]) => !dotsBefore.some(([rr, cc]) => rr === r && cc === c)
    );

    if (!findPlacements(state.board, state.current).length) {
      state.gameOver = true;
    }

    state.rngState = Math.floor(state.rand() * 1e9) >>> 0;
    state.rand = mulberry32(state.rngState);

    return {
      ok: true,
      gained,
      placed: cells.slice(),
      placedBoard,
      clearedDots,
      clearedSquares,
      clearedRows,
      spawnedDots,
      gameOver: state.gameOver,
      level: state.level,
      leveledUp: state.level > prevLevel,
    };
  }

  function undo(state) {
    if (!state.history.length) return false;
    restore(state, state.history.pop());
    return true;
  }

  function canUndo(state) {
    return state.history.length > 0;
  }

  function serialize(state) {
    return {
      version: 3,
      seed: state.seed,
      rngState: state.rngState,
      board: state.board,
      bag: state.bag,
      current: state.current,
      next: state.next,
      score: state.score,
      rowsCleared: state.rowsCleared,
      level: state.level,
      combo: state.combo,
      moves: state.moves,
      gameOver: state.gameOver,
      history: state.history,
    };
  }

  function deserialize(data) {
    if (!data || (data.version !== 2 && data.version !== 3) || !data.board) return null;
    const migrateBoard = (board) => {
      for (const row of board) {
        for (const cell of row) {
          if (typeof cell.dots !== "number") cell.dots = cell.dot ? 1 : 0;
        }
      }
    };
    migrateBoard(data.board);
    for (const snap of data.history || []) {
      if (snap.board) migrateBoard(snap.board);
    }
    return {
      seed: data.seed,
      rngState: data.rngState,
      rand: mulberry32(data.rngState || 1),
      board: data.board,
      bag: data.bag || [],
      current: data.current,
      next: data.next,
      score: data.score || 0,
      rowsCleared: data.rowsCleared || 0,
      level: data.level || 1,
      combo: data.combo || 0,
      moves: data.moves || 0,
      gameOver: !!data.gameOver,
      history: data.history || [],
    };
  }

  root.QuazzleEngine = {
    COLS,
    ROWS,
    PIECES,
    PIECE_IDS,
    ROTATIONS,
    createGame,
    applyMove,
    undo,
    canUndo,
    findPlacements,
    selectionMatches,
    serialize,
    deserialize,
    levelFromProgress,
    dotsForLevel,
    dotStrengthForScore,
    normalize,
  };
})(typeof window !== "undefined" ? window : globalThis);
