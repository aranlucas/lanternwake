import { test } from "vitest";
import assert from "node:assert/strict";
import { LEVELS } from "@/game/levels.ts";
import {
  activePads,
  bridgeOpen,
  currentPosition,
  initialState,
  transition,
} from "@/game/simulation.ts";
import { parseSave } from "@/game/storage.ts";
import type { Direction, GameState, Level } from "@/game/types.ts";

function play(level: Level, paths: Direction[][]): GameState {
  let state = initialState(level);

  for (const [index, path] of paths.entries()) {
    for (const direction of path) {
      const previous = state.beat;
      state = transition(level, state, { type: "step", direction });
      assert.equal(
        state.beat,
        previous + 1,
        `Blocked solution: ${level.id} loop ${index} ${direction}: ${state.message}`,
      );
    }

    if (index < paths.length - 1) {
      state = transition(level, state, { type: "rewind" });
    }
  }

  return state;
}

test.each(LEVELS)("$title: authored solution cooperates with all required echoes", (level) => {
  const state = play(level, level.solutions);
  assert.equal(state.won, true);
  assert.deepEqual(currentPosition(state), level.goal);
  assert.equal(activePads(level, state).length, level.pads.length);
  assert.equal(state.echoes.length, level.solutions.length - 1);

  const saved = parseSave(
    JSON.stringify({
      version: 1,
      state,
      completed: [level.id],
      sound: false,
    }),
  );

  assert.ok(saved, "Winning state must round-trip through validated local persistence");
  assert.equal(saved.state.won, true);
});

test("empty ground and a gate without an echo block movement without spending a beat", () => {
  const level = LEVELS[0];
  const start = initialState(level);
  const emptyGround = transition(level, start, { type: "step", direction: "left" });
  assert.equal(emptyGround.beat, 0);
  assert.deepEqual(currentPosition(emptyGround), level.spawn);

  const pad = play(level, [["right", "right"]]);
  const gate = transition(level, pad, { type: "step", direction: "right" });

  assert.equal(gate.beat, 2);
  assert.deepEqual(currentPosition(gate), { x: 3, y: 3 });
});

test("moon bridge refuses sleeping-beat crossing without advancing time", () => {
  const level = LEVELS[2];
  let state = play(level, [level.solutions[0]]);
  state = transition(level, state, { type: "rewind" });

  for (const direction of ["right", "right", "right", "right"] as const) {
    state = transition(level, state, { type: "step", direction });
  }

  const blocked = transition(level, state, { type: "step", direction: "up" });
  assert.equal(blocked.beat, 4);
  assert.match(blocked.message, /bridge sleeps/);
  state = transition(level, blocked, { type: "step", direction: "wait" });
  state = transition(level, state, { type: "step", direction: "up" });
  assert.equal(state.beat, 6);
  assert.equal(currentPosition(state).y, 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(bridgeOpen), [
    false,
    false,
    true,
    true,
    false,
    false,
    true,
    true,
  ]);
});

test("pause freezes movement/rewinds; restart clears echoes; undo restores synchronized beat", () => {
  const level = LEVELS[0];
  let state = play(level, [level.solutions[0]]);
  const paused = transition(level, state, { type: "pause", value: true });
  const pausedMove = transition(level, paused, { type: "step", direction: "left" });
  assert.equal(pausedMove.beat, 2);
  assert.deepEqual(currentPosition(pausedMove), { x: 3, y: 3 });
  assert.equal(transition(level, paused, { type: "rewind" }).echoes.length, 0);
  state = transition(level, paused, { type: "pause", value: false });
  const rewound = transition(level, state, { type: "rewind" });
  const moved = transition(level, rewound, { type: "step", direction: "right" });
  const undone = transition(level, moved, { type: "undo" });
  assert.equal(undone.beat, 0);
  assert.deepEqual(undone.path, [level.spawn]);
  const takenBack = transition(level, undone, { type: "undo-echo" });
  assert.deepEqual(takenBack.path, state.path);
  assert.equal(takenBack.echoes.length, 0);
  const pausedWithEcho = transition(level, moved, { type: "pause", value: true });
  const restarted = transition(level, pausedWithEcho, { type: "restart" });
  assert.equal(restarted.beat, 0);
  assert.deepEqual(restarted.path, [level.spawn]);
  assert.equal(restarted.echoes.length, 0);
  assert.equal(restarted.paused, false);
});

test("empty echoes and the fourth echo are refused; full beat budget remains undoable", () => {
  const level = LEVELS[0];
  let state = initialState(level);
  assert.equal(transition(level, state, { type: "undo" }).beat, 0);
  assert.equal(transition(level, state, { type: "rewind" }).echoes.length, 0);

  for (let i = 0; i < 3; i++) {
    state = transition(level, state, { type: "step", direction: "right" });
    state = transition(level, state, { type: "rewind" });
  }

  for (let i = 0; i < 16; i++) {
    state = transition(level, state, { type: "step", direction: "wait" });
  }

  assert.equal(transition(level, state, { type: "rewind" }).echoes.length, 3);
  assert.equal(transition(level, state, { type: "step", direction: "wait" }).beat, 16);
  assert.equal(transition(level, state, { type: "undo" }).beat, 15);
});

const make = (replacement: GameState) =>
  JSON.stringify({ version: 1, state: replacement, completed: [] });

test("save validation rejects malformed, teleporting, stale-version, forged and oversized states", () => {
  const state = initialState(LEVELS[0]);
  const validSave = make(state);

  assert.equal(parseSave("not json"), null);
  assert.ok(parseSave(validSave));
  assert.equal(parseSave(validSave.padEnd(40_001)), null);
  assert.equal(parseSave(JSON.stringify({ version: 2, state })), null);
  assert.equal(parseSave(make({ ...state, levelId: "missing" })), null);
  assert.equal(parseSave(make({ ...state, won: true })), null);
  assert.equal(parseSave(make({ ...state, path: [state.path[0], { x: 7, y: 3 }], beat: 1 })), null);
  assert.equal(
    parseSave(
      make({
        ...state,
        echoes: [{ id: 1, path: [state.path[0], { x: 9, y: 9 }] }],
      }),
    ),
    null,
  );
});

test("save boundary preserves filtering and rejects malformed coordinates without coercion", () => {
  const state = initialState(LEVELS[0]);

  const save = (replacement: GameState) =>
    JSON.stringify({
      version: 1,
      state: replacement,
      completed: [null, 1, state.levelId, state.levelId, "missing"],
      sound: "true",
    });

  const parsed = parseSave(save(state));
  assert.ok(parsed);
  assert.deepEqual(parsed.completed, [state.levelId]);
  assert.equal(parsed.sound, false);
  assert.equal(parseSave(save(state).replace('"x":1', '"x":"1"')), null);
  assert.equal(parseSave(save(state).replace('"x":1', '"x":1.5')), null);
});
