/* eslint-disable no-await-in-loop -- Browser actions replay a stateful sequence and cannot run concurrently. */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { LEVELS } from "@/game/levels.ts";
import type { Direction } from "@/game/types.ts";

const keys: Record<Direction, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  wait: "Space",
};

type AudioTrace = {
  contexts: AudioContext[];
  starts: { frequency: number; waveform: OscillatorType }[];
  active: Set<OscillatorNode>;
  maxActive: number;
  recorder: MediaRecorder | null;
  chunks: Blob[];
};

declare global {
  interface Window {
    audioTrace: AudioTrace;
    drawCalls: number;
  }
}

async function open(page: Page) {
  await page.goto("/");
  await expect(page.locator(".world-ready")).toHaveAttribute("data-ready", "true");
}

async function steps(page: Page, path: Direction[], startingBeat = 0) {
  const state = page.getByTestId("state");

  for (const [index, direction] of path.entries()) {
    await page.keyboard.press(keys[direction]);
    await expect(state).toHaveAttribute("data-beat", String(startingBeat + index + 1));
  }
}

test("first echo reveals the mechanic and all four rooms finish through keyboard input", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") {
      errors.push(e.text());
    }
  });
  const outgoing: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());

    if (["http:", "https:"].includes(url.protocol) && url.origin !== "http://127.0.0.1:4317") {
      outgoing.push(request.url());
    }
  });
  await open(page);
  await expect(page).toHaveTitle(/Lanternwake/);

  for (const [chapter, level] of LEVELS.entries()) {
    await expect(page.getByTestId("state")).toHaveAttribute("data-level", level.id);

    for (const [index, path] of level.solutions.entries()) {
      await steps(page, path);

      if (index < level.solutions.length - 1) {
        await page.keyboard.press("r");
        await expect(page.getByTestId("state")).toHaveAttribute("data-echoes", String(index + 1));
      }
    }

    await expect(page.getByTestId("state")).toHaveAttribute("data-won", "true");

    await page
      .getByRole("button", {
        name: chapter === 3 ? "Wander again" : "The next little moment",
      })
      .click();
  }

  await expect(page.getByTestId("state")).toHaveAttribute("data-level", "company");
  await page.getByRole("button", { name: "Open journal", exact: true }).click();
  await expect(page.locator(".chapter-complete").filter({ hasText: "Completed" })).toHaveCount(4);
  expect(errors).toEqual([]);
  expect(outgoing).toEqual([]);
});

test("the garden stops drawing between moves and draws again for a move, click or resize", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.drawCalls = 0;

    const { prototype } = WebGLRenderingContext;
    // eslint-disable-next-line typescript/unbound-method -- The wrapper below passes `this` on.
    const draw = prototype.drawElements;

    prototype.drawElements = function drawElements(...args) {
      window.drawCalls += 1;
      draw.apply(this, args);
    };
  });
  await open(page);

  const draws = () => page.evaluate(() => window.drawCalls);

  const idle = () =>
    expect(async () => {
      const before = await draws();
      await page.waitForTimeout(300);
      expect(await draws()).toBe(before);
    }).toPass({ timeout: 10_000 });

  await idle();
  const opened = await draws();
  expect(opened).toBeGreaterThan(0);

  await steps(page, ["right"]);
  await expect.poll(draws).toBeGreaterThan(opened);
  await idle();

  // The next stone, at column 3, row 3; the canvas is 1536 by 1024 at this viewport.
  await page.mouse.click(595, 465);
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "2");
  await idle();

  const beforeResize = await draws();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(draws).toBeGreaterThan(beforeResize);
  await idle();
});

test("an early rewind explains the missed pad and lets the player correct the path", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const right = page.getByRole("button", { name: "Move right" });
  const rewind = page.getByRole("button", { name: "Rewind & leave an echo" });
  const guidance = page.getByRole("status");

  await right.click();
  await rewind.click();
  await expect(guidance).toContainText("off the pads on beat 1");
  await right.click();
  await right.click();
  await expect(guidance).toContainText("good place to rewind");
  await page.getByRole("button", { name: /Inspect/ }).click();
  const dialog = page.getByRole("dialog", { name: "Echo paths" });
  await expect(dialog).toContainText("Rest · Stone · column 2, row 3");
  await dialog.getByRole("button", { name: "Back to the garden" }).click();
  await page.getByRole("button", { name: "Take back your last echo" }).click();
  await right.click();
  await rewind.click();
  await expect(guidance).toContainText("Moon pad from beat 2");
});

