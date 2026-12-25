# Input and pause

The keyboard, a click on the next stone, and the direction pad on a phone all make the same step. The garden waits while it is paused or a dialog is open.

## Sub-features

- Held keys and buttons
- Clicks on stones, also after a resize
- What the garden draws after a step and after an undo
- Pause, Escape and a hidden page
- The direction pad on a phone

## How to get to it (user POV)

Open the page. The pause button and the journal are at the top right. The direction pad appears on narrow screens.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Hold a key. One press is one beat, and it must not replay an undone step.

   ```sh
   fresh_garden; act resize 1536 1024
   where_is() { equal "$1" "$(garden_line | cut -d'|' -f2-5)" " $2 "; }
   act keydown ArrowRight; act keydown ArrowRight; act keydown ArrowRight; where_is "held" "beat 1 | echoes 0 | 2,3 | playing"
   play_keys undo; act keydown ArrowRight; act keyup ArrowRight; where_is "undone while held" "beat 0 | echoes 0 | 1,3 | playing"
   ```

2. Click the next stone, a stone too far away, and the stone behind. Then make the window smaller and click again.

   ```sh
   click_stone() { act run-code "async page => { const box = await page.locator('.canvas-host canvas').boundingBox(); await page.mouse.click(box.x + (265 + $1 * 110) * box.width / 1536, box.y + (195 + $2 * 90) * box.height / 1024); }"; }
   click_stone 2 3; where_is "next stone" "beat 1 | echoes 0 | 2,3 | playing"
   click_stone 7 3; where_is "far stone" "beat 1 | echoes 0 | 2,3 | playing"
   click_stone 1 3; where_is "stone behind" "beat 2 | echoes 0 | 1,3 | playing"
   act resize 1100 800; act run-code 'async page => { await page.waitForFunction(() => Math.abs(document.querySelector(".canvas-host canvas").getBoundingClientRect().height - 800) < 400); }'
   click_stone 2 3; where_is "after a resize" "beat 3 | echoes 0 | 2,3 | playing"
   ```

3. Compare pictures of the garden. A step changes it, and an undo gives the first picture back.

   ```sh
   fresh_garden; act resize 1536 1024
   garden_shot() { act run-code "async page => { let last = ''; for (let i = 0; i < 40; i++) { const now = (await page.screenshot({ path: '$1', clip: { x: 330, y: 150, width: 950, height: 480 } })).toString('base64'); if (now === last) return; last = now; await page.waitForTimeout(200); } throw new Error('the garden never settles'); }" && shasum < "$EVIDENCE/$1" | cut -c1-12; }
   start=$(garden_shot start.png); play_keys right; moved=$(garden_shot moved.png); play_keys undo; undone=$(garden_shot undone.png)
   equal "picture after undo" "$undone" "${start:-no picture}"; equal "picture changed" "$([ -n "$moved" ] && [ "$moved" != "$start" ] && echo yes)" yes
   ```

4. Pause with **Escape**, with the button and by hiding the page. No key may move the player.

   ```sh
   play_keys right Escape right undo; where_is "escape" "beat 1 | echoes 0 | 2,3 | paused"
   play_keys Escape; where_is "escape again" "beat 1 | echoes 0 | 2,3 | playing"
   press_button 'Pause game'; play_keys right; where_is "button" "beat 1 | echoes 0 | 2,3 | paused"; press_button 'Keep wandering'
   act eval '() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; }'
   where_is "hidden page" "beat 1 | echoes 0 | 2,3 | paused"; press_button 'Keep wandering'; where_is "back" "beat 1 | echoes 0 | 2,3 | playing"
   ```

5. Win room 1 on a phone with the buttons only. Nothing scrolls sideways.

   ```sh
   fresh_garden; act resize 390 844
   act screenshot --full-page --filename=phone.png
   for i in 1 2; do press_button 'Move right'; done; press_button 'Rewind & leave an echo'; for i in 1 2 3 4 5 6; do press_button 'Move right'; done
   where_is "phone" "beat 6 | echoes 1 | 7,3 | won"
   equal "too wide" "$(read_page '() => [...document.querySelectorAll("button, h1, .guidance, .beat-line")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length + " " + (document.documentElement.scrollWidth > innerWidth)')" "0 false"
   act screenshot --filename=phone-won.png; act resize 1536 1024; stayed_quiet
   ```

## Gotchas

- The garden is one canvas, so stones have no role or label. `click_stone` works out the place from the column and row, as `tilePoint` in `src/game/renderer.ts` does.
- A step takes 140 ms to draw. `garden_shot` waits until two pictures are the same.
