# Saves and offline play

The room, the walk, the echoes and the finished rooms stay in the browser after every step. The game works without a network after the first visit.

## Sub-features

- Reloading in the middle of a room
- Damaged and impossible saves
- Offline play

## How to get to it (user POV)

Play and reload. **Ready for offline play** at the bottom left means that the game is stored.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Reload in the middle of a room. The walk and the echo come back, and an undo still works.

   ```sh
   fresh_garden; act resize 1536 1024
   play_keys right right rewind right; reload_garden
   garden_is "after a reload" "company | beat 1 | echoes 1 | 2,3 | playing | The garden kept your place."
   play_keys undo; garden_is "undo" "company | beat 0 | echoes 1 | 1,3 | playing | One step back. Your echoes step back with you."
   ```

2. Reload on the win screen. It comes back, and the finished room stays finished in the next one.

   ```sh
   play_keys right right right right right right; reload_garden
   equal "win screen" "$(read_page '() => document.querySelector("dialog[open] h2")?.textContent')" "A little more morning."
   press_button 'The next little moment'; reload_garden
   equal "saved" "$(pw --raw localstorage-get lanternwake:v1 | sed -E 's/^[^=]*=//' | jq -c '[.state.levelId, .completed]')" '["wishes",["company"]]'
   ```

3. Load a damaged save, and one with a walk through the closed gate. Both start room 1 again, and it can be played.

   ```sh
   new_room='company | beat 0 | echoes 0 | 1,3 | playing | Move right twice, onto the moon pad.'
   act localstorage-set lanternwake:v1 '{broken'; reload_garden; garden_is "damaged" "$new_room"
   act localstorage-set lanternwake:v1 '{"version":1,"state":{"levelId":"company","beat":3,"won":false,"path":[{"x":1,"y":3},{"x":2,"y":3},{"x":3,"y":3},{"x":4,"y":3}],"echoes":[]},"completed":[]}'
   reload_garden; garden_is "through the gate" "$new_room"
   play_keys right; garden_is "playable" "company | beat 1 | echoes 0 | 2,3 | playing | Move right twice, onto the moon pad."
   ```

4. Go offline, reload and win. The service worker has to hold both pictures itself: the browser's own cache would hide a missing one. The `network` line proves that the network was really off.

   ```sh
   act run-code 'async page => { await page.getByText("Ready for offline play").waitFor({ timeout: 20000 }); }'; reload_garden; stayed_quiet
   equal "stored pictures" "$(read_page 'async () => { const art = performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.endsWith(".png")); return (await Promise.all(art.map((n) => caches.match(n)))).filter(Boolean).length; }')" 2
   play_keys right rewind; act network-state-set offline; reload_garden
   equal "network" "$(read_page '() => fetch("/health?" + Date.now()).then(() => "on", () => "off")')" off
   equal "status" "$(read_page '() => document.querySelector(".quiet-footer span").textContent')" "Offline · the garden is with you"
   act screenshot --filename=offline.png
   play_keys right right right right right right; garden_is "offline" "company | beat 6 | echoes 1 | 7,3 | won | The bell remembers all of you. A little more morning."
   act network-state-set online
   ```

## Gotchas

- The refused request in step 4 is a console error, so `stayed_quiet` runs before it.