test("inspect a recorded wait and a resting echo without spending a beat", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Open journal" }).click();
  await page.getByRole("button", { name: /A borrowed beat/ }).click();
  await steps(page, ["right", "right"]);
  await page.keyboard.press("r");
  await steps(page, ["right", "right", "right", "right"]);
  await page.getByRole("button", { name: "Wait", exact: true }).click();
  await steps(page, ["up", "up", "right"], 5);
  await page.keyboard.press("r");
  await steps(page, ["right", "right", "right", "right"]);
  const inspect = page.getByRole("button", { name: /Inspect/ });
  await inspect.focus();
  await page.keyboard.down("Enter");
  const dialog = page.getByRole("dialog", { name: "Echo paths" });
  await expect(dialog).toBeVisible();
  // Auto-repeat now targets the dialog's focused close button.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(dialog).toContainText("Next · beat 5");
  await expect(dialog).toContainText(/wait · Stone · column 5, row 4/i);
  await expect(dialog).toContainText("Rests from beat 8");
  await expect(dialog).toContainText("Star pad · column 6, row 2");
  await expect(dialog).toContainText("Entry closed on beat 5");
  await expect(dialog.getByRole("listitem")).toHaveText([
    "1 right",
    "2 right",
    "3 right",
    "4 right",
    "5 wait",
    "6 up",
    "7 up",
    "8 right",
  ]);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("Rest · Moon pad · column 3, row 4");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("r");
  await page.keyboard.press("Escape");
  await expect(inspect).toBeFocused();
  await expect(page.getByTestId("beat")).toContainText("Beat 04");
  await expect(page.getByTestId("echo-count")).toHaveText("2 echoes beside you");
  await page.getByRole("button", { name: "Wait", exact: true }).click();
  await expect(page.getByText(/Moon bridge asleep now/)).toContainText("Entry open on beat 6");
  await inspect.click();
  await expect(dialog).toContainText(/up · Moon bridge · column 5, row 3/i);
});

test("holding Enter on a direction button cannot replay an undone step", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const state = page.getByTestId("state");
  await page.getByRole("button", { name: "Move right" }).focus();
  await page.keyboard.down("Enter");
  await expect(state).toHaveAttribute("data-beat", "1");
  await page.keyboard.press("z");
  await expect(state).toHaveAttribute("data-beat", "0");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(state).toHaveAttribute("data-beat", "0");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-x", "2");
});

test("holding Space to wait cannot also activate a newly focused direction", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const state = page.getByTestId("state");
  await page.keyboard.down("Space");
  await expect(state).toHaveAttribute("data-beat", "1");
  await page.getByRole("button", { name: "Move right" }).focus();
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(state).toHaveAttribute("data-beat", "1");

  // A press that starts on the button still activates it once on release.
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await expect(state).toHaveAttribute("data-beat", "1");
  await page.keyboard.up("Space");
  await expect(state).toHaveAttribute("data-beat", "2");
  await expect(state).toHaveAttribute("data-x", "2");
});

test("a keyboard restart returns Space to the room without trapping Tab", async ({ page }) => {
  await open(page);
  await steps(page, ["right"]);
  const restart = page.getByRole("button", { name: "Restart", exact: true });
  await restart.press("Enter");
  await expect(page.getByRole("group", { name: "Room controls" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "1");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Rewind & leave an echo" })).toBeFocused();
});

test("Space waits after restarting and rewinding without erasing the new echo", async ({
  page,
}) => {
  await open(page);
  await steps(page, ["right"]);
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await steps(page, ["right", "right"]);
  await page.keyboard.press("r");
  const state = page.getByTestId("state");
  await expect(state).toHaveAttribute("data-echoes", "1");
  await page.keyboard.press("Space");
  await expect(state).toHaveAttribute("data-echoes", "1");
  await expect(state).toHaveAttribute("data-beat", "1");
  await expect(state).toHaveAttribute("data-x", "1");
});

test("undo, echo recovery, pause, restart and foreground return preserve control", async ({
  page,
}) => {
  await open(page);
  await steps(page, ["right", "right"]);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "2");
  await page.keyboard.press("r");
  await steps(page, ["right"]);
  await page.getByRole("button", { name: "Undo step", exact: true }).click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "0");
  await page.getByRole("button", { name: "Take back your last echo" }).click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-echoes", "0");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "2");
  await page.getByRole("button", { name: "Pause game" }).click();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "2");
  await page.getByRole("button", { name: "Keep wandering" }).click();
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "0");
  await page.keyboard.down("Space");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "1");
  // Deterministic visibility event: browser frame timing is intentionally absent from game rules.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "true");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("button", { name: "Keep wandering" })).toBeFocused();
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
  await steps(page, ["right"], 1);
  await page.getByRole("button", { name: "Enable sound" }).click();
  await expect(page.getByRole("button", { name: "Mute sound" })).toBeVisible();
});

