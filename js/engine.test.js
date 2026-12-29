const assert = require("assert");
require("./engine.js");
const E = globalThis.QuazzleEngine;

function emptyCount(board) {
  return board.flat().filter((cell) => !cell.filled).length;
}

function testStartEmpty() {
  const game = E.createGame(1);
  assert.strictEqual(emptyCount(game.board), 72);
  assert.strictEqual(game.level, 1);
  assert.strictEqual(E.dotsForLevel(1), 0);
  assert.strictEqual(E.dotsForLevel(3), 1);
  assert.strictEqual(E.dotsForLevel(5), 2);
  assert.strictEqual(E.dotStrengthForScore(0), 1);
  assert.strictEqual(E.dotStrengthForScore(2499), 1);
  assert.strictEqual(E.dotStrengthForScore(2500), 2);
}

function testTwoDotsWaitForScore() {
  const game = E.createGame(8);
  game.moves = 32;
  game.rowsCleared = 6;
  game.level = 5;
  game.score = 2400;
  game.board[2][2].dots = 1;
  game.board[3][3].dots = 2;
  game.board[3][4].dots = 1;
  game.board[3][4].hitOnce = true;
  game.current = "O";
  const before = E.applyMove(game, [[4, 4], [4, 5], [5, 4], [5, 5]]);
  assert.ok(before.ok);
  assert.ok(game.score < 2500);
  assert.strictEqual(game.board[2][2].dots, 1);
  assert.strictEqual(game.board[3][3].dots, 2);
  assert.strictEqual(game.board[3][4].dots, 1);

  game.score = 2496;
  game.current = "O";
  const after = E.applyMove(game, [[6, 0], [6, 1], [7, 0], [7, 1]]);
  assert.ok(after.ok);
  assert.ok(game.score >= 2500);
  assert.strictEqual(game.board[2][2].dots, 1);
  assert.strictEqual(game.board[3][3].dots, 2);
  assert.strictEqual(game.board[3][4].dots, 1);
}

function testNewDotsDoubleAfter2500() {
  const game = E.createGame(11);
  game.moves = 32;
  game.rowsCleared = 6;
  game.level = 5;
  game.score = 2500;
  game.board[2][2].dots = 1;
  game.board[3][3].dots = 2;
  game.current = "I";
  for (let c = 0; c < 4; c++) game.board[8][c].filled = true;
  const cleared = E.applyMove(game, [[8, 4], [8, 5], [8, 6], [8, 7]]);
  assert.ok(cleared.ok);
  assert.deepStrictEqual(cleared.clearedRows, [8]);
  assert.ok(game.score >= 2500);
  assert.strictEqual(game.board[3][2].dots, 1);
  assert.strictEqual(game.board[4][3].dots, 2);
  const spawned = [];
  game.board[0].forEach((cell, c) => {
    if (cell.dots > 0) spawned.push(c);
  });
  assert.ok(spawned.length >= 1);
  assert.ok(spawned.every((c) => game.board[0][c].dots === 2));
}

function testDotsOnlyOnNewTopRow() {
  const game = E.createGame(9);
  game.moves = 16;
  game.level = 3;
  game.current = "I";
  game.board[5][1].filled = true;
  for (let c = 0; c < 4; c++) game.board[8][c].filled = true;
  const noClear = E.applyMove(game, [[3, 0], [3, 1], [3, 2], [3, 3]]);
  assert.ok(noClear.ok);
  assert.strictEqual(noClear.clearedRows.length, 0);
  assert.ok(game.board.flat().every((cell) => !(cell.dots > 0)));

  game.current = "I";
  const cleared = E.applyMove(game, [[8, 4], [8, 5], [8, 6], [8, 7]]);
  assert.ok(cleared.ok);
  assert.deepStrictEqual(cleared.clearedRows, [8]);
  const dotted = [];
  game.board.forEach((row, r) => row.forEach((cell, c) => {
    if (cell.dots > 0) dotted.push([r, c]);
  }));
  assert.ok(dotted.length >= 1);
  assert.ok(dotted.every(([r]) => r === 0));
  assert.ok(dotted.every(([r, c]) => game.board[r][c].dots === 1));
  assert.ok(game.board[6][1].filled);
}

function testPlaceAndUndo() {
  const game = E.createGame(2);
  const spots = E.findPlacements(game.board, game.current);
  assert.ok(spots.length > 0);
  const result = E.applyMove(game, spots[0]);
  assert.ok(result.ok);
  assert.strictEqual(emptyCount(game.board), 68);
  assert.strictEqual(game.score, 4);
  assert.ok(E.undo(game));
  assert.strictEqual(emptyCount(game.board), 72);
  assert.strictEqual(game.score, 0);
}

