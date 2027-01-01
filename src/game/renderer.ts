import { AUTO, Core, Game, Renderer, Scale, Scene } from "phaser";
import type { GameObjects, Input } from "phaser";
import atlas from "../assets/atlas.png";
import garden from "../assets/garden.png";
import {
  activePads,
  bridgeOpen,
  currentPosition,
  directionBetween,
  echoPosition,
  gateOpen,
  padAt,
  samePoint,
} from "./simulation.ts";
import type { Direction, GameState, Level, Point } from "./types.ts";

const WIDTH = 1536;

const HEIGHT = 1024;

const tilePoint = (p: Point) => ({ x: 265 + p.x * 110, y: 195 + p.y * 90 });

const cellAt = (x: number, y: number): Point => ({
  x: Math.round((x - 265) / 110),
  y: Math.round((y - 195) / 90),
});

const TINTS = [0xc8a7ff, 0x8ce3e1, 0xffd4ab];

// Phaser makes new sprites clickable at the start of the tick after they are added.
const SETTLING_FRAMES = 2;

type PadSprite = { id: string; frame: number; stone: GameObjects.Image };

export class GardenScene extends Scene {
  private world: GameObjects.Container | null = null;
  private actors: GameObjects.Image[] = [];
  private board: ReturnType<GardenScene["buildBoard"]> | null = null;
  private level: Level;
  private state: GameState;
  private reducedMotion: boolean;
  private onMove: (direction: Direction) => void;
  private onReady: () => void;
  private framesLeft = SETTLING_FRAMES;
  constructor(
    level: Level,
    state: GameState,
    onMove: (direction: Direction) => void,
    reducedMotion: boolean,
    onReady: () => void,
  ) {
    super("garden");
    this.level = level;
    this.state = state;
    this.onMove = onMove;
    this.reducedMotion = reducedMotion;
    this.onReady = onReady;
  }
  preload(): void {
    this.load.image("garden", garden);
    this.load.image("atlas", atlas);
  }
  create(): void {
    this.add.image(WIDTH / 2, HEIGHT / 2, "garden").setDisplaySize(WIDTH, HEIGHT);
    // Frame extraction uses the atlas directly; source raster files are unmodified.
    const source = this.textures.get("atlas").getSourceImage();

    const cellWidth = Math.floor(source.width / 4);
    const cellHeight = Math.floor(source.height / 3);

    for (let frame = 0; frame < 12; frame++) {
      this.textures
        .get("atlas")
        .add(
          String(frame),
          0,
          (frame % 4) * cellWidth,
          Math.floor(frame / 4) * cellHeight,
          cellWidth,
          cellHeight,
        );
    }

    this.world = this.add.container(0, 0);
    this.render(this.level, this.state, true);
    this.sleepWhenIdle();
    this.onReady();
  }
  // The board only changes on input, so stop Phaser's loop between moves.
  private sleepWhenIdle(): void {
    const { game, scale } = this;

    game.events.on(Core.Events.POST_RENDER, () => {
      this.framesLeft -= 1;

      if (this.framesLeft <= 0 && this.tweens.getTweens().length === 0) {
        game.loop.sleep();
      }
    });
    game.events.on(Core.Events.VISIBLE, () => this.wake());
    game.renderer.on(Renderer.Events.RESTORE_WEBGL, () => this.wake());

    // Phaser polls for layout changes inside the loop; a sleeping loop needs to be told.
    const parent: unknown = scale.parent;

    if (!(parent instanceof HTMLElement)) {
      throw new TypeError("Missing garden host");
    }

    const resize = new ResizeObserver(() => {
      scale.dirty = true;
      this.wake();
    });

    const updateBounds = () => scale.updateBounds();

    resize.observe(parent);
    parent.addEventListener("pointerdown", updateBounds, { capture: true });
    game.events.once(Core.Events.DESTROY, () => {
      resize.disconnect();
      parent.removeEventListener("pointerdown", updateBounds, { capture: true });
    });
  }
  private wake(): void {
    this.framesLeft = SETTLING_FRAMES;
    this.game.loop.wake();
  }
  private image(point: Point, frame: number, size = 172): GameObjects.Image {
    const p = tilePoint(point);

    const image = this.add
      .image(p.x, p.y, "atlas", String(frame))
      .setDisplaySize(size, size * 0.889);

    if (!this.world) {
      throw new Error("Garden scene is not ready");
    }

    this.world.add(image);

    return image;
  }
  private buildBoard(level: Level) {
    const pads: PadSprite[] = [];
    const bridges: GameObjects.Image[] = [];

    for (const [y, row] of level.map.entries()) {
      for (const [x, tile] of row.split("").entries()) {
        if (tile === "_") {
          continue;
        }

        const pad = padAt(level, { x, y });

        const baseFrame = pad ? (pad.id === "a" ? 2 : pad.id === "b" ? 8 : 10) : 1;

        const stone = this.image({ x, y }, baseFrame);

        if (pad) {
          pads.push({ id: pad.id, frame: baseFrame, stone });
        }

        if (tile === "p") {
          bridges.push(stone.setTint(0xadebfa));
        }

        stone
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", (pointer: Input.Pointer) => {
            // Stone images overlap, so the topmost one can belong to a neighbor of the pressed cell.
            const cell = cellAt(pointer.worldX, pointer.worldY);
            const target = (level.map[cell.y]?.[cell.x] ?? "_") === "_" ? { x, y } : cell;
            const player = currentPosition(this.state);

            if (Math.abs(target.x - player.x) + Math.abs(target.y - player.y) === 1) {
              this.onMove(directionBetween(player, target));
            }
          });
      }
    }

    const gates = level.gates.map((gate) => ({
      gate,
      image: this.image(gate, 4, 210).setDepth(100 + gate.y),
    }));

    const ring = this.image(level.goal, 6, 216).setDepth(110);

    return { pads, bridges, gates, ring };
  }
  render(level: Level, state: GameState, instant = false): void {
    const wasWon = this.state.won;
    const changedLevel = level.id !== this.level.id;
    this.level = level;
    this.state = state;

    if (!this.world) {
      return;
    }

    if (!this.game.loop.running) {
      // Drop the time spent asleep, or the next tween would jump to its end.
      this.tweens.tick();
    }

    if (wasWon && this.board) {
      this.tweens.killTweensOf(this.board.ring);
      this.board.ring.setAlpha(1);
    }

    if (changedLevel || !this.board) {
      this.world.removeAll(true);
      this.board = this.buildBoard(level);
    }

    const { pads, bridges, gates, ring } = this.board;
    const lit = activePads(level, state);

    for (const { id, frame, stone } of pads) {
      stone.setFrame(String(lit.includes(id) ? frame + 1 : frame));
    }

    for (const bridge of bridges) {
      bridge.setAlpha(bridgeOpen(state.beat) ? 1 : 0.24);
    }

    for (const { gate, image } of gates) {
      image.setFrame(gateOpen(level, state, gate) ? "5" : "4");
    }

    ring.setFrame(state.won ? "7" : "6");

    const occupants = [
      ...state.echoes.map((e) => echoPosition(e.path, state.beat)),
      currentPosition(state),
    ];

    while (this.actors.length > occupants.length) {
      this.actors.pop()?.destroy();
    }

    for (const [i, point] of occupants.entries()) {
      const player = i === occupants.length - 1;
      const p = tilePoint(point);

      const previous = this.actors[i];

      if (!previous) {
        this.actors[i] = this.add.image(p.x, p.y - 24, "atlas", "0").setDisplaySize(166, 148);
      }

      const actor = this.actors[i];
      actor
        .setDepth(200 + point.y * 10 + i)
        .setAlpha(player ? 1 : 0.64)
        .clearTint();

      if (!player) {
        actor.setTint(TINTS[i % 3]);
      }

      this.tweens.killTweensOf(actor);

      const sharing = occupants.flatMap((other, index) => (samePoint(other, point) ? [index] : []));

      const destination = {
        x: p.x + (sharing.indexOf(i) - (sharing.length - 1) / 2) * 48,
        y: p.y - 24 - (player ? 0 : 8),
      };

      if (instant || changedLevel || this.reducedMotion) {
        actor.setPosition(destination.x, destination.y);
      } else {
        this.tweens.add({
          targets: actor,
          ...destination,
          duration: 140,
          ease: "Sine.easeInOut",
        });
      }
    }

    if (state.won && !this.reducedMotion) {
      this.tweens.add({
        targets: ring,
        alpha: 0.8,
        duration: 800,
        yoyo: true,
        repeat: 1,
      });
    }

    this.wake();
  }
}

export function createGarden(parent: HTMLElement, scene: GardenScene): Game {
  return new Game({
    type: AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    transparent: true,
    scale: { mode: Scale.ENVELOP, autoCenter: Scale.CENTER_BOTH },
    scene,
    render: { antialias: true, roundPixels: false },
    fps: { target: 30, forceSetTimeOut: true },
    audio: { noAudio: true },
    banner: false,
  });
}

export function destroyGarden(game: Game): void {
  game.destroy(true);

  // Phaser finishes destroying on its next tick, which a sleeping loop never reaches.
  if (game.loop.started) {
    game.loop.wake();
  }
}