test("service worker caches the real artwork and game; offline reload restores an in-progress echo", async ({
  page,
  context,
}) => {
  await open(page);
  await expect(page.getByText("Ready for offline play")).toBeVisible();

  const artwork = await page.evaluate(() => {
    const urls = performance.getEntriesByType("resource").map((entry) => entry.name);

    return Promise.all(
      urls
        .filter((url) => url.endsWith(".png"))
        .map(async (url) => ({
          path: new URL(url).pathname,
          cacheControl: (await caches.match(url))?.headers.get("cache-control"),
        })),
    );
  });

  for (const name of ["garden", "atlas"]) {
    expect(artwork).toContainEqual({
      path: expect.stringMatching(new RegExp(`/assets/${name}-[\\w-]+\\.png$`)),
      cacheControl: "public, max-age=31536000, immutable",
    });
  }

  await steps(page, ["right", "right"]);
  await page.keyboard.press("r");
  await steps(page, ["right"]);
  await page.evaluate(async () => {
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
          once: true,
        });
      });
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".world-ready")).toHaveAttribute("data-ready", "true");
  await expect(page.getByTestId("state")).toHaveAttribute("data-echoes", "1");
  await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "1");
  await steps(page, ["right", "right", "right", "right", "right"], 1);
  await expect(page.getByTestId("state")).toHaveAttribute("data-won", "true");
  await context.setOffline(false);
});

test("stone clicks follow the current player position after moving and undoing", async ({
  page,
}) => {
  await open(page);
  const canvas = page.locator(".canvas-host canvas");
  const world = page.locator(".world");

  // First room, row 3 at the native 1536 × 1024 viewport.
  await canvas.click({ position: { x: 485, y: 465 } });
  await expect(world).toHaveAccessibleName(/column 2, row 3/);
  await canvas.click({ position: { x: 595, y: 465 } });
  await expect(world).toHaveAccessibleName(/column 3, row 3/);
  await page.keyboard.press("z");
  await expect(world).toHaveAccessibleName(/column 2, row 3/);
  await canvas.click({ position: { x: 375, y: 465 } });
  await expect(world).toHaveAccessibleName(/column 1, row 3/);
});

test("mobile touch controls finish a room and reduced-motion layout does not overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const right = page.getByRole("button", { name: "Move right", exact: true });
  await right.click();
  await right.click();
  await page.getByRole("button", { name: "Rewind & leave an echo", exact: true }).click();
  await right.click();
  await right.click();

  for (let i = 0; i < 4; i++) {
    await right.click();
  }

  await expect(page.getByTestId("state")).toHaveAttribute("data-won", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "The next little moment" }).click();
  await page.getByRole("button", { name: "Open journal", exact: true }).click();
  await page.getByRole("button", { name: "A gentle nudge" }).click();
  await expect(page.locator(".hint")).toBeVisible();
  await page.getByRole("button", { name: "Back to the garden" }).click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
});

test("native game dialogs contain focus and Escape resumes only the pause screen", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Open journal", exact: true }).click();
  const closeJournal = page.getByRole("button", { name: "Close journal" });
  await expect(closeJournal).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Back to the garden" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeJournal).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
  await steps(page, ["right"]);
  await page.getByRole("button", { name: "Pause game" }).click();
  const resume = page.getByRole("button", { name: "Keep wandering" });
  await expect(resume).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("dialog[open]"))).toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("dialog[open]"))).toBe(true);
  await page.keyboard.press("r");
  await expect(page.getByTestId("state")).toHaveAttribute("data-echoes", "0");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
  await page.getByRole("button", { name: "Restart", exact: true }).click();
  await steps(page, LEVELS[0].solutions[0]);
  await page.keyboard.press("r");
  await steps(page, LEVELS[0].solutions[1]);
  await expect(page.getByRole("button", { name: "The next little moment" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Open the journal", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("dialog[open]"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "A little more morning." })).toBeVisible();
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("dialog.game-dialog[open]")).toHaveCount(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
  });
  await page.getByRole("button", { name: "The next little moment" }).click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-level", "wishes");
  await expect(page.getByTestId("state")).toHaveAttribute("data-paused", "false");
});

