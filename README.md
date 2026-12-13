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

## Screens (how to add one)

Level 1 is data-driven: `docs/js/screens.js` holds one entry per 1024x576 screen.
Each entry defines:

- `id`, `background: { video, poster }` (file names under `./assets/`)
- `solids`: walkable blocks `{ x0, x1, top }` — the top is walkable and the
  vertical faces at `x0`/`x1` are solid walls (physics in `docs/js/world.js`)
- `gap`: `[x0, x1]` horizontal span with no floor (falling in costs a heart)
- `bounds`: `{ left, right }` world bounds (walls where they meet the world edge)
- `spawn`: player entry/respawn point
- `stars`: star centre positions
- `enemies`: `{ max, lanes }` — slime setup; `lanes` index into `solids`, and
  slimes patrol only within their own lane's x-range, turning at lane edges

The engine (`docs/js/game.js`) reads everything from the current screen's
definition: physics, collisions, enemy spawning, star placement/respawn, falling
into the gap and respawning. **To add a screen 3**: append an entry to `SCREENS`
in `docs/js/screens.js` and add its background (video + poster) to the asset
pipeline (`scripts/build_bg2.py` shows the recipe for a continuation background).
No engine code changes are needed.

Screen 2's geometry (measured from its background, in the 1024x576 world space):
a high left ledge (top y=243, x 0–352) continuing from screen 1's highest step,
a gap (x 352–483), step A (top y=392, x 483–720), step B (top y=325, x 720–836)
and step C (top y=243, x 836–1024). Its vertical faces are solid walls. Screen 2
has 7 stars and up to 4 slimes (2 on the left ledge, 1 each on steps A and C).

### Slide transition

While the player stands within 20 px of the right edge of a screen that has a
next screen and holds right for 0.5 s continuously (the timer resets if they
release, jump, get hurt or move away), a ~1 s eased slide transition starts:
the current background and everything on it slide out to the left while the next
screen's background and its own stars/enemies slide in from the right, as one
continuous strip. The player auto-walks right during the slide and ends at
x≈70 on the new screen's left ledge. Input is locked, enemy AI is frozen and the
player is invulnerable for the slide; score, hearts, star counter and best score
persist. The last screen's right edge is a wall (no transition). Game over →
"Tap to restart" resets to screen 1 with fresh state.

During the slide both background videos are visible and kept frame-locked (the
incoming video's `currentTime` is matched to the outgoing one's). Only the
on-screen videos play; the other is paused. All backgrounds are preloaded during
loading so the slide never stutters. If a video can't play (e.g. headless
Chromium), the WebP poster is shown instead.

## PWA (installable, fullscreen)

The game is an installable PWA: `docs/manifest.webmanifest` (display `fullscreen`,
192/512 icons + maskable variants + apple-touch-icon in `docs/icons/`) and a service
worker (`docs/sw.js`) that precaches the app shell (HTML/CSS/JS, manifest, icons,
webp posters) and serves it offline. `main.js` registers the SW with a relative URL,
so it works under both the GitHub Pages sub-path and the Netlify preview root.

**Known limitations:**
- **Video files are not cached by the service worker** — requests with a `Range`
  header, `destination: video|audio`, and URLs ending in `.mp4/.webm/.mp3/.ogg/.wav/.m4a`
  bypass the worker entirely and always go to the network. So the animated video
  backgrounds need a network connection on every load (the static webp posters *are*
  cached, and are also used full-viewport as the blurred backdrop, so offline the game
  still looks right).
- iOS Safari has no `display-mode: fullscreen`; the best it can do is
  `apple-mobile-web-app-capable` (standalone).
- Chrome only goes fullscreen when installed, or via the first-tap fullscreen
  request in `main.js` (which may be blocked/ignored in some contexts).
- The first load needs network: the service worker can only serve the app offline
  after it has installed and precached.
- **Bump `CACHE` in `docs/sw.js` on every release** that changes `docs/`; old
  caches are deleted on activate.

## Smoke test (optional)

```sh
npm i --no-save playwright && npx playwright install chromium
node scripts/smoke-test.mjs
```

It serves `docs/` locally, emulates a 915x412 touch phone and checks start, joystick move,
jump, multi-touch attack, falling into the gap, star pickup, the slide transition to
screen 2 (hold right at the edge), screen 2's gap/edges, game over/restart and the
portrait overlay. Screenshots go to `test-results/` (gitignored).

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
