# Rooms

Each room is won by reaching the bell while every light is held, by the player or by echoes of earlier walks. A room has 16 beats. The game has no defeat: a player who runs out of beats has to rewind, undo or restart.

## Sub-features

- Winning rooms 1 to 4 and going on to the next
- The ending and the journal's list of finished rooms
- Steps that are refused: off the stones, a closed gate, the sleeping bridge
- The end of the 16 beats

## How to get to it (user POV)

Open the page. Room 1 starts at once. Move with the arrow keys or WASD, rewind with **R**, wait with **Space**.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Finish all four rooms. The first picture shows the open gate, the echo on the Moon pad and the player next to the bell. **Escape** must not close the win screen, because it is the only way on. Press it here: after more clicks Chrome needs more presses before it closes a dialog by itself.

   ```sh
   fresh_garden; act resize 1536 1024
   won='won | The bell remembers all of you. A little more morning.'
   play_keys right right rewind right right right right right; sleep 0.5; act screenshot --filename=open-gate.png
   play_keys right; garden_is "room 1" "company | beat 6 | echoes 1 | 7,3 | $won"
   play_keys Escape Escape Escape Escape Escape Escape Escape Escape
   equal "win screen" "$(read_page '() => document.querySelectorAll("dialog[open] #win-title").length')" 1
   press_button 'The next little moment'
   play_keys right right rewind right up up right rewind right right right right right right; garden_is "room 2" "wishes | beat 6 | echoes 2 | 7,3 | $won"
   press_button 'The next little moment'
   play_keys right right rewind right right right right wait up up right rewind right right right right right right wait wait; garden_is "room 3" "beat | beat 8 | echoes 2 | 7,4 | $won"
   press_button 'The next little moment'
   play_keys right right rewind right up up right rewind right down down right rewind right right right right right right; garden_is "room 4" "together | beat 6 | echoes 3 | 7,3 | $won"
   equal "ending" "$(read_page '() => document.querySelector("#win-title").textContent')" "You brought the morning."
   act screenshot --filename=room-4-won.png
   ```

2. Start again. The journal still lists every room as completed.

   ```sh
   press_button 'Wander again'; press_button 'Open journal'
   equal "finished rooms" "$(read_page '() => [...document.querySelectorAll(".chapter-complete")].map((e) => e.textContent).join()')" "Here now · Completed,Completed,Completed,Completed"
   press_button 'Close journal'
   ```

3. Try steps that must be refused. The beat stays where it was.

   ```sh
   fresh_garden
   play_keys left; garden_is "off the stones" "company | beat 0 | echoes 0 | 1,3 | playing | Only the stepping stones remember your footsteps."
   play_keys right right right; garden_is "closed gate" "company | beat 2 | echoes 0 | 3,3 | playing | The gate needs its lights held. Leave an echo on a matching pad."
   choose_room 'A borrowed beat'; play_keys right right rewind right right right right up; garden_is "sleeping bridge" "beat | beat 4 | echoes 1 | 5,4 | playing | The moon bridge sleeps on this beat. Wait, then try again."
   ```

4. Run out of beats without reaching the bell. The seventeenth step is refused, nothing is won, and an undo gives one beat back.

   ```sh
   fresh_garden
   play_keys right left right left right left right left right left right left right left right left
   garden_is "beat 16" "company | beat 16 | echoes 0 | 1,3 | playing | Move right twice, onto the moon pad."
   play_keys right; garden_is "full" "company | beat 16 | echoes 0 | 1,3 | playing | This moment is full. Rewind to keep the path, or undo a step."
   act screenshot --filename=out-of-beats.png
   play_keys undo; garden_is "undone" "company | beat 15 | echoes 0 | 2,3 | playing | One step back. Your echoes step back with you."
   stayed_quiet
   ```

## Gotchas

- `garden_line` reads the rules, not the picture. Only the screenshots show whether the garden is drawn.
- **Space** presses a focused button instead of waiting. After a click on a button, click the title first.
