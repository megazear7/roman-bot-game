# Roman Bot

A small, mobile-first 2D platformer starring a round orange bot in a Roman helmet.
Run along sunny Roman ruins, jump up the stone staircase, slash angry purple slimes
with your gladius and collect shimmering laurel stars. Don't fall into the valley!

Plays in the browser (static HTML + canvas + vanilla JS modules, no build step, no
dependencies). Designed for landscape phones (e.g. Galaxy S24 in Chrome), touch only,
but also playable with keyboard/mouse on desktop.

## How to play

| Action | Touch | Keyboard / mouse |
| --- | --- | --- |
| Move | Drag the joystick (bottom-left) left/right | `A`/`D` or `←`/`→` |
| Jump | Pull the joystick up | `W`, `↑` or `Space` |
| Sword attack | Tap anywhere else (works with a second finger while moving) | `J` or left click |

- **Stars**: +25 points each. Collected stars come back after ~15–20 s; collect all of
  them for a "Stars cleared!" bonus refill. The star counter sits next to the hearts.
- **Slimes**: one sword hit pops a slime for +10 points. Touching one costs a heart.
- **Lives**: 3 hearts. Falling into the gap or touching a slime costs a heart (rightmost
  first): that heart plays a one-shot "heart lost" animation and then disappears. You
  respawn with a moment of invulnerability. Your best score is saved in `localStorage`.

## Run locally

```sh
python3 -m http.server -d docs 8000
# open http://localhost:8000/
```

