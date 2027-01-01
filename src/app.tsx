import { useCallback, useEffect, useState } from "react";
import { BeatLine, BridgeRhythm } from "./components/beat-line.tsx";
import { Controls } from "./components/controls.tsx";
import { EchoPaths } from "./components/echo-paths.tsx";
import { GameDialog } from "./components/game-dialog.tsx";
import { GameWorld } from "./components/game-world.tsx";
import { Icon } from "./components/icon.tsx";
import { OfflineStatus } from "./components/offline-status.tsx";
import { Journal } from "./components/journal.tsx";
import { LEVELS } from "./game/levels.ts";
import { currentPosition, padAt, restingPads } from "./game/simulation.ts";
import { useGame } from "./game/use-game.ts";
import type { Direction, GameState, Level } from "./game/types.ts";

const DIRECTIONS = new Map<string, Direction>([
  ["ArrowUp", "up"],
  ["w", "up"],
  ["ArrowDown", "down"],
  ["s", "down"],
  ["ArrowLeft", "left"],
  ["a", "left"],
  ["ArrowRight", "right"],
  ["d", "right"],
]);

function guidance(level: Level, state: GameState): string {
  if (state.message) {
    return state.message;
  }

  const destinations = restingPads(level, state);
  const here = padAt(level, currentPosition(state));

  if (destinations.length < level.pads.length && state.echoes.length === level.maxEchoes) {
    return "Some lights still need an echo. Inspect your paths or take back the last echo.";
  }

  if (here && !destinations.includes(here)) {
    return "Here is a good place to rewind. Your echo will hold this light.";
  }

  if (destinations.length === 0) {
    return state.echoes.length ? "Rewind on a light so your echo can hold it." : level.hints[0];
  }

  const authoredGuidance = level.echoGuidance?.[destinations.length] ?? level.echoGuidance?.default;

  if (authoredGuidance) {
    return authoredGuidance;
  }

  if (destinations.length < level.pads.length) {
    return "Another light is waiting. Leave an echo on its pad.";
  }

  return "Your company is complete. Carry the last light to the bell.";
}

export default function App() {
  const {
    state,
    level,
    completed,
    sound,
    storageAvailable,
    act,
    chooseLevel,
    toggleSound,
    resume,
  } = useGame();

  const [panel, setPanel] = useState<"journal" | "echoes" | null>(null);
  const [showHint, setShowHint] = useState(false);
  const chapter = LEVELS.findIndex((room) => room.id === level.id);
  const final = chapter === LEVELS.length - 1;

  const move = useCallback((direction: Direction) => act({ type: "step", direction }), [act]);

  const closePanel = () => {
    setPanel(null);
    setShowHint(false);
    resume();
  };

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      // Repeats can click a newly focused button on Enter or arm it for Space release.
      if (
        event.repeat &&
        (event.key === "Enter" || event.key === " ") &&
        event.target instanceof HTMLButtonElement
      ) {
        event.preventDefault();

        return;
      }

      if (
        panel ||
        document.querySelector("dialog[open]") ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;

      if (!(target instanceof HTMLElement)) {
        return;
      }

      if (target.matches("input, textarea, select, [contenteditable=true]")) {
        return;
      }

      const direction = DIRECTIONS.get(event.key) ?? DIRECTIONS.get(event.key.toLowerCase());

      if (event.repeat) {
        // A held arrow or Space would otherwise scroll the garden out of view.
        if (direction || event.key === " ") {
          event.preventDefault();
        }
      } else if (direction) {
        event.preventDefault();
        move(direction);
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        act({ type: "rewind" });
      } else if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        act({ type: "undo" });
      } else if (event.key === " " && target.tagName !== "BUTTON") {
        event.preventDefault();
        move("wait");
      } else if (event.key === "Escape") {
        event.preventDefault();

        if (state.paused) {
          resume();
        } else {
          act({ type: "pause", value: true });
        }
      }
    };

    window.addEventListener("keydown", keys);

    return () => window.removeEventListener("keydown", keys);
  }, [act, move, panel, state.paused, resume]);
  const position = currentPosition(state);

  return (
    <main className={`game-shell ${state.won ? "morning" : ""}`}>
      <header className="game-header">
        <h1>
          <Icon name="lantern" size={36} />
          Lanternwake
        </h1>
        <div className="chapter-title">
          <span>0{chapter + 1}</span>
          <span className="chapter-divider">/</span>
          <span>{level.title}</span>
        </div>
        <nav aria-label="Game settings">
          <button
            type="button"
            className="icon-button"
            aria-label={sound ? "Mute sound" : "Enable sound"}
            onClick={() => {
              toggleSound().catch(() => {});
            }}
            title={sound ? "Mute sound" : "Enable sound"}
          >
            <Icon name={sound ? "sound" : "mute"} size={23} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Pause game"
            onClick={() => act({ type: "pause", value: true })}
          >
            <Icon name="pause" size={22} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Open journal"
            onClick={() => {
              act({ type: "pause", value: true });
              setPanel("journal");
            }}
          >
            <Icon name="book" size={24} />
          </button>
        </nav>
      </header>
      <GameWorld level={level} state={state} onMove={move} />
      <div className="game-footer">
        <div className="guidance" role="status" aria-live="polite">
          {guidance(level, state)}
        </div>
        <BridgeRhythm level={level} state={state} />
        <BeatLine
          level={level}
          state={state}
          onInspect={() => {
            act({ type: "pause", value: true });
            setPanel("echoes");
          }}
        />
        <Controls level={level} state={state} onAction={act} />
        <OfflineStatus />
        {!storageAvailable && (
          <p className="save-warning">
            This browser cannot save your place. You can still play this visit.
          </p>
        )}
      </div>
      {state.paused && !state.won && !panel && (
        <GameDialog labelId="pause-title" onDismiss={resume}>
          <div className="pause-card">
            <Icon name="lantern" size={40} />
            <h2 id="pause-title">The garden can wait.</h2>
            <p>Your echoes are right where you left them.</p>
            <button type="button" className="resume-button" onClick={resume}>
              Keep wandering
            </button>
          </div>
        </GameDialog>
      )}
      {state.won && (
        <GameDialog labelId="win-title">
          <div className="win-card">
            <span className="win-symbol">☼</span>
            <h2 id="win-title">{final ? "You brought the morning." : "A little more morning."}</h2>
            <p>{level.story}</p>
            <button
              type="button"
              className="resume-button"
              onClick={() => {
                resume();
                chooseLevel(final ? LEVELS[0].id : LEVELS[chapter + 1].id);
              }}
            >
              {final ? "Wander again" : "The next little moment"}
              <Icon name="right" />
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                act({ type: "pause", value: true });
                setPanel("journal");
              }}
            >
              Open the journal
            </button>
          </div>
        </GameDialog>
      )}
      {panel === "echoes" && <EchoPaths level={level} state={state} onClose={closePanel} />}
      {panel === "journal" && (
        <Journal
          level={level}
          completed={completed}
          hint={level.hints[Math.min(restingPads(level, state).length, level.hints.length - 1)]}
          showHint={showHint}
          onHint={() => setShowHint((shown) => !shown)}
          onClose={closePanel}
          onChoose={(id) => {
            chooseLevel(id);
            setPanel(null);
            setShowHint(false);
          }}
        />
      )}
      <div
        className="state-proof"
        data-testid="state"
        data-beat={state.beat}
        data-echoes={state.echoes.length}
        data-level={state.levelId}
        data-x={position.x}
        data-y={position.y}
        data-won={state.won}
        data-paused={state.paused}
        hidden
      />
    </main>
  );
}
