# Art placeholders

## Judaea

All files in this table are shipped under their final names in `docs/assets/`. The generated
`placeholderAssets` map in `docs/js/asset-manifest.js` records the donor for each one.
Place replacement backgrounds in `source-assets/gen6/<name>-raw.jpg` (PNG also works)
and replacement sprites in `source-assets/gen6/<name>-raw.png`. Run
`./scripts/optimize-assets --gen6` to rebuild the files and remove replaced assets from
the generated placeholder map. Update this table as replacements arrive.

| Final asset | Stands in for | Reuses |
| --- | --- | --- |
| caesarea-1.webp | Caesarea Maritima harbour city, screen 1 | carthage-1.webp |
| caesarea-2.webp | Caesarea Maritima harbour city, screen 2 | carthage-2.webp |
| caesarea-3.webp | Caesarea Maritima harbour city, screen 3 | carthage-3.webp |
| caesarea-4.webp | Caesarea Maritima harbour city, screen 4 | carthage-4.webp |
| caesarea-5.webp | Caesarea Maritima harbour city, screen 5 | carthage-5.webp |
| judaean-hills-1.webp | Judaean Hills road, screen 1 | highlands-1.webp |
| judaean-hills-2.webp | Judaean Hills road, screen 2 | highlands-2.webp |
| judaean-hills-3.webp | Judaean Hills road, screen 3 | highlands-3.webp |
| judaean-hills-4.webp | Judaean Hills road, screen 4 | highlands-4.webp |
| judaean-hills-5.webp | Judaean Hills road, screen 5 | highlands-5.webp |
| hierosolyma-1.webp | Hierosolyma city streets, screen 1 | gaul-coast-1.webp |
| hierosolyma-2.webp | Hierosolyma city streets, screen 2 | gaul-coast-2.webp |
| hierosolyma-3.webp | Hierosolyma city streets, screen 3 | gaul-coast-3.webp |
| hierosolyma-4.webp | Hierosolyma city streets, screen 4 | gaul-coast-4.webp |
| hierosolyma-5.webp | Hierosolyma city streets, screen 5 | gaul-coast-5.webp |
| praetorium-prison-1-1.webp | Prison of the Praetorium, upper cells, screen 1 | burial-mounds-1-1.webp |
| praetorium-prison-1-2.webp | Prison of the Praetorium, upper cells, screen 2 | burial-mounds-1-2.webp |
| praetorium-prison-1-3.webp | Prison of the Praetorium, upper cells, screen 3 | burial-mounds-1-3.webp |
| praetorium-prison-2-1.webp | Prison of the Praetorium, lower cisterns, screen 1 | burial-mounds-3-1.webp |
| praetorium-prison-2-2.webp | Prison of the Praetorium, lower cisterns, screen 2 | burial-mounds-3-2.webp |
| praetorium-prison-2-3.webp | Prison of the Praetorium, lower cisterns, screen 3 | burial-mounds-3-3.webp |
| wilderness-1.webp | Wilderness of Judaea, screen 1 | desert-1.webp |
| wilderness-2.webp | Wilderness of Judaea, screen 2 | desert-2.webp |
| wilderness-3.webp | Wilderness of Judaea, screen 3 | desert-3.webp |
| wilderness-4.webp | Wilderness of Judaea, screen 4 | desert-4.webp |
| wilderness-5.webp | Wilderness of Judaea, screen 5 | desert-5.webp |
| masada-1-1.webp | Masada upper ruins, screen 1 | pyramid-d1-1.webp |
| masada-1-2.webp | Masada upper ruins, screen 2 | pyramid-d1-2.webp |
| masada-1-3.webp | Masada upper ruins, screen 3 | pyramid-d1-3.webp |
| masada-2-1.webp | Masada lower ruins, screen 1 | pyramid-d2-1.webp |
| masada-2-2.webp | Masada lower ruins, screen 2 | pyramid-d2-2.webp |
| masada-2-3.webp | Masada lower ruins, screen 3 | pyramid-d2-3.webp |
| vandal-slaver.webp | Scripted Vandal slaver NPC | pict-villager.webp |
| masada-bot.webp | Masada ruins enemy sprite | barrow-guardian-bot.webp |
| lorica-x-fretensis.webp | Lorica of Legio X Fretensis inventory and pickup sprite | pyramid-armor.webp |