function testDotClear() {
  const game = E.createGame(3);
  game.moves = 16;
  game.level = 3;
  game.board[4][4].dots = 1;
  const spots = E.findPlacements(game.board, game.current).filter((cells) =>
    cells.some(([r, c]) => r === 4 && c === 4)
  );
  assert.ok(spots.length > 0);
  const move = spots[0];
  const result = E.applyMove(game, move);
  assert.ok(result.ok);
  assert.ok(result.clearedDots.some(([r, c]) => r === 4 && c === 4));
  assert.ok(result.clearedSquares.some(([r, c]) => r === 4 && c === 4));
  assert.strictEqual(game.board[4][4].filled, false);
  assert.strictEqual(game.board[4][4].dots, 0);
  for (const [r, c] of move) {
    if (r === 4 && c === 4) continue;
    assert.strictEqual(game.board[r][c].filled, true);
  }
}

function testDoubleDot() {
  const game = E.createGame(5);
  game.moves = 32;
  game.rowsCleared = 6;
  game.level = 5;
  game.board[3][3].dots = 2;
  game.current = "O";
  const first = E.applyMove(game, [[3, 3], [3, 4], [4, 3], [4, 4]]);
  assert.ok(first.ok);
  assert.strictEqual(game.board[3][3].filled, false);
  assert.strictEqual(game.board[3][3].dots, 1);
  assert.strictEqual(game.board[3][4].filled, true);

  game.current = "I";
  const second = E.applyMove(game, [[3, 0], [3, 1], [3, 2], [3, 3]]);
  assert.ok(second.ok);
  assert.strictEqual(game.board[3][3].filled, false);
  assert.strictEqual(game.board[3][3].dots, 0);
}

function testRowClear() {
  const game = E.createGame(4);
  game.current = "I";
  game.board[6][2].filled = true;
  game.board[7][5].filled = true;
  for (let c = 0; c < 4; c++) game.board[8][c].filled = true;
  const result = E.applyMove(game, [[8, 4], [8, 5], [8, 6], [8, 7]]);
  assert.ok(result.ok);
  assert.deepStrictEqual(result.clearedRows, [8]);
  assert.strictEqual(result.gained, 74);
  assert.strictEqual(game.score, 74);
  assert.ok(game.board[0].every((cell) => !cell.filled));
  assert.ok(game.board[7][2].filled);
  assert.ok(game.board[8][5].filled);
  assert.ok(!game.board[6][2].filled);
  assert.ok(!game.board[7][5].filled);
}

function fillRowsExceptLastCol(game, rows) {
  for (const r of rows) {
    for (let c = 0; c < 7; c++) game.board[r][c].filled = true;
  }
}

function testTwoAndThreeRowScoring() {
  const two = E.createGame(6);
  two.current = "I";
  fillRowsExceptLastCol(two, [7, 8]);
  const twoClear = E.applyMove(two, [[7, 7], [8, 7], [6, 7], [5, 7]]);
  assert.ok(twoClear.ok);
  assert.strictEqual(twoClear.clearedRows.length, 2);
  assert.strictEqual(twoClear.gained, 144);
  assert.strictEqual(two.score, 144);

  const three = E.createGame(7);
  three.current = "I";
  fillRowsExceptLastCol(three, [6, 7, 8]);
  const threeClear = E.applyMove(three, [[5, 7], [6, 7], [7, 7], [8, 7]]);
  assert.ok(threeClear.ok);
  assert.strictEqual(threeClear.clearedRows.length, 3);
  assert.strictEqual(threeClear.gained, 214);
  assert.strictEqual(three.score, 214);
}

function testFourRowClearAwards180() {
  assert.strictEqual(E.rowClearPoints(1), 70);
  assert.strictEqual(E.rowClearPoints(2), 140);
  assert.strictEqual(E.rowClearPoints(3), 210);
  assert.strictEqual(E.rowClearPoints(4), 180);

  const game = E.createGame(12);
  game.current = "I";
  fillRowsExceptLastCol(game, [5, 6, 7, 8]);
  const result = E.applyMove(game, [[5, 7], [6, 7], [7, 7], [8, 7]]);
  assert.ok(result.ok);
  assert.strictEqual(result.clearedRows.length, 4);
  assert.deepStrictEqual(result.clearedRows, [5, 6, 7, 8]);
  assert.strictEqual(E.rowClearPoints(result.clearedRows.length), 180);
  assert.strictEqual(result.gained, 184);
  assert.strictEqual(game.score, 184);
}

testStartEmpty();
testPlaceAndUndo();
testDotClear();
testDoubleDot();
testTwoDotsWaitForScore();
testNewDotsDoubleAfter2500();
testDotsOnlyOnNewTopRow();
testRowClear();
testTwoAndThreeRowScoring();
testFourRowClearAwards180();
console.log("engine tests passed");
