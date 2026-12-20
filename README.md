# Last Legionary

A small, mobile-first 2D platformer starring a round orange bot in a Roman helmet.
Run along sunny Roman ruins, jump up the stone staircase, slash angry purple slimes
with your gladius and collect shimmering Roman coins. Don't fall into the valley!

Plays in the browser (static HTML + canvas + vanilla JS modules, no build step, no
dependencies). Designed for landscape phones (e.g. Galaxy S24 in Chrome), touch only,
but also playable with keyboard/mouse on desktop.

## How to play

| Action | Touch | Keyboard / mouse |
| --- | --- | --- |
| Move | Drag the joystick (bottom-left) left/right | `A`/`D` or `←`/`→` |
| Jump | Pull the joystick up | `W`, `↑` or `Space` |
| Wall jump | Push the joystick away from the wall while touching it in midair | Press the direction away from the wall with `A`/`D` or `←`/`→` |
| Sword attack | Tap anywhere else (works with a second finger while moving) | `J` or left click |
| Enter a door | Stand at the door and hold the sprite, its ring or the right half of the screen for about a second | Hold `E`, `↓` or `S`, or click and hold |
| Use a slotted ability | Hold its button to the right of Menu for about 0.6 seconds | Hold `Q` for slot 1 or `R` for slot 2, or click and hold its button |
| Open the menu | Tap **Menu** in the top-right | Press `Escape` |
| Open or close inventory | Tap **Inventory** beside **Menu**, then **Close** in the panel | Press `I` to toggle or `Escape` to close |

A wall jump sends you back away from a solid ledge and a little higher than a
regular jump. Land before you can wall jump again.

- **Bow & Arrow** is free at either of two locations. In the **Deep Catacombs**
  (second dungeon beneath Rome), climb to the middle stone ledge on screen 3,
  one step below the coin. In **Alpine Heights**, look on the snowy ledge
  before the first coin on screen 6, the last screen before the pass to Gaul.
  Collecting either bow removes the other. Hold a slot to aim at the nearest
  visible enemy on either side. Arrows follow that enemy until it disappears
  or the shot hits a solid surface. With no target you fire straight ahead.
  Each shot uses one arrow and recharges in three seconds. Your quiver holds ten arrows.
- **Barbed Arrow** on the east end of the meadow rope bridge in Mountain Pass
  to Gaul 2 permanently raises bow damage from one to two per shot.
- **Merchants** sell replacement arrows for five coins each. Look for Lucius
  on the stepped road in Italian Countryside 3 and Flavia near the east end
  of Augusta Emerita 1. Alexandria, Avitus in Gaul and the Imperial Fabrica
  also sell arrows after you learn the bow.
- **Ability rings** fill gold as the ability recharges. Hold on or just below
  the icon to fill the white outer ring. A turquoise arc tracks an active effect.
  The number beside the bow counts arrows. Choose slots in Menu → Abilities.
- **Settings** contains Controls and Sound. Volume is saved on this device.
  Move the slider to zero for silence.
- **Coins** give 25 points each. Once collected, a coin stays gone when you
  revisit a screen or respawn after losing a heart. Starting a new run restores
  every coin. The counter next to the hearts shows the spendable balance.
- **Slimes** pop for +10 points when you hit them with your sword or land on top
  of them. A stomp gives you a small bounce and protects your hearts. Side
  contact costs a heart.
  New slimes spawn at least 230 world pixels from the bot and its active
  respawn point. If the game finds no safe spot, it tries again later.
- **Sword attacks** play one of four randomly selected swipes, with no immediate repeats.
- **Lives**: 3 hearts. Falling into the gap or touching the side of a slime costs a heart (rightmost
  first): that heart plays a one-shot "heart lost" animation and then disappears. You
  respawn with a moment of invulnerability. Your best score is saved in `localStorage`.

Stand still with the controls released and the bot plays one of four idle
animations after 3–5 seconds, then waits 3–7 seconds before the next. Consecutive
animations differ, and using the controls interrupts playback.

### Collectible hearts

Floating hearts sit along some routes and take a jump to reach. Touch one with fewer
than three lives to restore a life. At three lives it looks dimmer and stays
available for later.

Collected hearts stay gone through travel, individual hits, and reloading
while the bot is alive. Losing the last heart makes every heart pickup
available again when you tap to restart.

### Victory flags

Stand at a checkpoint flag and use the door controls. The Alpine Heights flag
is on its last screen.
Hold `E`, `↓` or `S`, or press and hold the flag, its ring or the right half of
the screen. Hold for about a second until the ring fills and **Checkpoint saved**
appears. After game over, **Tap to restart** takes you to that slot's last
flag and resets its lives, coin and heart pickups, and score for the next run. Death
costs half your wallet, rounded down (5 coins costs 2). The HUD counts down to
the remaining balance when you restart. Without a saved flag, you restart in Rome.

### Menus and saved games

Last Legionary opens to the main menu over the original Rome scenery. **New Game**
creates a fresh slot in Rome. **Continue** opens the most recently saved slot
and **Load Game** lists all slots. Each slot gets a unique Roman-themed name
drawn from 48 adjectives and 48 nouns. Use **Delete** beside a slot and confirm
to remove it. Deleting the active slot ends that run and returns to the main menu.

In play, **Menu** or `Escape` pauses the game and cancels any held controls.
Your current **Score** and **Coins** appear in a marble-and-gold plaque at
the top of the pause menu. The playfield HUD shows your hearts and coin total.
Use **Resume** or `Escape` to resume play, **Main Menu** to return to the title
screen, **Start a New Game** to start a fresh run, or **Load Game** to open
another slot. In either menu, choose **Settings** for **Controls** and **Sound**.
The volume slider saves the device preference from 0% to 100%.
The title uses a nine-second animated GIF made from the existing Rome loop.
Reduced motion selects the original still. The title instrumental, *The Aqueduct*,
is an original synthesized piece with plucked strings, a reed melody and a soft
drum. It starts after a browser gesture, follows the saved volume and stops
when the game opens. It contains no third-party samples.

Open **Journal** from the pause menu to see the current slot's story clues in
discovery order, including the intro and Holy Grail parchments once they have
appeared. Select a title to reread the full parchment, then use **Back to
Journal** or `Escape` to return to the list. Older slots recover known clues in
the order recorded in their saved story history.

The game autosaves on arrival after a screen transition, when you claim a flag
or pickup, take damage, make a purchase, or see the general's offer. It also
saves at game over, when you open the pause menu, and when the page
goes into the background. Each slot in `localStorage` (`romanBot.saves.v1`)
holds the level and screen, a safe landing position and facing, respawn point,
lives, score, the spendable coin balance, coin and heart pickups, the last flag,
inventory and shield condition, learned abilities, both ability slots, remaining
ability and recharge time, the arrow count, the one-time offer, return route history,
unlocked routes, discovered ports, the Northman’s defeat, and the current screen's enemy roster and respawn timer. Airborne saves load at the
screen's respawn point. Enemies on other screens still spawn as you enter.
Saves belong to the current browser and site. If storage is unavailable,
changes last for the current session.

The first launch imports the old checkpoint and collected-heart keys into a
named slot if either contains progress. The old global best score still applies
across slots.

In the pause menu, **Return to Checkpoint** costs one third of your current
coins, rounded down. Activate a flag first. **Return to Rome** spends all
your coins and resets your restart point to the first street. Both show the
exact fare before confirmation, can cost zero and keep other progress.

During the hunt for the Northman, the Pict chief offers passage to Ostia
for 30 coins after his briefing. Decline and speak to him again any time
before defeating the Northman. The later family voyage and 20-coin fare
are separate.

### Inventory, armor, and the Holy Grail

Open **Inventory** during play to see the items the current save is carrying.
The parchment panel pauses the game and releases held movement, attacks, and
door holds until it has closed. Reduce Motion skips the panel animation and
keeps the Grail's glow steady.

On Alpine Heights screen 3, hold at the east end of the bridge at
`(944, 316)` to enter **The Hollow of the Lost Legion**. Cross six rooms
each in the Hollow, Gallery of Ice and Legion Forge. Hold at the east
passage on each sixth screen to go deeper. Collect the bronze armor at the
golden eagle in `legion-forge-6`. Follow the west stairs on each first
screen back to the Heights. The old flag on Heights 1 has been retired.

Bronze armor appears in Inventory and puts a shield icon over the last
heart. The shield absorbs one point of damage when a hit would take the
last heart. Egyptian Armor adds a shield on the second-to-last heart when you own both
sets. If you find Egyptian Armor first, it protects the last heart until you collect
Bronze Armor. A two-point hit uses one point to break the shield and then applies its
remaining damage. Game-over restarts restore both owned shields. The merchants in
Alexandria and Gaul repair one broken shield per purchase for 5 coins, starting with bronze
if both are broken.

Each slot saves the IDs it owns in `inventory` and its one-time world pickups
in `collectedItems`. The two lists start empty on older saves and survive
checkpoint restarts. Picking up the Grail autosaves both lists and its story
ID together, so the Grail stays gone after it is given away.