(Any static file server works. ES modules need http://, not file://.)

## Assets

The original art lives in `source-assets/` (gitignored, not committed). It is far too
large for a phone, so `scripts/optimize-assets` produces small versions in `docs/assets/`
plus `docs/js/asset-manifest.js` (sprite-sheet metadata):

```sh
./scripts/optimize-assets   # needs python3 and ffmpeg; installs Pillow into ./.venv
```

| Source | Original | Optimized output |
| --- | --- | --- |
| `bg-nohearts.gif` (background, no baked-in hearts) | 5.25 MB | `bg.mp4` 526 KB (960x540 H.264 ambient loop) + `bg.webp` 126 KB (poster / fallback) |
| `bg2-raw.png` (screen-2 outpainting, built by `scripts/build_bg2.py`) | — | `bg2.mp4` 630 KB (crf 24) + `bg2.webp` 66 KB (see "Screen 2 background") |
| `char2.gif` (idle loop) | 11.45 MB | `idle.webp` 217 KB (25 frames, 20 fps sprite sheet) |
| `char1.gif` (sword swing) | 6.92 MB | `attack.webp` 115 KB (14 frames sprite sheet) |
| `star.gif` (collectible star) | 8.77 MB | `star.webp` 129 KB (66 frames, 15 fps, 88 px sprite sheet) |
| `heart.png` (lives HUD) | 936 KB | `heart.webp` 3 KB (96 px) |
| `heart-lose.gif` (life lost, plays once) | 675 KB | `heart-lose.webp` 44 KB (28 frames, 25 fps, ~100 px cells, cropped to content) |

Total `docs/` (HTML + CSS + JS + assets) is about 1.9 MB (was ~1.25 MB before
screen 2's background added ~680 KB).

Notes:
- Both character animations are cropped and normalised to the same body size and
  ground-contact point (the GIFs are framed at different scales).
- `heart-lose` is drawn on the canvas from its sprite sheet, so it always plays exactly
  once from frame 0 when a life is lost, aligned with the HUD heart it replaces.
- The background's ambient motion is spread thinly over the whole image, which animated
  WebP handles poorly (~2–2.5 MB), so it is a muted, looping H.264 video under the canvas.
  If the video can't play, the static WebP poster is shown instead.

### Screen 2 background

The second game screen reuses the screen-1 loop's palette as a horizontal continuation.
`scripts/build_bg2.py` builds `docs/assets/bg2.mp4` (630 KB, crf 24) and
`docs/assets/bg2.webp` (66 KB poster) from `source-assets/bg2-raw.png`, a still
outpainting of screen 1:

```sh
.venv/bin/python scripts/build_bg2.py
```

Method: raw is resized to 1024x576, cropped at raw column 200 (its columns 0–199
duplicate screen 1's right edge, so 200 is the first *new* column), warped
piecewise-linearly to fill 1024 columns using `RAW_ANCHORS`
`[(200,0),(445,330),(575,450),(1024,1024)]`, then resized to the 960x540 working size.
Nothing is mirrored or reflected. Tone matching applies a per-channel gain/offset
(measured gain ≈ [1.15, 1.24, 1.25], clipped to 0.85–1.25) so the left edge strip
matches screen 1's right strip. Per frame, a gaussian-smoothed offset makes screen 2's
first columns equal screen 1's last two columns (the animated edge continues across the
join), fading out by x=80; a damped 0.7x ambient residual of screen 1's per-pixel
temporal deviation (edge-masked, fading in over x=0–120) keeps the body subtly alive.
Encoding mirrors `bg.mp4`: fps=100/7 (the GIF's 100x70ms + 50x60ms timing),
scale 960x540 lanczos, hqdn3d, libx264 veryslow at -crf 24 (raised from 20 to stay
under 650 KB).

Measured seam quality (10 frames across the loop): mean |screen1 last column − screen2
first column| = **9.06**, vs the typical mean adjacent-column difference *inside*
screen 1 of **9.27** — i.e. the join is no larger than ordinary content variation.
The stone-ledge top edge (y≈224–227) continues across the join with no vertical line.

## How levels, screens, doors and edge links work

The game starts at `rome.start` in **Ruins of Rome**. To change screens, stand
within 20 px of either edge and push outward for half a second. Releasing,
jumping, moving away or getting hit cancels the hold. The scenery, stars and
slimes slide together for one second while the HUD stays fixed. The player
walks 70 px into the incoming screen, landing at x=70 or x=954. Only visible
videos play. If both loops are ready, the incoming one seeks once to match the
outgoing one. Devices without H.264 use the WebP posters.

[docs/js/screens.js](docs/js/screens.js) holds the map. Each `LEVELS` record
has an `id`, display `name`, a left-to-right list of screen IDs, named `entries`
and two outer `edges`. The screen index in an entry starts at zero within that
level. Both doors and static edge links point to a named entry with
`{ level: 'rome', entry: 'east' }`.

1. An interior edge slides to its neighbour. At either end of the level, a
   static edge link takes priority.
2. Using a door or static link saves the origin on a stack of up to 16 visits.
   A level change fades to black for 0.4 s and back for 0.4 s with the
   destination name. Multiple routes and loops each record their own visits.
3. An unlinked outer edge returns to the most recent origin and removes it
   from the stack. The player faces away from the door or back into the
   screen at an edge. With no history the edge is a wall. Both outer edges
   of Rome currently work this way.

During transitions, player controls and enemy movement pause and the player
takes no damage. Each arrival refreshes the destination's stars and slimes.
Hearts, score, star count and best score carry over. Falling costs a heart and
respawns the player on the side nearest their arrival point. Restarting after
game over clears travel history and begins a fresh run in Rome.

Screen 2 keeps its 131 px gap (x=352–483). To cross heading left, jump from
step A (y=392) onto the limestone step (x=483–575, y=318), then jump left
from near its lip to the high ledge (y=243). This splits the climb into
74 px and 75 px without changing jump speed or gravity.

## How to add a level

1. In `docs/js/screens.js`, add each new screen to `SCREENS` with a unique
   ID. Use `background: { image: './assets/example.webp' }` for a still or
   `{ video: './assets/example.mp4', poster: './assets/example.webp' }` for
   a loop. Paths resolve from the HTML page. Keep media out of the worker
   precache.
2. Use 1024×576 coordinates with y increasing downwards. Set
   `bounds: { left: 0, right: W }`. List solid blocks `{ x0, x1, top }`
   from left to right. Tops support feet, vertical faces block movement
   and spaces between blocks are pits. Optional `stoneBase` draws limestone
   from the top to that y coordinate. Match the floor heights at joins and
   leave safe footing 70 px in from both edges.
3. Give `respawn.left` and `respawn.right` safe feet positions
   `{ x, y, facing }` facing into the screen. Add `stars` as centre positions
   and `enemies: { max, lanes }` with zero-based indices into `solids`.
   Set `doors: []` or supply a record like the following. Door coordinates
   mark the bottom centre. Leave standing room beside the door for returns.
   Door rendering and long-press controls are planned for a later release.

   ```js
   {
     id: 'east-gate', kind: 'gate', x: 260, y: 420, w: 72, h: 120,
     label: 'Ruins of Rome', // optional sprite key goes in sprite
     target: { level: 'rome', entry: 'east' },
   }
   ```

4. Add a record keyed by its ID in `LEVELS`. Replace the sample screen IDs
   and coordinates with your own. Link an existing door or edge to the new
   entry. Leave an edge `null` to allow a return along the route used to arrive.

   ```js
   example: {
     id: 'example', name: 'Example',
     screens: ['example-west', 'example-east'],
     entries: {
       west: { screen: 0, x: 90, y: 420, facing: 'right' },
       east: { screen: 1, x: 934, y: 243, facing: 'left' },
     },
     edges: { left: null, right: { level: 'rome', entry: 'start' } },
   },
   ```

5. Run `node scripts/check-levels.mjs`. The checker validates links,
   standing points and every neighbouring pair in both directions. It uses
   the physics constants from `docs/js/world.js`, limits climbs and gaps to
   80% of the theoretical height and reach (including reduced reach uphill),
   then simulates landings using the game's 120 Hz collision and steering code.

After starting a run, try these console hooks. Teleport resets travel history.
The travel hooks bypass the interaction timing and return false for a missing
route. Rome ships with no doors.

```js
romanBot.location()
romanBot.teleport('rome', 'east')
romanBot.travelEdge('left')
romanBot.travelDoor('east-gate')
```

## PWA (installable, fullscreen)

The slide used to freeze the player's blink on a hidden frame, apply the slide
offset twice and stall slime growth, while clearing all stars could leave the
canvas transparent after a HUD error.
The renderer now keeps the player and slimes visible during the slide, and the
game retries interrupted audio on return or the next gesture.

The service worker tries the network first for the home page, JavaScript modules,
stylesheet and manifest. It saves complete, successful responses and uses a saved
copy only if the network request fails. Installation also saves the five app
icons, but all image, video, audio and range requests bypass the worker during
play. The worker provides no offline copy of sprites or backgrounds.

Activation clears previous Roman Bot caches. Updates take effect on the next
natural page load without interrupting play (bump `CACHE_VERSION` in `docs/sw.js`
for each release).

## Tests

The two Node checks need no installed packages. The travel test drives the
engine through edge holds, both slides, a fall, a westbound crossing of
screen 2 and a loop using temporary door and edge data.

```sh
node scripts/check-levels.mjs
node scripts/test-travel.mjs
```

To run both checks and the Playwright smoke test, use Node 20+ and Python 3.

```sh
npm ci
npx playwright install chromium
npm test
```

The smoke test serves `docs/` locally and exercises touch and keyboard input,
combat, stars, hearts, both slides, game over, restart and PWA behaviour.
It also checks poster fallback, still images and a door round trip under
`/roman-bot-game/`. Screenshots go to `test-results/` (gitignored).

## Hosting

Deployed to GitHub Pages by the Actions workflow `.github/workflows/pages.yml` on every
push to `main` (or manually via "Run workflow"). It uploads `docs/` as the Pages artifact
(`docs/.nojekyll` disables Jekyll). In the repo settings, Pages → Source must be
"GitHub Actions". Live at https://megazear7.github.io/roman-bot-game/. All asset paths
are relative, so it works under `/roman-bot-game/`.

### Deploy previews

Every pull request also gets a live preview on Netlify, deployed by
`.github/workflows/netlify-preview.yml`. The workflow publishes `docs/` (no build step)
with the Netlify CLI under an alias `pr-<PR number>`, and posts/updates one sticky
comment on the PR with the preview URL. `netlify.toml` sets the publish directory and
sends `X-Robots-Tag: noindex` headers so previews are never indexed.

**GitHub Pages remains the production deploy** — only `main` is pushed there; previews
never touch it.

To enable previews, add two repository secrets:

| Secret | Value |
| --- | --- |
| `NETLIFY_AUTH_TOKEN` | A Netlify personal access token from https://app.netlify.com/user/applications |
| `NETLIFY_SITE_ID` | `8e1eb80f-a1cf-4a49-84d1-43374c572e9f` |

Without these secrets (or on PRs from forks, where secrets aren't available) the
workflow is a clean no-op: it logs a `::notice::` and succeeds.
