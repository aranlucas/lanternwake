---
name: verify
description: Verify Lanternwake by playing the production build in a headless browser. Walk, leave an echo, open the gate, reload mid-room, undo and play offline. Use before shipping a change to game rules, rendering, input, saves or the service worker; skip for docs-only or test-only changes.
---

# Verify Lanternwake

`check:ci` in `AGENTS.md` covers the suites. This plays the built game. No secrets are needed.

## Launch

Port 4317 must be free; both browser suites use it too.

```sh
OUT=$(mktemp -d); echo $OUT
pnpm install --frozen-lockfile && pnpm build
node scripts/serve.mjs > $OUT/app.log 2>&1 & echo $! > $OUT/app.pid
curl -s --retry 20 --retry-delay 1 --retry-connrefused http://127.0.0.1:4317/health; echo
pw() { (cd $OUT && npx -y @playwright/cli@latest -s=lanternwake "$@"); }
tap() { pw --raw click "getByRole('button', { name: '$1' })"; }
walk() { pw --raw run-code "async page => { for (const k of '$*'.split(' ')) { await page.keyboard.press(k); await page.waitForTimeout(100); } }"; }
state() { pw --raw eval '() => JSON.stringify({ ...document.querySelector("[data-testid=state]").dataset })'; }
pw open http://127.0.0.1:4317/
```

Ready when `pw find "Ready for offline play"` matches. A new shell needs `OUT` and the functions again; the browser session survives.

## Drive

`state` reads the real game state: beat, echoes, level, x, y, won, paused. Time moves only on input, so runs repeat exactly.

```sh
pw resize 1536 1024
# Two steps, then rewind: beat 0, echoes 1
walk ArrowRight ArrowRight r && state
# Reload mid-room: beat 1 and echoes 1 survive
walk ArrowRight && pw --raw reload && state
pw screenshot --filename=echo.png
# Undo one step: beat 0
walk z && state
# Offline, the saved echo opens the gate: won true
pw network-state-set offline && pw --raw reload
walk ArrowRight ArrowRight ArrowRight ArrowRight ArrowRight ArrowRight && state
pw network-state-set online
# Next room: level changes, won false
tap 'The next little moment' && state
# Phone: true means no sideways scroll; the direction buttons move you
pw resize 390 844 && tap 'Move right' && state
pw --raw eval '() => document.documentElement.scrollWidth <= innerWidth'
pw screenshot --full-page --filename=phone.png
pw console warning
```

Open both screenshots: the first shows the player beside a tinted echo in the garden.

Then try to break your change:

- After a rules or level change, play every room with the `solutions` in `src/game/levels.ts` (**r** between paths, **Space** to wait). Jump to a room from **Open journal**, and allow half a second after each room change. **Space** presses a focused button instead of waiting.
- Walk into a wall or a closed gate. The beat must not advance.
- Hold a key or button down. One press is one beat; a held key must never replay an undone step.
- Press **Escape**, then an arrow. A paused game must not move.
- Click the stone next to the player on the canvas; the player steps there, also after a resize.
- `pw localstorage-set lanternwake:v1 '{broken'` and reload. Expect beat 0, no echoes, still playable.

## Clean up

```sh
pw close; kill $(cat $OUT/app.pid)
```

## Report

Give each step you ran, the `state` line that proves it, console errors, and the screenshot paths in `$OUT`. If the build or launch failed, quote the error from `$OUT/app.log`.