From the normal Rome start, travel right through `screen-1`, `screen-2` and
`rome-3` into `rome-4`. Climb the terraces and hold at **Dungeons under Rome**
near the right edge. Head east from `dungeon-1` to `dungeon-6` and hold at
**Deep Catacombs**. Head east from `dungeon2-1` to `dungeon2-6` and hold at
**The Abyss Crypts**. Cross the chasms heading east from `dungeon3-1` to
`dungeon3-6`. In the last chamber, jump into the gold glow between the floating
heart and the checkpoint flag. The Grail's world position is `(912, 156)`.

The pursuit starts in the Italian countryside (`fields-1`), where a farmer
points north. A rumor at Ostia (`docks-2`) sends the player to Alexandria,
where the final screen (`alexandria-6`) turns the trail back toward Gaul.
The first mountain pass screen (`gaul-pass-1`) points to the coast, and a sailor in
Carthage (`carthage-1`) tells of a ship to Britain and a Roman general
who can grant passage for a price. He takes the Grail at the Gaul harbour.

Register items in [docs/js/items.js](docs/js/items.js) and place one-time
pickups in a screen's `items` array with an item `id`, `x`, `y`, and
optional pickup `story`. In [docs/js/game.js](docs/js/game.js),
`giveItem(game, id)` and `removeItem(game, id)` update ownership and
autosave on success. `handoffItem(game, npc, id)` consumes an owned item
when `npc.requestedItem` matches. Call it from a future NPC interaction
after checking proximity and dialogue.

### Abilities and optional quests

Open **Menu → Abilities** to equip up to two different abilities. Your first
ability goes into the first slot. Select an equipped slot to clear it or move
an ability to the other slot to swap them. Hold the icon beside Menu for 0.6
seconds, or use `Q` and `R` on a keyboard. Each ability keeps its own recharge
when you change slots. Timers pause with the game. Wait for an active effect
to end before using another ability. The Journal records each new ability.
Older saves keep their original slot and any remaining recharge. Bow owners
without an arrow count start with ten arrows once, including those who found
the bow in the countryside.

| Ability | Effect | Duration | Recharge | Where to learn it |
| --- | --- | --- | --- | --- |
| Bow & Arrow | Track the nearest visible enemy for one damage, or two with Barbed Arrow. | Instant | 3 seconds | Pick up the bow in `dungeon2-3` or `alps-heights-6`. |
| Spectral Dash | Rush forward 150 pixels along the ground or through the air. Start holding before jumping. | 0.2 seconds | 8 seconds | Collect the helmet in `chasm-6`. |
| Ward of the Sibyl | Prevents all damage. Falls return you to safe ground. | 20 seconds | 90 seconds | Speak with the Sibyl in `sibyl-cave-2-3`. |
| Healing Draught | Restores one missing heart. | Instant | 60 seconds | Buy for 100 coins from the merchant in `alexandria-2`. |
| Fleet Foot | Increases run speed by 35%. | 15 seconds | 45 seconds | Buy for 100 coins from the merchant in `alexandria-2`. |
| Legion Standard | Doubles sword and stomp damage. | 12 seconds | 60 seconds | Recover the standard in `hadrians-wall-2` and return it to the signifer in `hadrians-wall-1`. |

The **Cave of the Sibyl** branches from `fields-2`, east of the path to Ostia
on the same countryside screen. Hold **Follow the road to Cumae** at
`(600, 448)`. Cross three upper galleries and take the stairs in
`sibyl-cave-1-3` to three lower galleries. The Sibyl waits in the last chamber.
The stairs at the west end of each depth lead back. A steady golden glow shows
when the Ward is active.

Enter the **Imperial Fabrica** from `treverorum-1` at `(671, 477)` and speak
with the master smith in `fabrica-1`. Enter the iron mine from
`silva-hercynia-2` at `(598, 452)`. The mine has three upper galleries and
three lower galleries, with ore in `mine-2-3`. Each depth has stairs back at
its west end. Return the ore to the master smith for the **Gilded Lorica**.

The Masada lorica adds one shield, while the Gilded Lorica covers all three heart
slots by itself and takes over as soon as the smith gives it to you. Each shield
absorbs one point of damage and can be repaired for five coins at the Fabrica
or the Alexandria merchant. A checkpoint restart restores all three shields.

### The Sack of Rome

**New Game** opens on a flat street with the backdrop from Rome's third screen.
The bot's wife and two kids stand in the middle of the street. Purple slimes
enter from the left, and his wife calls “No, stop!” as he moves to intercept them.
His daughter cries “Daddy!” when he's knocked down, and his son yells “Help me!”
as the slimes drag the family away to the right. When the bot stands, a parchment
explains what happened. Tap **Continue** or press `Enter` or `Space`, then walk
right to collect the helmet and shield. Follow **Find your family →** and walk off the right edge to begin
normal play at the usual Rome starting point. The prologue has no active
enemies or pits. The shield is cosmetic. **Skip Intro** starts normal play
with the same equipment.

The slot stores `introDone: false` during the prologue and switches it to
`true` once you finish or skip. **Continue** and **Load Game** resume an
unfinished prologue at the normal start with equipment and mark it complete.
Saves from before the prologue keep their saved location and appearance.
Reduce Motion shortens the scripted beats, shows the family dialogue in still
poses, and removes the parchment and exit animations.

### Adding story pop-ups

Add a `stories` array to a screen in [docs/js/screens.js](docs/js/screens.js).
Each record needs a globally unique `id`, a `title`, and `text`. A story
with no `at` opens on entry after the screen transition. Use
`at: { x: 190, y: 420, radius: 26 }` to open it when the player's feet
enter a circle in world coordinates. The prologue uses the starting screen's
`introStory` record at the end of its scripted sequence.

The parchment pauses the game, clears held controls, and keeps input locked
through dismissal. The game autosaves its ID in that slot's `storiesSeen`
array when the parchment first opens, so revisits, reloads and restarts
after game over preserve the record. Use **Story** beside **Inventory** and
**Menu** to reread a screen's clue once you have seen it. The prologue
parchment can also be reread from the starting screen after it has played.

## Run locally

```sh
python3 -m http.server -d docs 8000
# open http://localhost:8000/
```

