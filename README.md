# Lanternwake

[Play Lanternwake](https://lanternwake.lucasarango.space/)

Walk onto the moon pad, rewind, and watch your echo retrace your steps. While it holds the gate open, take a different path to the bell. Four rooms, local saves and offline play. After the first load, you can play offline. There are no accounts, analytics or remote gameplay services.

![A lantern bearer walks through a snowy courtyard while a violet echo holds a moon pad.](public/cover.jpg)

[First echo screenshot](evidence/first-echo.png) · [Gameplay clip](evidence/lanternwake-demo.webm) · [Mobile screenshot](evidence/mobile.png)
· [Hear a two-echo solution](evidence/echo-choir.wav)

## Play locally

Requires Node.js 24.8+ and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open **http://127.0.0.1:4317**. For offline play, wait for **Ready for offline play**
before disconnecting. For development, run `pnpm dev` and open **https://lanternwake.localhost**;
[Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on first run.

Move with arrow keys or WASD. **R** rewinds and leaves an echo, **Space** waits,
**Z** undoes one step, and **Escape** pauses/resumes. On mobile, use the direction
buttons or tap a neighboring stone. Sound starts muted after each page load.

The clock moves only when you do. The moon bridge is bright on beats 2–3 of each
four-beat cycle; entering it uses the **next** beat. Reaching the bell requires
every pad held simultaneously.

## Verification

Run `pnpm check:ci` with port 4317 free. On a fresh Linux machine, first run
`pnpm exec playwright install-deps chromium`. Safari/Firefox, physical touch
devices and the Docker/Railway runtime have no recorded validation.

## Hosting

Production is public on Vercel. The Dockerfile serves the same build with a health check at `/health`.
Deployment requires explicit authorization.

## Artwork

The artwork in `src/assets` was AI-generated for this project. It uses no franchise
characters, stock photographs, downloaded music or third-party character art.