test("real Web Audio plays recorded echo voices only after opt-in and stops on pause or mute", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const trace: AudioTrace = {
      contexts: [],
      starts: [],
      active: new Set(),
      maxActive: 0,
      recorder: null,
      chunks: [],
    };

    window.audioTrace = trace;
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = new Proxy(NativeAudioContext, {
      construct(target, args) {
        const context: unknown = Reflect.construct(target, args);

        if (!(context instanceof NativeAudioContext)) {
          throw new TypeError("Expected native AudioContext");
        }

        trace.contexts.push(context);
        const output = context.createMediaStreamDestination();
        const createPanner = context.createStereoPanner.bind(context);
        context.createStereoPanner = () => {
          const panner = createPanner();
          panner.connect(output);

          return panner;
        };

        trace.recorder = new MediaRecorder(output.stream);
        trace.recorder.ondataavailable = (event) => trace.chunks.push(event.data);
        trace.recorder.start();
        const create = context.createOscillator.bind(context);
        context.createOscillator = () => {
          const oscillator = create();
          const start = oscillator.start.bind(oscillator);
          const disconnect = oscillator.disconnect.bind(oscillator);

          oscillator.start = (when = 0) => {
            trace.starts.push({
              frequency: oscillator.frequency.value,
              waveform: oscillator.type,
            });
            trace.active.add(oscillator);
            trace.maxActive = Math.max(trace.maxActive, trace.active.size);
            start(when);
          };

          oscillator.disconnect = () => {
            trace.active.delete(oscillator);
            disconnect();
          };

          return oscillator;
        };

        return context;
      },
    });
  });
  await open(page);
  await steps(page, ["right"]);
  expect(await page.evaluate(() => window.audioTrace.contexts.length)).toBe(0);
  await page.getByRole("button", { name: "Enable sound" }).click();
  await expect.poll(() => page.evaluate(() => window.audioTrace.starts.length)).toBe(3);
  await page.evaluate(() => {
    window.audioTrace.starts = [];
  });
  await steps(page, ["right"], 1);
  const keeper = await page.evaluate(() => window.audioTrace.starts);
  expect(keeper).toHaveLength(1);
  expect(keeper[0].waveform).toBe("triangle");
  await page.keyboard.press("r");
  await page.evaluate(() => {
    window.audioTrace.starts = [];

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await steps(page, ["wait", "wait"]);
  const echoes = await page.evaluate(() => window.audioTrace.starts);
  expect(echoes).toHaveLength(2);
  expect(echoes[1].waveform).toBe("sine");
  expect(echoes[1].frequency).toBeCloseTo(keeper[0].frequency * 2, 3);
  await steps(page, ["wait"], 2);
  expect(await page.evaluate(() => window.audioTrace.starts.length)).toBe(2);
  // Verify actual rendered samples, rather than only oscillator scheduling.
  await page.waitForTimeout(300);

  const peak = await page.evaluate(async () => {
    const trace = window.audioTrace;
    const recorder = trace.recorder;

    if (!recorder) {
      throw new Error("Expected the opt-in audio recorder");
    }

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    const encoded = await new Blob(trace.chunks).arrayBuffer();
    const audio = await trace.contexts[0].decodeAudioData(encoded);
    let maximum = 0;

    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      for (const sample of audio.getChannelData(channel)) {
        maximum = Math.max(maximum, Math.abs(sample));
      }
    }

    return maximum;
  });

  expect(peak, "The opted-in synthesizer must render a non-silent signal").toBeGreaterThan(0.001);
  await page.getByRole("button", { name: "Pause game" }).click();
  await expect
    .poll(() => page.evaluate(() => window.audioTrace.contexts[0].state))
    .toBe("suspended");
  expect(await page.evaluate(() => window.audioTrace.active.size)).toBe(0);
  await page.getByRole("button", { name: "Keep wandering" }).click();
  await expect.poll(() => page.evaluate(() => window.audioTrace.contexts[0].state)).toBe("running");
  // Many immediate actions exercise the voice cap before their envelopes can finish.
  await page.evaluate(() => {
    for (let i = 0; i < 70; i++) {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          key: i % 2 ? "ArrowLeft" : "ArrowRight",
        }),
      );
    }
  });
  expect(await page.evaluate(() => window.audioTrace.maxActive)).toBe(16);
  await page.getByRole("button", { name: "Mute sound" }).click();
  await expect
    .poll(() => page.evaluate(() => window.audioTrace.contexts[0].state))
    .toBe("suspended");
  expect(await page.evaluate(() => window.audioTrace.active.size)).toBe(0);
  const mutedCount = await page.evaluate(() => window.audioTrace.starts.length);
  await page.keyboard.press("ArrowLeft");
  expect(await page.evaluate(() => window.audioTrace.starts.length)).toBe(mutedCount);
  await page.getByRole("button", { name: "Enable sound" }).click();
  await page.getByRole("button", { name: "Open journal", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.audioTrace.contexts[0].state))
    .toBe("suspended");
  await page.getByRole("button", { name: /Two wishes/ }).click();
  await expect.poll(() => page.evaluate(() => window.audioTrace.contexts[0].state)).toBe("running");
  await page.evaluate(() => {
    window.audioTrace.starts = [];
  });
  await steps(page, ["right"]);
  expect(await page.evaluate(() => window.audioTrace.starts.length)).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Enable sound" })).toBeVisible();
  expect(await page.evaluate(() => window.audioTrace.contexts.length)).toBe(0);
  expect(errors).toEqual([]);
});

