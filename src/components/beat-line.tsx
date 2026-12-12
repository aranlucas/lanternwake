import { activePads, bridgeOpen } from "../game/simulation.ts";
import type { GameState, Level } from "../game/types.ts";

type BeatProps = { level: Level; state: GameState };

export function BridgeRhythm({ level, state }: BeatProps) {
  if (!level.map.some((row) => row.includes("p"))) {
    return null;
  }

  const next = state.beat + 1;

  return (
    <p className="bridge-rhythm">
      Moon bridge <span>{bridgeOpen(state.beat) ? "awake" : "asleep"}</span> now ·{" "}
      {next <= level.maxBeats
        ? `Entry ${bridgeOpen(next) ? "open" : "closed"} on beat ${next}`
        : "No beats left"}
    </p>
  );
}

type BeatLineProps = BeatProps & { onInspect: () => void };

export function BeatLine({ level, state, onInspect }: BeatLineProps) {
  const pads = new Set(activePads(level, state));

  return (
    <div className="beat-line">
      <div className="beats" aria-hidden="true">
        {Array.from({ length: level.maxBeats }, (_, i) => (
          <span key={i} className={i < state.beat ? "beat lit" : "beat"} />
        ))}
      </div>
      <div className="beat-caption">
        <span data-testid="beat">
          Beat {String(state.beat).padStart(2, "0")} / {level.maxBeats}
        </span>
        {state.echoes.length === 0 ? (
          <span className="echo-caption" data-testid="echo-count">
            No echoes yet
          </span>
        ) : (
          <button type="button" className="echo-caption" aria-haspopup="dialog" onClick={onInspect}>
            <span data-testid="echo-count">
              {state.echoes.length} {state.echoes.length === 1 ? "echo" : "echoes"} beside you
            </span>
            <span>Inspect</span>
          </button>
        )}
        <span
          className="pad-caption"
          role="img"
          aria-label={`${pads.size} of ${level.pads.length} lights held`}
        >
          {level.pads.map((pad) => (
            <span className={pads.has(pad.id) ? "held" : ""} key={pad.id} title={pad.name}>
              {pad.id === "a" ? "☾" : pad.id === "b" ? "✧" : "☼"}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
