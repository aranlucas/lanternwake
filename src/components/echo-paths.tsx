import { useState } from "react";
import { directionBetween, echoPosition, padAt } from "../game/simulation.ts";
import type { GameState, Level, Point } from "../game/types.ts";
import { BridgeRhythm } from "./beat-line.tsx";
import { GameDialog } from "./game-dialog.tsx";
import { Icon } from "./icon.tsx";

const tileNames = new Map([
  ["p", "Moon bridge"],
  ["S", "Start"],
  ["!", "Bell"],
  [".", "Stone"],
]);

function place(level: Level, point: Point) {
  const tile = level.map[point.y][point.x];
  const name = padAt(level, point)?.name ?? tileNames.get(tile) ?? "Gate";

  return `${name} · column ${point.x}, row ${point.y}`;
}

type EchoPathsProps = {
  level: Level;
  state: GameState;
  onClose: () => void;
};

export function EchoPaths({ level, state, onClose }: EchoPathsProps) {
  const [selected, select] = useState(state.echoes.length - 1);
  const { id, path } = state.echoes[selected];
  const end = path.length - 1;
  const now = echoPosition(path, state.beat);
  const next = echoPosition(path, state.beat + 1);
  const action = state.beat >= end ? "Rest" : directionBetween(now, next);

  return (
    <GameDialog className="journal" labelId="echo-title" onDismiss={onClose}>
      <button
        type="button"
        className="dialog-close icon-button"
        aria-label="Close echo paths"
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
      <h2 id="echo-title">Echo paths</h2>
      <p className="journal-intro">A step or wait plays one beat. Rewind restarts every echo.</p>
      {state.echoes.length > 1 && (
        <div className="echo-picker">
          {state.echoes.map((echo, i) => (
            <button
              type="button"
              key={echo.id}
              aria-pressed={i === selected}
              onClick={() => select(i)}
            >
              Echo {i + 1}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" aria-atomic="true">
        <dl className="echo-timing">
          <dt>Now · beat {state.beat}</dt>
          <dd>{place(level, now)}</dd>
          {state.beat < level.maxBeats ? (
            <>
              <dt>Next · beat {state.beat + 1}</dt>
              <dd>
                {action} · {place(level, next)}
              </dd>
            </>
          ) : (
            <>
              <dt>Next</dt>
              <dd>No beats left</dd>
            </>
          )}
          <dt>Rests from beat {end}</dt>
          <dd>{place(level, path[end])}</dd>
        </dl>
      </div>
      <BridgeRhythm level={level} state={state} />
      <ol className="echo-route" aria-label="Recorded steps by beat">
        {path.slice(1).map((point, i) => {
          const beat = i + 1;
          const direction = directionBetween(path[i], point);

          return (
            <li key={`${id}-${beat}`} aria-current={state.beat === beat ? "step" : undefined}>
              {beat} <Icon name={direction} size={17} />
              {direction}
            </li>
          );
        })}
      </ol>
      <button type="button" className="resume-button" onClick={onClose}>
        Back to the garden
      </button>
    </GameDialog>
  );
}