(Any static file server works. ES modules need http://, not file://.)

## Assets

The original art lives in `source-assets/` (gitignored, not committed). It is far too
large for a phone, so `scripts/optimize-assets` produces small versions in `docs/assets/`
plus `docs/js/asset-manifest.js` for the game.

```sh
./scripts/optimize-assets --levels   # surface level art and manifest only
./scripts/optimize-assets --dungeon  # dungeon WebP rooms, stairs and skeleton sheets
./scripts/optimize-assets --dungeon-depths  # Deep Catacombs and Abyss Crypts WebPs
./scripts/optimize-assets --alps     # Alpine cave WebPs, stairs and frost bot sheet
./scripts/optimize-assets --mountain-trails  # Alpine Heights and Gaul pass WebPs
./scripts/optimize-assets --gen4     # armor, shield, merchant, general and soldier WebPs
./scripts/optimize-assets --gen5     # northern backgrounds, enemies, quest art and glowing blade sheets
./scripts/optimize-assets --gen6     # Judaea backgrounds and sprites
./scripts/optimize-assets --gen7     # Hispania backgrounds, sprites and current placeholders
./scripts/optimize-assets --gen8     # Germania backgrounds, sprites and current placeholders
./scripts/optimize-assets --gen9     # ability and side quest backgrounds, sprites and current placeholders
./scripts/optimize-assets --gen10    # ten revised rooms, twelve underground rooms and the dash icon
./scripts/optimize-assets --gen11    # Rome, Ostia, Alpine, Hollow and Pict Lands paintings
./scripts/optimize-assets --terrain-redesign # the 18 revised terrain paintings
./scripts/optimize-assets --egypt    # Egypt backgrounds, ship, entrances and scarab
./scripts/optimize-assets --north-africa  # Carthage backgrounds
./scripts/optimize-assets --rhine   # Rhine frontier backgrounds
./scripts/optimize-assets --coasts  # Gaul and Britain coasts, the Wall and replacement monsters
./scripts/optimize-assets --wounded  # wounded enemy sheets and manifest
./scripts/optimize-assets --hearts   # collectible heart sprite sheet, sound and manifest
./scripts/optimize-assets --coins    # draw and optimize the Roman coin sheet
./scripts/optimize-assets --idle     # optional player idle sheets and manifest
./scripts/optimize-assets --sounds   # copy the sword swipe MP3s and update the manifest
./scripts/optimize-assets            # rebuild all asset groups
```

Use Python 3.10+ and ffmpeg with libx264 and libmp3lame. The wrapper installs Pillow and
NumPy in `.venv/`. For a level rebuild, put the ten original JPEGs in
`source-assets/levels/` as `<output-stem>-raw.jpg` and keep the existing
manifest and `bg2` pair in place. The dungeon rebuild uses six room PNGs,
`stairs-down-raw.png`, `skeleton-2hp-raw.png`, and `skeleton-3hp-raw.png` from
`source-assets/dungeon/` and also runs as part of a full build.
The deeper dungeon rebuild takes `dungeon2-1-raw.png` through
`dungeon2-6-raw.png` and `dungeon3-1-raw.png` through `dungeon3-6-raw.png`
from `source-assets/dungeon-depths/`. It produces twelve 960×540 WebPs,
aligns the outer shelves and blends adjacent edge colours within each depth.
The Alpine rebuild uses `alps-cave-1-raw.png` through `alps-cave-6-raw.png`,
`stairs-up-raw.png`, and `frost-bot-raw.png` from `source-assets/alps/`.
It resizes each cave to 960×540, aligns the shelf between rooms four and five,
and blends the adjoining edge colours using the same method as the dungeon.
The full build also runs the Alpine rebuild.
The mountain trail rebuild reads six PNGs each from `source-assets/alps-heights/`
and `source-assets/gaul-pass/`, named `<level>-<screen>-raw.png`. It writes twelve
960×540 WebPs, aligns the trail at screen boundaries and blends adjoining edge
colours, including the join at the summit col. It also runs as part of a full build.
The Egypt rebuild reads six PNGs for each of `alexandria`, `desert`, `pyramids`,
`pyramid-d1`, `pyramid-d2` and `pyramid-d3` from `source-assets/egypt/`, named
`<level>-<screen>-raw.png`. The same folder supplies `ship-doorway-raw.png`,
`pyramid-entrance-raw.png`, `stairs-down-sand-raw.png` and `scarab-bot-raw.png`.
The build writes 36 seam-matched 960×540 WebPs, trims the four transparent
sprites, and registers them in the manifest. The full build includes Egypt.
The North Africa rebuild reads `carthage-1-raw.jpg` through `carthage-5-raw.jpg`
from `source-assets/northafrica/`. It aligns the foreground walkway and blends
the four seams, then writes and registers five 960×540 WebPs. Both quays reuse
Egypt's transparent gangplank sprite. The full build includes Carthage.
The Rhine rebuild reads `forest-1-raw.jpg` through `forest-5-raw.jpg` from
`source-assets/rhine/`. It aligns the foreground path, blends all four seams,
and writes and registers five 960×540 WebPs. The full build includes the Rhine.
The coast rebuild reads five JPEGs each for `gaul-coast`, `britain-coast`, and
`hadrians-wall` from `source-assets/coasts/`. It writes fifteen 960×540 WebPs,
aligns the foreground lips, and blends the seams, including the land route
from Britain to the Wall. It also trims and scales the three regional enemies
and Roman general from that folder and the mummy, scarab wound and Rhine sprites
from `source-assets/monsters/`. The full build includes these assets.
The Gen 5 rebuild reads the 32 background JPEGs and 12 transparent sprite PNGs
in `source-assets/gen5/`. It aligns the foreground edges, blends adjacent rooms
and writes 960×540 WebP backgrounds. The sprites are tightly cropped and resized
for the game. The rebuild also makes glowing blade variants of the existing
standing, idle and attack sheets. The game requests those variants near the magic
sword pickup or when loading a slot that already owns it.
The terrain redesign reads `<screen-id>-raw.png` from
`source-assets/terrain-redesign/`. It resizes the paintings to 960×540 and
encodes them at WebP quality 82. Each painting is processed independently.
Full builds and the original level art rebuilds apply these sources last
when they are present.

The wounded rebuild reads five `*-dmgN-raw.png` files from `source-assets/wounded/`
and writes transparent WebP sheets with the corresponding intact sprite's scale,
anchor and six-frame bob. This target can run with just the wounded sources and
the existing manifest. The full build also generates these sheets.
Keep the source directory out of Git.

| Source | Original | Optimized output |
| --- | --- | --- |
| `bg-nohearts.gif` (background, no baked-in hearts) | 5.25 MB | `bg.mp4` 526 KB (960x540 H.264 ambient loop) + `bg.webp` 126 KB (poster / fallback) |
| `bg2-raw.png` (screen-2 outpainting, built by `scripts/build_bg2.py`) | — | `bg2.mp4` 630 KB (crf 24) + `bg2.webp` 66 KB (see "Screen 2 background") |
| `char2.gif` (idle loop) | 11.45 MB | `idle.webp` 217 KB (25 frames, 20 fps sprite sheet) |
| `idle/idle1.gif` through `idle/idle4.gif` (one-shot idles) | 29 MB total | Four transparent WebP sheets (~1 MB total), loaded in the background after startup |
| `char1.gif` (sword swing) | 6.92 MB | `attack.webp` 115 KB (14 frames sprite sheet) |
| `scripts/draw_roman_coin.py` (Pillow drawing) | — | `coin.webp` (19 frames, 12 fps, 88 px sprite sheet) |
| `heart.png` (lives HUD) | 936 KB | `heart.webp` 3 KB (96 px) |
| `heart-lose.gif` (life lost, plays once) | 675 KB | `heart-lose.webp` 44 KB (28 frames, 25 fps, ~100 px cells, cropped to content) |
| `hearts/floating-heart.gif` (extra life) | 665 KiB | `floating-heart.webp` 109 KiB (41-frame sheet for the floating heart and the +1 animation) |
| `hearts/gain-life.wav` (extra life sound) | 129 KiB | `gain-life.mp3` 6 KiB (mono, played through Web Audio) |
| `sounds/sword-swipe-1.mp3` through `sounds/sword-swipe-4.mp3` | 56 KiB total | Copied as-is to `docs/assets/sounds/` and played through Web Audio |

### Level art

Level images live directly in `docs/assets/`. Several surface screens reuse
their levels' paintings, sometimes mirrored, with different limestone steps,
coins and slime lanes. Door sprites use `door-<kind>`.

| Output | Format | Size |
| --- | --- | --- |
| `rome-3.mp4`, `rome-3.webp` | 960×540 H.264 loop and WebP poster | 421 and 105 KiB |
| `fields-1.webp` through `fields-3.webp` | 960×540 stills | 112–115 KiB each |
| `docks-1.webp` through `docks-3.webp` | 960×540 stills | 90–105 KiB each |
| `door-gate.webp`, `door-sign.webp`, `door-boat.webp` | transparent WebP at twice the display size | 14–56 KiB each |
| `alps-cave-1.webp` through `alps-cave-6.webp` | 960×540 stills | 119–157 KiB each |
| `door-stairs-up.webp`, `frost-bot.webp` | cropped transparent WebPs, with six bob frames for the frost bot | 38 and 57 KiB |

`scripts/build_levels.py` matches the edge colours and copies 24 columns
from the left neighbour before compression. The renderer crops the shared
strip once. The next 160 columns blend into the new painting with a smoothstep
curve. The stills reserve extra scenery beyond each outgoing edge. The fork's
road is lifted to meet the terrace. Rome 3 aligns the overhanging branch and
reuses the motion and encoding settings of `bg2.mp4`. Both encoded loops
have 143 frames at 100/7 fps and run for 10.01 seconds. The door key uses
the median colour from four corner patches, removes spill and trims the alpha
bounds before resizing.

Notes:
- The player sprite sheets are cropped and aligned to the same body size and
  ground-contact point.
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

Your first run starts at `rome.start` in **Ruins of Rome**. To change screens, stand
within 20 px of either edge and push outward for a quarter of a second. Releasing,
jumping, moving away or getting hit cancels the hold. The scenery, coins and
slimes slide together for one second while the HUD stays fixed. The player
walks 70 px into the incoming screen, landing at x=70 or x=954. Only visible
videos play. If both loops are ready, the incoming one seeks once to match the
outgoing one. Devices without H.264 use the WebP posters.

The title loads the starting poster and essential sprites. The remaining
Rome screens load next. Entering another level requests its destination
first, then the other screens in that level. Slides wait for the incoming
still or poster and door sprites to decode. A slow level change holds at
black with a loading hint until the destination is ready.

### Map and routes

The table lists routes near each end of a level. Hold the marked sign, stairs
or entrance to travel between levels. Walking to the edge normally changes
screens only within a level.

| Level | Screens from west to east | Entries | West route | East route |
| --- | --- | --- | --- | --- |
| Ruins of Rome (`rome`) | `screen-1`, `screen-2`, `rome-3`, `rome-4`, `rome-5` | `start`, `tiber`, `ostia-road`, `gate`, `stairs-down` | wall | wall |
| Italian Countryside (`fields`) | `fields-1`, `fields-2`, `fields-3`, `fields-4`, `fields-5` | `west`, `ostia-path`, `stairs-up` | `rome.gate` | wall |
| Port of Ostia (`docks`) | `docks-1`, `docks-2`, `docks-quay`, `docks-cranes`, `docks-3` | `west`, `boat`, `east`, `egypt-ship`, `stairs-down` | `fields.ostia-path` | `rome.ostia-road` |
| Dungeons under Rome (`dungeon`) | `dungeon-1` through `dungeon-6` | `west`, `stairs-down` | `rome.stairs-down` | wall |
| Deep Catacombs (`dungeon2`) | `dungeon2-1` through `dungeon2-6` | `west`, `stairs-down` | `dungeon.stairs-down` | wall |
| The Abyss Crypts (`dungeon3`) | `dungeon3-1` through `dungeon3-6` | `west`, `stairs-down` | `dungeon2.stairs-down` | wall |
| Ossuary of the Watch (`ossuary`) | `ossuary-1` through `ossuary-6` | `west`, `stairs-down` | `dungeon3.stairs-down` | wall |
| Chasm of the Dead (`chasm`) | `chasm-1` through `chasm-6` | `west` | `ossuary.stairs-down` | wall |
| Forgotten Legion Vault (`vault`) | `vault-1` through `vault-6` | `west`, `stairs-down` | `docks.stairs-down` | wall |
| Sunken Aqueduct (`aqueduct`) | `aqueduct-1` through `aqueduct-6` | `west` | `vault.stairs-down` | wall |
| Alpine Mountain Caves (`alps`) | `alps-cave-1` through `alps-cave-6` | `west`, `stairs-up` | `fields.stairs-up` | wall |
| Alpine Heights (`alps-heights`) | `alps-heights-1` through `alps-heights-6` | `west`, `east`, `armor-cave` | `alps.stairs-up` | `gaul-pass.west` |
| The Hollow of the Lost Legion (`armor-cave`) | `armor-cave-1` through `armor-cave-6` | `stairs`, `stairs-down` | wall | wall |
| Gallery of Ice (`ice-gallery`) | `ice-gallery-1` through `ice-gallery-6` | `west`, `stairs-down` | wall | wall |
| Legion Forge (`legion-forge`) | `legion-forge-1` through `legion-forge-6` | `west` | wall | wall |
| Mountain Pass to Gaul (`gaul-pass`) | `gaul-pass-1` through `gaul-pass-6` | `west`, `coast-road`, `rhine-trail` | `alps-heights.east` | palisade |
| Rhine Frontier (`rhine`) | `rhine-1` through `rhine-5` | `gaul-trail` | wall | palisade |
| Coast of Gaul (`gaul-coast`) | `gaul-coast-1` through `gaul-coast-5` | `mountain-road`, `britain-ship` | wall | wall |
| Coast of Britain (`britain-coast`) | `britain-coast-1` through `britain-coast-5` | `gaul-ship`, `east` | wall | `hadrians-wall.west` |
| Hadrian's Wall (`hadrians-wall`) | `hadrians-wall-1` through `hadrians-wall-5` | `west`, `north-road` | `britain-coast.east` | Wall, use the north road sign |
| The Pict Lands (`pict-lands`) | `pict-lands-1` through `pict-lands-5` | `west`, `east`, `mounds-entrance` | `hadrians-wall.north-road` | `highlands.west` |
| Burial Mounds · Upper Chambers (`burial-mounds-1`) | `burial-mounds-1-1` through `burial-mounds-1-3` | `west`, `stairs-down` | `pict-lands.mounds-entrance` | Wall, use the stairs |
| Burial Mounds · Lower Mounds (`burial-mounds-2`) | `burial-mounds-2-1` through `burial-mounds-2-3` | `west`, `stairs-down` | `burial-mounds-1.stairs-down` | Wall, use the stairs |
| Burial Mounds · Deepest Mounds (`burial-mounds-3`) | `burial-mounds-3-1` through `burial-mounds-3-3` | `west` | `burial-mounds-2.stairs-down` | Wall |
| The Highlands (`highlands`) | `highlands-1` through `highlands-5` | `west`, `east` | `pict-lands.east` | `mountains.west` |
| The Mountains (`mountains`) | `mountains-1` through `mountains-5` | `west`, `east` | `highlands.east` | `north-coast.west` |
| The Pict North Coast (`north-coast`) | `north-coast-1` through `north-coast-5` | `west`, `village-road`, `coastal-travel` | `mountains.east` | Wall |
| The Pict Village (`pict-village`) | `pict-village-1` through `pict-village-3` | `west` | `north-coast.village-road` | Wall |
| Alexandria (`alexandria`) | `alexandria-1` through `alexandria-6` | `ship`, `carthage-ship`, `east` | wall | `desert.west` |
| North Africa · Carthage (`carthage`) | `carthage-1` through `carthage-5` | `ship` | wall | palisade |
| Egyptian Desert (`desert`) | `desert-1` through `desert-6` | `west`, `east` | `alexandria.east` | `pyramids.west` |
| Pyramids of Giza (`pyramids`) | `pyramids-1` through `pyramids-6` | `west`, `entrance` | `desert.east` | wall |
| Pyramid D1 · Sandstone Halls (`pyramid-d1`) | `pyramid-d1-1` through `pyramid-d1-6` | `west`, `stairs-down` | `pyramids.entrance` | wall |
| Pyramid D2 · Tomb Chambers (`pyramid-d2`) | `pyramid-d2-1` through `pyramid-d2-6` | `west`, `stairs-down` | `pyramid-d1.stairs-down` | wall |
| Pyramid D3 · Burial Depths (`pyramid-d3`) | `pyramid-d3-1` through `pyramid-d3-6` | `west` | `pyramid-d2.stairs-down` | sealed chamber |

Stand beside a sign or entrance to see its destination. Hold
until the gold ring fills clockwise. A quick tap still swings the sword.
After 180 ms a held press counts toward entry and the bot stands still.
You can keep your other finger on the joystick. Slimes keep moving, so
release, move away or jump to cancel. Taking a hit also cancels the hold.

When the ring fills, a chime plays and the bot fades into the door over
0.3 seconds. The destination name appears during the level fade. Each
arrival faces the direction set by the entry.
After leaving Ostia westbound, walk east across `fields-2` to return to `docks-1`.
When you enter `fields-2` along the countryside trail, its east edge leads to `fields-3`.

| Screen | Door ID | Label | Destination |
| --- | --- | --- | --- |
| `screen-2` | `ostia-road` | Via Ostiensis - to the Port of Ostia | `docks.east`, facing left |
| `docks-3` | `rome-road` | Road back to Rome | `rome.ostia-road` |
| `docks-1` | `countryside-road` | Path to the Italian countryside | `fields.ostia-path` |
| `fields-2` | `cumae-road` | Follow the road to Cumae | `sibyl-cave-1.west` |
| `fields-3` | `villa-road` | Road to the family villa | `villa.west` after the journey home |
| `rome-3` | `gate` | Porta - to the Italian countryside | `fields.west` |
| `rome-4` | `stairs-down` | Dungeons under Rome | `dungeon.west` |
| `dungeon-6` | `stairs-down` | Deep Catacombs | `dungeon2.west` |
| `dungeon2-6` | `stairs-down` | The Abyss Crypts | `dungeon3.west` |
| `dungeon3-6` | `stairs-down` | Ossuary of the Watch | `ossuary.west` |
| `ossuary-6` | `stairs-down` | Chasm of the Dead | `chasm.west` |
| `docks-cranes` | `stairs-down` | Forgotten Legion Vault | `vault.west` |
| `vault-6` | `stairs-down` | Sunken Aqueduct | `aqueduct.west` |
| `armor-cave-6` | `stairs-down` | Gallery of Ice | `ice-gallery.west` |
| `ice-gallery-6` | `stairs-down` | Legion Forge | `legion-forge.west` |
| `fields-2` | `ostia-path` | Path to the Port of Ostia | `docks.west` |
| `fields-5` | `stairs-up` | Alpine Mountain Caves | `alps.west` |
| `alps-cave-6` | `stairs-up` | Alpine Heights | `alps-heights.west` |
| `alps-heights-3` | `armor-cave` | The Hollow of the Lost Legion | `armor-cave.stairs` |
| `armor-cave-1` | `stairs-up` | Climb back to Alpine Heights | `alps-heights.armor-cave` |
| `gaul-pass-6` | `rhine-trail` | Trail to the Rhine Frontier | `rhine.gaul-trail` |
| `rhine-1` | `gaul-trail` | Trail to the Mountain Pass to Gaul | `gaul-pass.rhine-trail` |
| `gaul-pass-6` | `coast-road` | Road to the Coast of Gaul | `gaul-coast.mountain-road` |
| `gaul-coast-1` | `mountain-road` | Road to the Mountain Pass to Gaul | `gaul-pass.coast-road` |
| `gaul-coast-5` | `britain-ship` | Sail to Britain | `britain-coast.gaul-ship` after the Grail handoff |
| `britain-coast-1` | `gaul-ship` | Sail back to the Coast of Gaul | `gaul-coast.britain-ship` |
| `hadrians-wall-5` | `north-road` | Road to the Pict Lands | `pict-lands.west` |
| `pict-lands-4` | `mounds-entrance` | Descend into the Burial Mounds | `burial-mounds-1.west` |
| `burial-mounds-1-3` | `stairs-down` | Descend to the lower mounds | `burial-mounds-2.west` |
| `burial-mounds-2-3` | `stairs-down` | Descend to the deepest mounds | `burial-mounds-3.west` |
| `north-coast-4` | `village-road` | Road to the Pict Village | `pict-village.west` |
| `docks-1` | `boat` | Barge up the Tiber to Rome | `rome.tiber` |
| `docks-2` | `egypt-ship` | Sail to Alexandria | `alexandria.ship` |
| `alexandria-1` | `ship` | Sail to the Port of Ostia | `docks.egypt-ship` |
| `alexandria-5` | `carthage-ship` | Sail to Carthage | `carthage.ship` |
| `carthage-1` | `ship` | Sail to Alexandria | `alexandria.carthage-ship` |
| `pyramids-6` | `entrance` | Enter the Great Pyramid | `pyramid-d1.west` |
| `pyramid-d1-6` | `stairs-down` | Descend to the Tomb Chambers | `pyramid-d2.west` |
| `pyramid-d2-6` | `stairs-down` | Descend to the Burial Depths | `pyramid-d3.west` |

Hold at the stairs on Rome's fourth screen to enter the catacombs. Walking
left out of the first dungeon room returns you beside the stairs. Rooms
four through six introduce elite skeletons. The second room has a high
floating heart. The sixth has a checkpoint flag and stairs to the Deep Catacombs.

Hold at the stairs in the last Catacombs room to descend into The Abyss Crypts.
Hold at the west stairs in the first room of each depth to return one level up. Both depths offer coins along the route and a heart and hold-to-save
checkpoint flag in the final room. The Grail and flag remain on the east side of the peaceful final Abyss chamber.

For the optional descent, hold at the red-lit passage on the **west** side
of that chamber. Cross the six galleries of the **Ossuary of the Watch**,
then the six rooms of the **Chasm of the Dead**. The glowing helmet on the
final ledge teaches **Spectral Dash**. Each tier has a heart in the third
room, a flag in the sixth and return stairs in the first. The Grail remains
accessible without entering either tier.

At the Port of Ostia, hold by the eagle sign on the fourth screen
(`docks-cranes`). Explore the **Forgotten Legion Vault**, collect the coins
beneath the eagle, then descend to the **Sunken Aqueduct**. Use the west
passages on each first screen to return to the port.

Chasms break up the floors in both depths, and the fifth Catacombs room has a
pit in its lower walkway. A fall costs one heart and returns the bot to safe
ground on the current room's arrival side with brief invulnerability. Collected
items, score and the saved checkpoint carry through a fall. Losing the last
heart ends the run. To climb west out of the second Catacombs room, jump onto
the low stone step, then up onto the shelf. In `dungeon3-5`, use the raised stone platform to
jump back to the west ledge. The Abyss has a stronger vignette, with the
platform lips and actors drawn above it.

The snowy stairs on the western terrace of `fields-5` replace the old Alps
sign. Hold at the arch to climb into the caves. Walk west out of the first
cave to return beside the stairs. Frost bots patrol the snowy stone path.
Jump from the high shelf in cave five to collect the floating heart.

In cave six, hold at the snowy stair arch near the foot of the right-hand
steps to climb into Alpine Heights. The checkpoint flag is farther right.
Walk west out of Heights screen one to return beside the arch. From the
summit col on Heights screen six, walk east to enter the Mountain Pass to Gaul.
Walk west out of Gaul screen one to return to the col. A foreground palisade
blocks the path at the end of Gaul screen six.

Alpine Heights has bridges on screens two, three and five. Jump across
the open chasm on screen four. The floating heart hangs high over the middle
of the gap. Jump from near the bank's lip with a running start to collect it
and reach the far side. In Gaul, the bridge decks on screens two, four and
five support the bot across the ravines and streams. Falls cost one heart
and return the bot to safe footing on its arrival side of the current screen.
Pickups, score and saved checkpoints carry through. The final screens of
both levels have flags, and Gaul's heart floats over the forest path on screen six.
The Heights entrance flag is on the left ledge of screen one at `(125, 460)`.

| Trail | Patrol slots on screens 1–6 |
| --- | --- |
| Alpine Heights | 1, 2, 2, 2, 2, 2 frost bots |
| Mountain Pass to Gaul | 2 frost bots, then 2, 3, 3, 2, 2 slimes |

Patrols stay on the banks and spawn when there's room clear of the bot and stairs.

### Rhine Frontier

Follow the Mountain Pass to Gaul to screen 6. At the foot of the descent,
continue right along the forest path to the wooden sign before the checkpoint
flag. Hold at **Trail to the Rhine Frontier** until the gold ring fills. The
matching sign by the west end of Rhine screen 1 returns you beside the same
Gaul sign.

Head east from the oak-lined riverbank to the frontier palisade. All five
screens are crossable in either direction. Jump onto the raised stone dais
on screen 3, then jump again for the floating heart when you're missing a
life. Hold at the checkpoint flag on screen 5 just before the palisade.

| Screen | Patrol slots | Roman coins |
| --- | --- | --- |
| 1 · Oak riverbank | 1 slime | 3, on the approach to the log, above the log, and on the east path |
| 2 · Stream bridge | 2 slimes | 3, on both banks and above the bridge |
| 3 · Temple clearing | 1 slime, 1 Rhine bot | 3, flanking and above the temple dais |
| 4 · Ruined hut and blue mushrooms | 2 Rhine bots | 3, on both upper paths and the recessed landing |
| 5 · Pine foothills | 1 slime, 1 Rhine bot | 3, along the stone crossing before the flag |

The Rhine's two-hit guard is the Rhine bot. It keeps the frontier patrols
and chase behavior and shows a crack after the first hit.

### Coast of Gaul, Coast of Britain and Hadrian's Wall

From Rome, go right through `screen-1` and `screen-2` to `rome-3`. Hold at
the **Porta** to enter the Italian Countryside. Go right to `fields-5` and
hold at the snowy **Alpine Mountain Caves** stairs on the first terrace.
Cross the caves to `alps-cave-6`, then hold at **Alpine Heights**. Cross
the Heights and walk right from `alps-heights-6` onto `gaul-pass-1`.
Cross `gaul-pass-1` through `gaul-pass-6` heading east. Hold at
**Road to the Coast of Gaul** at `(900, 471)` on the last screen, just past
the checkpoint flag by the palisade. The sign on the west end of
`gaul-coast-1` returns you beside that road sign. Walk west through the
pass to get back to Alpine Heights.

Jump the sea ravine on Gaul coast screen 2 and continue to the harbour on
screen 5, where three Roman soldiers stand guard. **The General's Price**
opens on arrival. The first time you hold to talk to the general, he offers
passage to the Port of Ostia for 20 coins. Accepting deducts the fare and
takes you to the barge landing on `docks-1`. Decline or press `Escape` to
stay. The offer is recorded as soon as it opens and appears once per slot.

Hold the action control beside Avitus on the harbour's west terrace in
`gaul-coast-5` at `(285, 441)`. He restores one missing heart for 10 coins or
repairs one damaged shield for 5 coins.

Hold at the general with the Holy Grail in your inventory to hand it over.
He opens **Sail to Britain** farther right. The Grail pickup and the unlocked
passage persist in that save slot. The gangplank on Britain's landing beach
takes you back to the same harbour.

**Toward the Great Wall** opens on Britain screen 1. Walk right off screen 5
to enter Hadrian's Wall. Walk left off Wall screen 1 to return to Britain.
**Beyond the Wall** opens at the north gate on Wall screen 5, where the sign
leads to the Pict Lands. Hold at the sign just east of the checkpoint flag.
Read each parchment again with **Story**
on its screen or from the pause menu's **Journal**.

| Region | Enemies on screens 1–5 | Coins on screens 1–5 | Heart | Flag |
| --- | --- | --- | --- | --- |
| Coast of Gaul | Slime · Gaul bot and slime · Gaul bot and 2 slimes · 2 Gaul bots and slime · none | 3, 3, 4, 4, 0 | Screen 4, above the camp road | Screen 5, east of the gangplank |
| Coast of Britain | Slime · Britain bot and slime · 2 Britain bots and slime · 2 Britain bots and 2 slimes · 3 Britain bots and slime | 3, 3, 4, 4, 5 | Screen 2, above the lookout path | Screen 5, at the east road |
| Hadrian's Wall | 2, 3, 4, 4, 4 Pict raiders | 3, 4, 4, 5, 5 | Screen 3, below the watchtower | Screen 5, east of the open gate |

### The Pict Lands and the village

Hold at **Road to the Pict Lands** on `hadrians-wall-5` at `(928, 440)`. Walk
west off `pict-lands-1` to return beside that sign. Heading east, cross the five
Pict Lands screens, the five Highlands screens, and the five Mountains screens
to reach the North Coast. The right edges of `pict-lands-5`, `highlands-5` and
`mountains-5` lead into the next region. Each road has a checkpoint flag,
coins and a collectible heart. Jump the exposed ravine on `pict-lands-3`.

The Burial Mounds branch off at the **Descend into the Burial Mounds** stairs
on `pict-lands-4` at `(720, 452)`, toward the right side of the standing-stone
clearing. Cross three rooms at each depth. The stairs near the east end of
`burial-mounds-1-3` and `burial-mounds-2-3` each descend another level.
Walk west out of any first chamber to return beside the entry stairs. Wights
give way to faster, two-damage guardians in larger groups. Flags mark the last
room at each depth. In `burial-mounds-3-3`, jump in front of the green
sarcophagus to touch the glowing **Magic Sword** at `(664, 314)`. It replaces the
gladius with a glowing blade, deals two damage per swing and appears in Inventory.

On `north-coast-4`, hold at **Road to the Pict Village** at `(825, 451)`. Five
friendly villagers flank you on arrival. **The Chief’s Price** sends you to the bottom
of the Great Pyramid for the wild northman who looted the village. Follow the same
road back through Britain and Gaul to reach Ostia. If the one-time passage from the
general is available, it can shorten the return. Otherwise, the Mountain Pass and
Italian Countryside link back to Ostia overland. Use the gangplank in `docks-2` for Egypt.

Once you defeat the Northman, **The Northman Falls** records his defeat. Return to the
chief for **The Gate Opens**, then walk east to the cage by the chief’s hall
in `pict-village-3`. Approach the wife for **Beyond the Rhine**. The children
were taken beyond the Rhine, and the wife can now leave from the jetty. There
are no enemies in the village. Walk west out of `pict-village-1` to return to
`north-coast-4`, then continue east to the jetty on `north-coast-5`.

### Coastal travel

The first visit to the jetty unlocks the coastal network per save slot and plays
the free voyage to Ostia with the wife. She will return home to rebuild while the
hero continues looking for the children. **Home to Ostia** records that farewell
in the Journal. Reduce Motion shows a stationary ship during the short departure.
The game resumes on the raised walkway of `docks-2`. After this voyage,
the Pict chief offers repeatable passage to the barge landing on `docks-1`
for 20 coins.

Visit a port’s screen to discover it. Older slots also recover port discoveries
from the coastal clues already in their Journal. After the first voyage, stand at its
**Book coastal passage** sign and hold the normal action control until the ring
fills. The marble-and-gold menu lists the other ports you’ve discovered in that
save. Choose a destination to pay 50 coins and arrive beside its sign. **Close**
or `Escape` leaves the current port with your coins. The existing gangplanks
still run their normal routes.

| Port | Screen | Booking sign |
| --- | --- | --- |
| Port of Ostia | `docks-2` | Raised walkway at `(651, 338)` |
| Alexandria | `alexandria-1` | Quay west of the Ostia gangplank at `(481, 477)` |
| Carthage | `carthage-1` | Raised harbor parapet at `(550, 354)` |
| Coast of Gaul | `gaul-coast-5` | Between the general and Britain’s gangplank at `(748, 441)` |
| Coast of Britain | `britain-coast-1` | West of the Gaul gangplank at `(68, 452)` |
| Pict North Coast | `north-coast-5` | Below the jetty at `(787, 451)` |
| Caesarea Maritima | `caesarea-1` | West quay at `(304, 432)`, unlocked by the Roman deserter |

### Chapter I · Judaea

After the voyage back to Ostia, follow the Mountain Pass to the Rhine
Frontier. The Roman deserter waits on the low stone crossing of `rhine-5`
at `(480, 482)`, west of the palisade and checkpoint. Hold the action
control by him to learn where Zenon of Tyre took the children. The
conversation adds Caesarea Maritima to the ports for that save. Return
to any booking sign and pay the usual 50 coins to sail to Caesarea.

| Route | Screens | How to proceed |
| --- | --- | --- |
| Caesarea Maritima | `caesarea-1` through `caesarea-5` | Land at the west quay. Follow the dockworker’s clue and head east. |
| Judaean Hills | `judaean-hills-1` through `judaean-hills-5` | Follow the road east into Hierosolyma. |
| Hierosolyma | `hierosolyma-1` through `hierosolyma-5` | Hold the action control beside Zenon at `(498, 492)` on the final screen. |
| Prison of the Praetorium | `praetorium-prison-1-1` through `praetorium-prison-1-3` | Start in the cells with your equipment. Go east and use the cistern stairs. |
| Cisterns | `praetorium-prison-2-1` through `praetorium-prison-2-3` | Go east and hold the action control at the outlet at `(797, 520)`. |
| Wilderness of Judaea | `wilderness-1` through `wilderness-5` | Take the optional road east from Hierosolyma. Hold at the Masada entrance on screen 5. |
| Masada | `masada-1-1` through `masada-1-3`, then `masada-2-1` through `masada-2-3` | Take the stairs to the lower ruins and jump for the Lorica of Legio X Fretensis on the last screen. |

Zenon admits he sold the children to Gibuld, king of the Alamanni, and
signals the city guards. The first capture sets a checkpoint in the
Praetorium cells. At the cistern outlet, Vandal slavers seize the hero
and take him in chains to Hispania. The second capture starts Chapter II
at a checkpoint in the slave ship’s hold. Older saves that ended at the
Caesarea docks can revisit the prison via `hierosolyma-5` and use the
cistern outlet to board the ship.

Each capture parchment offers **Continue** and **Skip scene**. Reduce
Motion shows the captors already in position. Reloading after a capture
parchment has opened resumes with the transfer. The Journal saves each
beat per slot. On a screen with a seen Judaea clue, open **Story** and
choose **Next clue** to read the other Judaea parchments.

The Lorica shields one additional heart, up to three with the two earlier
armor pieces. The merchants in Alexandria and Gaul repair one damaged shield
for five coins. See [PLACEHOLDERS.md](PLACEHOLDERS.md#judaea) for the final Judaea art
and its source filenames.

### Chapter II · Hispania

| Route | Screens | How to proceed |
| --- | --- | --- |
| Hold of the Slave Ship | `slave-ship-1` to `slave-ship-3` | Cross the hold and hold the action control at the hatch on the last screen. |
| Amphitheatre of Augusta Emerita | `emerita-arena-1` | Defeat one gladiator, then two more, then the champion. Hold at the stairs after victory. |
| Arena cells | `arena-cells-1-1` to `arena-cells-1-3`, then `arena-cells-2-1` to `arena-cells-2-3` | Descend to the lower passage, cross the broken floor, and climb out through the drain. |
| Augusta Emerita | `emerita-1` to `emerita-5` | Leave the drain and follow the streets east to the north road. |
| Iter ab Emerita Asturicam | `iter-emerita-1` to `iter-emerita-5` | Follow the road across the high plateau to the mountain approach. |
| Pyrenaei Montes | `pyrenaei-1` to `pyrenaei-5` | Cross the passes and reach the flag at the Gaul-side watch post. |

In the game’s AD 410 story, the warlords who hold Augusta Emerita revive the
gladiatorial games after Honorius’s ban around AD 404. The champion stays defeated
in that save. Victory awards the **rudis**, a wooden sword that marks release from
the arena. It goes into your inventory while your equipped weapon and armor remain
available. [The Royal Armouries on the gladiatorial games](https://royalarmouries.org/objects-and-stories/stories/the-world-of-the-gladiators)

The Journal records each new story when its parchment first opens. Use **Story**
and **Next clue** to reread the chapter’s seen entries. The final crossing
automatically saves a checkpoint at the enemy-free watch post on `pyrenaei-5`.
Read **Across the Pyrenees** and continue east to start Chapter III.
Chapter II has 25 backgrounds, five enemy sprites, and the rudis. See
[PLACEHOLDERS.md](PLACEHOLDERS.md#hispania) for the art pipeline and any remaining replacements.

### Chapter III · Germania

| Route | Screens | How to proceed |
| --- | --- | --- |
| Augusta Treverorum | `treverorum-1` to `treverorum-5` | Cross the imperial city and walk east into the Rhine Frontier. |
| Rhine Frontier and crossing | Existing `rhine-1` to `rhine-5`, then `limes-rhine-1` to `limes-rhine-3` | Walk east past the palisade to the crossing. Walk west from the crossing to return to the frontier. The trail sign on `rhine-1` still leads back to the Mountain Pass to Gaul. The route into the forest opens after **Across the Pyrenees**. |
| Silva Hercynia | `silva-hercynia-1` to `silva-hercynia-5` | Follow the wagon tracks through the forest to the marshes. |
| Saltus Teutoburgiensis | `teutoburg-1` to `teutoburg-5` | Follow the causeway to the hillfort. |
| Gibuld’s Hillfort | `hillfort-1` to `hillfort-5` | Hold at the stairs on the last screen to enter the pits. |
| Hillfort pits | `hillfort-pits-1-1` to `hillfort-pits-1-3`, then `hillfort-pits-2-1` to `hillfort-pits-2-3` | Take the second staircase to the lower chambers. Defeat King Gibuld in the last chamber to free the children. |
| The Family Villa | `villa-1` to `villa-3` | Continue or skip **Over the Alps** to arrive at the villa. Approach the supper table for **Game Won** and the family's reunion. |

Gibuld stays defeated in that save slot. The rescue, Alpine journey, arrival at the villa,
and victory save automatically. The other Germania parchments and **Game Won**
appear in the Journal, and **Story** and **Next clue** let you reread them.
The ending illustrations respect reduced motion. You can walk west from the villa
to the Italian Countryside and use the villa road sign on `fields-3` to return.
The villa has no enemies and remains accessible after the ending.

The chapter has 32 backgrounds, five enemy sprites, and two child sprites.
A painted supper prop appears in the villa and in the ending. See
[PLACEHOLDERS.md](PLACEHOLDERS.md#germania) for the art pipeline.

### Egypt

Hold at the gangplank on Port of Ostia screen 2, `docks-2`, beside the moored
ship. The matching gangplank on Alexandria screen 1 sails back to the same quay.
In `alexandria-2`, stand at the orange merchant's stall near the middle of
the street at `(505, 477)` and hold the action control to open the shop.
Restore one missing heart for 10 coins, or repair a spent shield for 5 coins
if you have a damaged armor shield. The shop pauses play and saves the updated
balance and health with each purchase. Choose **Leave shop** or press `Escape` to close.

Walk east through Alexandria's gate to the Desert and across the Giza plateau to
the Great Pyramid. Both surface boundaries work in either direction.

Hold at the Great Pyramid entrance on Pyramids screen 6 to enter the Sandstone
Halls. The stairs on the sixth screens of D1 and D2 descend to the Tomb Chambers
and Burial Depths, respectively. Walk west out of screen 1 of any depth to
return beside its entrance or stairs. Each depth gets darker and the gaps
widen between ledges. A fall costs a heart and returns the bot to that room's
arrival bank, preserving collected items, score and the saved checkpoint.
The burial chamber on D3 screen 6 (`pyramid-d3-6`) ends at a sealed wall.
The wild Northman patrols its right-hand floor at x=748–960, before the
checkpoint flag. He has 12 HP, deals two damage and stays defeated across
deaths, revisits and reloads in that slot.

The Desert heart hangs high above the oasis gap on screen 3. The D2 heart is
above the highest central shelf on screen 5. The **Egyptian Armor** floats above
that same shelf at `(518, 271)` in `pyramid-d2-5`. Reach the shelf and touch
the armor, then jump higher to collect the heart.

| Zone | Patrol slots by screen, west to east |
| --- | --- |
| Alexandria | 2, 2, 3, 2, 2, 2 slimes |
| Desert | 2, 2, 2, 2, 3, 3 scarabs |
| Pyramids | 2, 3, 2, 3, 3, 2 scarabs |
| Pyramid D1 | 1 scarab + 1 mummy on screens 1–4 and 6. Screen 5 has 2 scarabs + 1 mummy. |
| Pyramid D2 | 1 scarab + 1 elite mummy on screens 2 and 6. Screens 1, 3 and 4 also have 1 regular mummy. Screen 5 has 1 scarab + 2 elite mummies. |
| Pyramid D3 | 1 scarab per room plus 1, 2, 2, 3, 3, 1 elite mummies. The Northman is in room 6. |

The D2 and D3 patrols move 5% and 15% faster. The pyramid guard roles use
two-hit and three-hit mummies with wounded poses aligned to their intact body.

### North Africa · Carthage

From the original Ostia arrival on Alexandria screen 1, go east to screen 5.
The **Sail to Carthage** gangplank is on the low quay just before the harbor
bridge. Hold until the gold ring fills. The return gangplank is by the left
mooring posts on Carthage screen 1 and sails back to that same quay on
Alexandria screen 5.

Head east past the harbor parapet, through the market and coastal ruins, and
past the aqueduct overlook to the desert ruins. Every screen can be crossed in
either direction. The east end is closed by a palisade. Hold at the checkpoint
flag just before it on screen 5. On screen 4, jump onto the carved stone
platform in the foreground, then jump again for the floating heart when you
are missing a life.

| Screen | Patrol slots | Roman coins |
| --- | --- | --- |
| 1 · Harbor | 1 slime | 2, on the parapet and the east quay |
| 2 · Market | 2 slimes | 3, on the west road, raised stall platform, and east road |
| 3 · Coastal ruins | 1 slime, 1 scarab bot | 2, on the mosaic dais and east road |
| 4 · Aqueduct overlook | 2 scarab bots | 3, on the west path, carved stone platform, and east path |
| 5 · Desert ruins | 2 scarab bots | 3, along the road before the checkpoint flag |

### Travel rules

[docs/js/screens.js](docs/js/screens.js) holds the map. Each `LEVELS` record
has an `id`, display `name`, a left-to-right list of screen IDs, named `entries`
and two outer `edges`. The screen index in an entry starts at zero within that
level. Both doors and static edge links point to a named entry with
`{ level: 'rome', entry: 'gate' }`.

1. An interior edge slides to its neighbour, or cuts directly with Reduce
   Motion enabled. At either end of the level, a
   static edge link takes priority. A named arrival can reserve an edge for
   returning to the recorded origin until you leave that screen.
2. Using a door or static link saves the origin on a stack of up to 16 visits.
   A level change fades to black for 0.4 s and back for 0.4 s with the
   destination name. Multiple routes and loops each record their own visits.
3. An edge set to `'wall'` stays closed even with history. An edge set to
   `null` returns to the most recent origin and removes it from the stack.
   With no history that edge also stays closed.

During transitions, player controls and enemy movement pause and the player
takes no damage. Each arrival refreshes the destination's enemies.
Lives, collected coins and hearts, score, coin count and best score carry
over. Falling costs a heart and respawns the player on the side nearest their
arrival point. Restarting after game over clears travel history and begins a
fresh run at the last flag reached, or in Rome if you have yet to reach one.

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
   and spaces between blocks are pits. Optional `bottom` ends the side faces
   of a floating platform so the space below it stays open. Optional `stoneBase` draws limestone
   from the top to that y coordinate. Match the floor heights at joins and
   leave safe footing 70 px in from both edges.
3. Give `respawn.left` and `respawn.right` safe feet positions
   `{ x, y, facing }` facing into the screen. Add `coins` as centre positions
   and `enemies: { max, lanes }` with zero-based indices into `solids`. Use a
   numeric lane for a slime or specify a tier with `{ lane: 2, tier: 'skeleton' }`.
   A lane can limit its patrol to `patrol: [left, right]` within the solid.
   Optionally add `hearts: [{ id, x, y }]` with unique IDs and centre positions
   reachable by a jump from a walkable top. Keep them clear of doors and enemy spawns.
   Give the final screen a `flag: { x, y }` at a safe standing point near the
   east end. Those coordinates are where the bot starts when the checkpoint loads.
   Set `doors: []` or supply a record like the following. Door coordinates
   mark the bottom centre. Leave standing room beside the door for returns.
   Use a `kind` from the manifest's `doors` table. A `null` target shows the
   label but disables travel.

   ```js
   {
     id: 'east-gate', kind: 'gate', x: 260, y: 420, w: 197, h: 179,
     label: 'Ruins of Rome',
     target: { level: 'rome', entry: 'gate' },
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
   then simulates a continuous route from each arrival and respawn point using
   the game's 120 Hz collision and steering code.

### Manual playtesting

During gameplay open **Inventory** and tap or click the **Inventory** heading
ten times in a single opening. With the keyboard press I, then press and release
Shift+Enter ten times while the heading has focus. Closing Inventory clears the count.
This hidden gesture avoids accidental entry. It is not a security boundary.

- **Story** contains 79 ordered scenarios covering all 55 unique Journal entries
  and 24 additional actions or variants. Search by place, chapter, title or ID.
  **Next beat** selects the following scenario. Read the action hint, then
  **Start test** or **Start fresh**. Walk, hold, fight or buy in the game as usual.
  Arrival scenes play automatically. Boss fights and their aftermath have
  separate entries, as do the arena waves, gated passages and captures.
  The opening starts from the family scene. **Game Won** can start at the
  approach to the table or any of its three cards. The retired Chapter I
  parchment is available as an archive replay only.
- **All levels** lists the live map, currently 63 levels and 288 screens.
  Select a level, screen and left or right respawn. **Redesigned 10** goes
  straight to the first ten terrain revisions. Use All levels for the later revisions. A jump has no prior travel history.
  Return doors use their built-in destinations until you cross a link yourself.
- **Playtest** or Escape opens the pause menu. **Choose scenario** changes the
  setup, **Reset scenario** replays it from scratch and **Exit playtest**
  restores the paused campaign. Journal and Abilities work on the test character.
  Tapping after Game Over resets the scenario. Reloading discards the test
  and returns to the title with your last normal save intact.

The disposable character starts with 120 coins, full health and the chosen
route’s prerequisite flags, items and abilities. Each scenario is independent.
Optional detours follow one example playthrough. The map chooses progress
suited to the destination, including an open gate for the village interior.
The test character cannot create, load, delete or update saves or change the
device best score. The picker and area artwork need a connection on first use.
The browser smoke server alone supplies internal inspection and travel hooks.

### Desktop developer playtest

Run `npm run dev:playtest` from the repository root and open
`http://127.0.0.1:8124/` in a desktop browser with at least a 1120 × 650 viewport.
The left panel stays available while you play on the right. **Pause** freezes
the run and stays in effect across jumps. **Reset last jump** starts the same
scenario from scratch. Press **P** for pause or resume and **[** or **]** to
step through screens, including when the game has focus.

- **Levels & screens** groups collapsible thumbnail galleries along one review
  route. Use the screen buttons for every room, or use the level buttons to
  jump to the first screen of each level. The screen entry selector chooses
  the left or right spawn. The position updates when you walk to another screen.
  Filter by name or by code, such as `RR` for Ruins of Rome or `RR02` for its
  second screen. Assigned level codes stay fixed when titles change.
- **Story beats** follows the existing playtest itinerary, including repeat
  visits, alternate objectives, and the archived Chapter I ending. Each beat
  includes its trigger hint. The finale has buttons for its five individual cards.

The local server binds to loopback. The desk and its launcher are outside
`docs/`, which is the published directory. Every jump uses a fresh disposable
character. The embedded game skips campaign storage and service worker setup.

### Enemy tiers

| Tier ID | Patrol speed (px/s) | Hits to defeat | Contact damage (hearts) | Aggression | Points |
| --- | ---: | ---: | ---: | --- | ---: |
| `slime` | 38–70 | 1 | 1 | Patrol only | 10 |
| `skeleton` | 75–95 | 2 | 1 | Chases within 160 px at 1.25× speed | 20 |
| `skeleton-elite` | 100–125 | 3 | 1 | Chases within 260 px at 1.5× speed | 35 |
| `frost-bot` | 50–82 | 3 | 1 | Patrol only | 30 |
| `scarab-bot` | 126–158 | 2 | 1 | Patrol only | 25 |
| `mummy-bot`, `rhine-bot` | 75–95 | 2 | 1 | Chases within 160 px at 1.25× speed | 20 |
| `mummy-bot-elite` | 100–125 | 3 | 2 | Chases within 260 px at 1.5× speed | 35 |
| `gaul-coast-bot` | 72–96 | 2 | 1 | Chases within 155 px at 1.18× speed | 25 |
| `britain-bot` | 88–112 | 2 | 1 | Chases within 205 px at 1.32× speed | 30 |
| `wall-bot` | 105–132 (8% faster at the Wall) | 3 | 2 | Chases within 260 px at 1.45× speed | 40 |

Enemies stay on their spawn ledge. Each sword swing can hit an enemy once, and
a stomp during the windup or hit window consumes that swing's hit on the
stomped enemy. Stomps deal one hit and bounce even when the enemy survives.
A surviving enemy reacts for 320 ms with a brief white flash, a decaying shake,
and chips or shards. It recoils up to 16 px away from the hero within
its patrol bounds and resumes walking after the first 100 ms.
Slimes are the default tier and patrol Alexandria. Desert and Giza patrols
use scarab bots, which bob and turn with their movement and show their aligned
wounded sprite after the first hit. Mummies use the first wounded pose after
one hit, and elite mummies use the second pose after two hits.
Regular skeletons use the bare-headed `skeleton-2hp.webp` sheet. Elite skeletons
use the crested `skeleton-3hp.webp` sheet. Both bob and face their movement direction.
Their sprites and collision boxes use two thirds of their original width and
height. Frost bots bob at the hero's height and mirror when they turn left.
Regular skeletons switch to their wounded sheet after one hit. Elites and
frost bots have separate sheets for their first and second hits. Each tier's
`damageSprites` array starts with the sheet for one hit taken. A surviving
enemy with a missing or unavailable sheet shows a crack overlay.

Each Deep Catacombs room has three enemy slots, one regular skeleton and two
elites. The first five Abyss Crypts rooms have four slots each, one regular
and three elites, with 20% faster patrol and chase movement. Spawns wait for a
clear spot on solid ground away from the bot and stairs.

## PWA (installable, fullscreen)

The slide used to freeze the player's blink on a hidden frame, apply the slide
offset twice and stall slime growth. The coin clear message can now display
without leaving the canvas transparent.
The renderer now keeps the player and slimes visible during the slide, and the
game retries interrupted audio on return or the next gesture.

The service worker tries the network first for the home page, JavaScript modules,
stylesheet and manifest. It saves complete, successful responses and uses a saved
copy only if the network request fails. Images (including app icons), video,
audio and range requests bypass the worker. It provides no offline copy of
sprites or backgrounds.

Activation clears previous service worker caches for the game. Updates take effect on the next
natural page load without interrupting play (bump `CACHE_VERSION` in `docs/sw.js`
for each release).

## Tests

The Node checks need no installed packages. The travel test drives the
engine through every screen in both directions and checks enemy spawn
clearance at arrivals and after heart loss. It covers held doors, the
Rome–countryside–Ostia loop, the dungeon and Alpine round trips, the hold at
cave six, both deeper dungeon stairs, every edge link and nested returns
with temporary map data. It also checks that coins stay
collected until a new run begins. Egypt coverage includes the Ostia ship round
trip, pyramid entrance and stair round trips, pit respawns, both heart jumps,
the sealed burial chamber, and enemy patrols and scarab damage.
Carthage coverage includes the held ship round trip from Alexandria screen 5,
the five two-way crossings, the east barricade, each patrol slot, the jump
from the aqueduct overlook to the heart, and collection, scoring, and
persistence on re-entry for all 13 Roman coins.
Rhine coverage includes both held trail signs, the five two-way crossings,
all 15 coins, the jump for the temple heart, the last-screen checkpoint,
the palisade, and ground and door clearance for every patrol.
The coast tests cover the input-driven route from Rome to the Gaul sign, the
return sign, the saved Grail handoff and ship round trip, the Britain–Wall
crossing and the road into the Pict Lands, all fifteen screen crossings and patrol
rosters, the Journal clues, and the one-time paid passage. They also cover the
retired Alpine Heights flag, the Hollow round trip, armor ownership and
shield recovery, and the Alexandria merchant's per-slot purchases.
The Pict Lands tests cover the 32 new backgrounds, enemy spawn clearance,
Burial Mounds stairs, sword damage, both shields, the village gates, the
per-slot Northman defeat and Journal clues, and the first voyage and paid
port routes. The level checker verifies the new item jumps and both directions
through every new screen.
The Judaea tests cover the deserter’s per-slot unlock, the 50-coin booking,
both captures and reloads, the prison returns, Journal entries, the Lorica,
and the 42 chapter art assets. The travel test and level checker exercise
all 32 Judaea screens in both directions.
The Hispania tests cover the ship transfer from Judaea, ordered arena waves,
the champion and rudis award, the escape route in both directions, per-slot
Journal and reload behavior, the final checkpoint, and all 31 chapter art assets.
The Germania tests cover the Pyrenees continuation, the two-way Rhine join,
the forest, marsh and hillfort routes, safe enemy placement, both pit depths,
Gibuld’s defeat, the children’s rescue, per-slot ending and reload behavior,
the villa return road, and the 39 chapter art assets plus the supper prop.
The ability tests cover keyboard and pointer holds, slot selection, timers,
old saves, per-slot persistence and Journal entries, the two shop purchases,
both side-quest dungeons, the smith's iron handoff, gilded shield damage and
repair, and the signifer's standard. The level checker covers all 13 new
screens in both directions. See [PLACEHOLDERS.md](PLACEHOLDERS.md) for the
25 gen9 art assets and their source paths.
The deeper dungeon tests cover walking into pits, respawning on the arrival bank,
preserving checkpoints and pickups, game over, and ground and stair clearance
for both skeleton rosters. The level checker verifies the westbound two-step
route through the second Catacombs room from both the edge and respawn points.
The mountain trail tests cover bridge and edge geometry, the summit chasm from
both banks, jumping across it to collect the heart, and patrol clearance.
The heart test covers pickups, the three-life cap, travel, reload and restart.
The checkpoint tests cover flag holds and cancellation, reload, game-over
restart and the default start.
The idle test covers delays, playback, repeat prevention and cancellation.
The stomp tests cover landing, bouncing, sword hits and side contact.
The enemy tier tests cover spawn rules, patrols, chasing, multi-hit combat,
contact damage, sprite facing and skeleton scaling.
The sword sound tests cover random selection without repeats and playback after audio recovery.
The wall jump tests cover keyboard and joystick controls, solid faces, and the landing reset.
The save tests cover unique names, slot isolation, deletion, legacy migration,
fresh starts, enemy snapshots, autosaving at transitions, and input reset.
The story tests cover entry and proximity triggers, modal pause, once-per-slot
persistence, the Story button and its shared control layout, the prologue
phases, skip, reduced motion and mid-prologue reload.
The menu tests cover score and coin placement, pause menu labels, Journal
navigation and focus restoration, and reduced motion.
The inventory tests cover slot isolation, grants and handoffs, the input-driven
route from Rome to the Grail, once-per-slot pickup and clue stories, Journal
ordering across slots and older saves, and keyboard focus during the panel
animation. The level checker verifies the Grail jump.

```sh
npm run test:node
```

To run the Node checks and the Playwright smoke test, use Node 20+ and Python 3.

```sh
npm ci
npx playwright install chromium
npm test
```

The smoke test serves `docs/` locally and exercises touch and keyboard input,
coins, hearts, slides in both directions, game over, restart and PWA behaviour.
Under `/roman-bot-game/` it forces poster fallback, delays two stills, checks
every entry for decoded media and painted canvas pixels, and exercises
door holds, the Alpine round trip and westbound return routes. Screenshots go to
`test-results/` (gitignored).
The desktop playtest browser suite also checks layout, navigation, pause,
keyboard movement, ending-card replay, and save isolation.

## Hosting

[Play Last Legionary](https://lastlegionary.megazear7.com/).

The Actions workflow `.github/workflows/pages.yml` deploys to GitHub Pages on every
push to `main` (or manually via "Run workflow"). It uploads `docs/` as the Pages artifact
(`docs/.nojekyll` disables Jekyll). In the repo settings, Pages → Source must be
"GitHub Actions". All asset paths are relative, so the game works at the site root
and under `/roman-bot-game/`.

Netlify builds pull-request deploy previews.

## Project history

“Roman Bot” was the original project name. The name changed to “Last Legionary”
for release. The old name still appears in the GitHub repo name (`roman-bot-game`)
and the Netlify project name (`roman-bot`).
