# Art placeholders

## Judaea

Chapter I has no remaining art placeholders.

| Replaced backgrounds | Screens |
| --- | --- |
| Caesarea Maritima | `caesarea-1` through `caesarea-5` |
| Judaean Hills | `judaean-hills-1` through `judaean-hills-5` |
| Hierosolyma | `hierosolyma-1` through `hierosolyma-5` |
| Prison of the Praetorium | `praetorium-prison-1-1` through `praetorium-prison-1-3` and `praetorium-prison-2-1` through `praetorium-prison-2-3` |
| Wilderness of Judaea | `wilderness-1` through `wilderness-5` |
| Masada | `masada-1-1` through `masada-1-3` and `masada-2-1` through `masada-2-3` |

The `masada-bot`, `lorica-x-fretensis`, and `vandal-slaver` sprites now use
their own art. The rebuild also verified the seven chapter sprites already
built from their own source art. Those are `zenon-trader`, `caesarea-bot`,
`judaean-hills-bot`, `city-guard-bot`, `prison-bot`, `cistern-rat-bot`,
and `wilderness-bot`.

Run `./scripts/optimize-assets --gen6` to rebuild the Chapter I WebPs under
`docs/assets/` and update the manifest. Backgrounds come from
`source-assets/gen6/<name>-raw.jpg` or `<name>-raw.png`, and sprites use
`<name>-raw.png`.

## Hispania

Chapter II has no remaining art placeholders.

Run `./scripts/optimize-assets --gen7` to rebuild the Chapter II WebPs.
Background sources use `source-assets/gen7/<name>-raw.jpg` or `<name>-raw.png`.
Sprites and the rudis use `source-assets/gen7/<name>-raw.png` with transparency.

## Germania

Chapter III has no remaining art placeholders. The villa and the ending use
the existing wife rendering, the new child sprites, and the painted
`villa-supper.webp` prop. The ending still runs in the game engine.

Run `./scripts/optimize-assets --gen8` to rebuild the Chapter III WebPs.
Background sources use `source-assets/gen8/<name>-raw.jpg` or `<name>-raw.png`.
The seven character sprites and the supper prop use transparent
`source-assets/gen8/<name>-raw.png` files.

## Abilities and side quests

Gen9 has no remaining art placeholders. The 13 backgrounds, five character
sprites, and seven icons and items ship under their final WebP filenames.

Run `./scripts/optimize-assets --gen9` to rebuild the WebPs. Background
sources use `source-assets/gen9/<name>-raw.jpg` or `<name>-raw.png`. Sprites,
icons, and items use transparent `source-assets/gen9/<name>-raw.png` files.
