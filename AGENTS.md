# Lanternwake

Original local-first puzzle toy. Never invoke an AI provider during gameplay,
connect live accounts, introduce analytics, or use copyrighted characters.
Keep game rules pure and deterministic in `src/game/simulation.ts`.
Phaser renders sprites; React owns accessible controls and menus.
Run `pnpm check:ci` with port 4317 free (about 22 seconds with Chromium cached).
It skips other browsers and deployments. No deployment without explicit authorization.

## Conventions

- **Scripts:** before adding a script, use the first that works: a flag of a tool the repo already uses, its config, a maintained plugin, a one-line package.json script, or a test in the existing runner for anything that asserts. A custom script is only for behavior specific to this repo. Its first comment names the native option it couldn't use and why, it has a test, and the PR quotes that comment.
- **Libraries:** prefer a maintained, typed library, starting with the ones already installed, over hand-written general-purpose code. Write custom code for domain logic and glue. A PR says why it adds a dependency, or why a library that covers the hand-written code didn't fit. Use Phaser for sprites, scenes and scaling, and zod for saved-game validation.

## Tests

- Before adding a test, identify the specific behavior, a credible mistake it should catch, and an independently justified expected result.
- Prefer small, fast tests whose failures identify the broken behavior; use integration/E2E tests for interactions isolated tests cannot establish.
- Protect contracts, not internal structure. Do not reproduce implementation logic in assertions or mocks.
- Keep temporary development scaffolding out of maintained checks. Never delete or weaken a failing test just to make the suite pass.
