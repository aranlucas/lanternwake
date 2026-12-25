# Echoes

A rewind leaves an echo that repeats the walk and then stays on its last stone. The player can look at its path, take the last echo back and edit it.

## Sub-features

- Rewind on a pad and off a pad
- Rewinds that are refused
- Inspect paths
- Take back the last echo
- Restart

## How to get to it (user POV)

Walk, then press **Rewind & leave an echo** or **R**. **Inspect** and **Take back your last echo** appear as soon as there is an echo.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Rewind without a step, then off a pad, then on the pad.

   ```sh
   fresh_garden; act resize 1536 1024
   play_keys rewind; garden_is "no step" "company | beat 0 | echoes 0 | 1,3 | playing | Take a step first. Give your echo somewhere to go."
   play_keys right; press_button 'Rewind & leave an echo'; garden_is "off the pads" "company | beat 0 | echoes 1 | 1,3 | playing | Echo 1 stops off the pads on beat 1. Take it back to change its path."
   play_keys right right rewind; garden_is "on the pad" "company | beat 0 | echoes 2 | 1,3 | playing | Echo 2 will retrace your steps and rest on the Moon pad from beat 2."
   ```

2. Walk one step and look. Both echoes stand next to the player, tinted, and only the second goes on to the pad.

   ```sh
   play_keys right; act screenshot --filename=echoes.png; press_button '2 echoes beside you Inspect'
   equal "path" "$(read_page '() => [document.querySelector(".echo-timing").innerText.split(/\n+/).join(" "), [...document.querySelectorAll(".echo-route li")].map((e) => e.textContent.trim()).join(", ")].join(" / ")')" "Now · beat 1 Stone · column 2, row 3 Next · beat 2 Right · Moon pad · column 3, row 3 Rests from beat 2 Moon pad · column 3, row 3 / 1 right, 2 right"
   press_button 'Back to the garden'; garden_is "no beat spent" "company | beat 1 | echoes 2 | 2,3 | playing | $(read_page '() => document.querySelector(".guidance").textContent')"
   ```

3. Take the last echo back. Its walk becomes the player's walk again.

   ```sh
   press_button 'Take back your last echo'; garden_is "taken back" "company | beat 2 | echoes 1 | 3,3 | playing | That moment is yours again. Take a different turn."
   ```

4. Leave three echoes and try a fourth. Then restart.

   ```sh
   play_keys rewind right rewind right rewind; garden_is "fourth echo" "company | beat 1 | echoes 3 | 2,3 | playing | Three echoes is a full constellation. Undo an echo to try another path."
   press_button 'Restart'; garden_is "restarted" "company | beat 0 | echoes 0 | 1,3 | playing | Move right twice, onto the moon pad."
   stayed_quiet
   ```

## Gotchas

- Echoes on the player's stone are drawn next to the player, so three figures can share a stone.