## Hispania

The same manifest records the Hispania donors. To replace the temporary art, use
`source-assets/gen7/<name>-raw.jpg` or `<name>-raw.png` for backgrounds and
`source-assets/gen7/<name>-raw.png` for sprites. Run `./scripts/optimize-assets --gen7`.
The pipeline keeps the final WebP filename and clears its placeholder entry when it
uses replacement art.

| Final asset | Stands in for | Reuses |
| --- | --- | --- |
| slave-ship-1.webp | Hold of the slave ship, screen 1 | dungeon-4.webp |
| slave-ship-2.webp | Hold of the slave ship, screen 2 | dungeon-5.webp |
| slave-ship-3.webp | Hold of the slave ship, screen 3 | dungeon-6.webp |
| emerita-arena-1.webp | Amphitheatre of Augusta Emerita, screen 1 | alexandria-3.webp |
| arena-cells-1-1.webp | Arena cells, upper chambers, screen 1 | burial-mounds-1-1.webp |
| arena-cells-1-2.webp | Arena cells, upper chambers, screen 2 | burial-mounds-1-2.webp |
| arena-cells-1-3.webp | Arena cells, upper chambers, screen 3 | burial-mounds-1-3.webp |
| arena-cells-2-1.webp | Arena cells, lower passage, screen 1 | burial-mounds-3-1.webp |
| arena-cells-2-2.webp | Arena cells, lower passage, screen 2 | burial-mounds-3-2.webp |
| arena-cells-2-3.webp | Arena cells, lower passage, screen 3 | burial-mounds-3-3.webp |
| emerita-1.webp | Streets of Augusta Emerita, screen 1 | alexandria-2.webp |
| emerita-2.webp | Streets of Augusta Emerita, screen 2 | alexandria-3.webp |
| emerita-3.webp | Streets of Augusta Emerita, screen 3 | alexandria-4.webp |
| emerita-4.webp | Streets of Augusta Emerita, screen 4 | alexandria-5.webp |
| emerita-5.webp | Streets of Augusta Emerita, screen 5 | alexandria-6.webp |
| iter-emerita-1.webp | Iter ab Emerita Asturicam across the high plateau, screen 1 | highlands-1.webp |
| iter-emerita-2.webp | Iter ab Emerita Asturicam across the high plateau, screen 2 | highlands-2.webp |
| iter-emerita-3.webp | Iter ab Emerita Asturicam across the high plateau, screen 3 | highlands-3.webp |
| iter-emerita-4.webp | Iter ab Emerita Asturicam across the high plateau, screen 4 | highlands-4.webp |
| iter-emerita-5.webp | Iter ab Emerita Asturicam across the high plateau, screen 5 | highlands-5.webp |
| pyrenaei-1.webp | Pyrenaei Montes, screen 1 | gaul-pass-1.webp |
| pyrenaei-2.webp | Pyrenaei Montes, screen 2 | gaul-pass-2.webp |
| pyrenaei-3.webp | Pyrenaei Montes, screen 3 | gaul-pass-3.webp |
| pyrenaei-4.webp | Pyrenaei Montes, screen 4 | gaul-pass-4.webp |
| pyrenaei-5.webp | Pyrenaei Montes, screen 5 | gaul-pass-5.webp |
| arena-champion.webp | Champion of Augusta Emerita | nemesis-northman.webp |
| gladiator-bot.webp | Arena gladiator and city patrol | city-guard-bot.webp |
| ship-rat-bot.webp | Rat in the hold and lower cells | cistern-rat-bot.webp |
| meseta-bot.webp | High plateau road enemy | highlands-bot.webp |
| pyrenees-bot.webp | Mountain pass enemy | mountain-bot.webp |
| rudis.webp | Wooden sword of freedom, inventory sprite | magic-sword.webp |
