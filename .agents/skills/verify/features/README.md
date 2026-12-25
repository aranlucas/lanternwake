# Features

| File                                           | Covers                                                      |
| ---------------------------------------------- | ----------------------------------------------------------- |
| [rooms.md](rooms.md)                           | Finishing all four rooms, refused steps, running out of beats |
| [echoes.md](echoes.md)                         | Leaving, inspecting and taking back echoes                  |
| [input-and-pause.md](input-and-pause.md)       | Held keys, clicks on stones, pause, dialogs, the phone pad  |
| [saves-and-offline.md](saves-and-offline.md)   | Reloading mid-room, damaged saves, offline play             |

Before any file: Launch, Helpers and Doctor from [SKILL.md](../SKILL.md) in this shell. Each file starts with `fresh_garden`, so they run in any order.

A step passes when it prints only `ok` lines. Time moves only when the player does, so every run repeats exactly. If you change a room on purpose, take the new paths from `solutions` in `src/game/levels.ts`.