test("Escape cannot close the win screen and strand the player in a finished room", async ({
  page,
}) => {
  await open(page);
  await steps(page, LEVELS[0].solutions[0]);
  await page.keyboard.press("r");
  await steps(page, LEVELS[0].solutions[1]);
  const next = page.getByRole("button", { name: "The next little moment" });
  await expect(next).toBeVisible();

  // Chrome lets a page refuse only some close requests; later presses close the dialog anyway.
  for (let press = 0; press < 5; press++) {
    await page.keyboard.press("Escape");
  }

  await next.click();
  await expect(page.getByTestId("state")).toHaveAttribute("data-level", "wishes");
});

test("a click anywhere on a neighboring stone walks to it, and the stone underfoot does nothing", async ({
  page,
}) => {
  await open(page);
  const state = page.getByTestId("state");

  // Column 2, row 3 is centered on 485, 465. Its lower half sits under the next row's image.
  await page.mouse.click(485, 500);
  await expect(state).toHaveAttribute("data-x", "2");
  await page.mouse.click(485, 500);
  // The right edge of the stone at column 3.
  await page.mouse.click(635, 465);
  await expect(state).toHaveAttribute("data-x", "3");
  await expect(state).toHaveAttribute("data-y", "3");
  await expect(state).toHaveAttribute("data-beat", "2");
});

test("holding a movement key or Space does not scroll the garden away", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await open(page);

  for (const key of ["Space", "ArrowDown"]) {
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.up(key);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY), key).toBe(0);
    await expect(page.getByTestId("state")).toHaveAttribute("data-beat", "1");
  }
});

test("a room finished in one tab stays finished after a move in an older tab", async ({
  page,
  context,
}) => {
  const older = await context.newPage();
  await open(older);
  await open(page);
  await steps(page, LEVELS[0].solutions[0]);
  await page.keyboard.press("r");
  await steps(page, LEVELS[0].solutions[1]);
  await expect(page.getByTestId("state")).toHaveAttribute("data-won", "true");

  await steps(older, ["right"]);
  await older.reload();
  await older.getByRole("button", { name: "Open journal", exact: true }).click();
  await expect(older.getByRole("button", { name: /A little company/ })).toContainText("Completed");
});

test("the nudge moves on only once an echo rests on a light", async ({ page }) => {
  await open(page);
  const journal = page.getByRole("button", { name: "Open journal", exact: true });
  const nudge = page.getByRole("button", { name: "A gentle nudge" });

  await steps(page, ["right"]);
  await page.keyboard.press("r");
  await journal.click();
  await nudge.click();
  await expect(page.locator(".hint")).toContainText("onto the moon pad");
  await page.keyboard.press("Escape");

  await steps(page, ["right", "right"]);
  await page.keyboard.press("r");
  await journal.click();
  await nudge.click();
  await expect(page.locator(".hint")).toContainText("pass through the gate");
});
