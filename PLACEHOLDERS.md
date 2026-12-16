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

## Germania

All 39 files below ship in `docs/assets/` under their final names. The
generated `placeholderAssets` map records the donor for each one. Put
replacement backgrounds at `source-assets/gen8/<name>-raw.jpg` or
`<name>-raw.png` and sprites at `source-assets/gen8/<name>-raw.png`.
Run `./scripts/optimize-assets --gen8` to build the WebPs and clear the
manifest placeholder entries for assets with replacement art. The wife uses
the existing wife rendering from the Ostia voyage. The meal table and food
use temporary canvas shapes. The ending cinematic draws its scenery on canvas
and uses the existing family art listed below for the children.

| Final asset | Stands in for | Reuses |
| --- | --- | --- |
| treverorum-1.webp | Augusta Treverorum streets, screen 1 | alexandria-2.webp |
| treverorum-2.webp | Augusta Treverorum streets, screen 2 | alexandria-3.webp |
| treverorum-3.webp | Augusta Treverorum streets, screen 3 | alexandria-4.webp |
| treverorum-4.webp | Augusta Treverorum streets, screen 4 | alexandria-5.webp |
| treverorum-5.webp | Augusta Treverorum streets, screen 5 | alexandria-6.webp |
| limes-rhine-1.webp | Rhine limes crossing, screen 1 | rhine-2.webp |
| limes-rhine-2.webp | Rhine limes crossing, screen 2 | rhine-4.webp |
| limes-rhine-3.webp | Rhine limes crossing, screen 3 | rhine-5.webp |
| silva-hercynia-1.webp | Hercynian Forest trail, screen 1 | pict-lands-1.webp |
| silva-hercynia-2.webp | Hercynian Forest trail, screen 2 | pict-lands-2.webp |
| silva-hercynia-3.webp | Hercynian Forest trail, screen 3 | pict-lands-3.webp |
| silva-hercynia-4.webp | Hercynian Forest trail, screen 4 | pict-lands-4.webp |
| silva-hercynia-5.webp | Hercynian Forest trail, screen 5 | pict-lands-5.webp |
| teutoburg-1.webp | Teutoburg marsh causeway, screen 1 | rhine-1.webp |
| teutoburg-2.webp | Teutoburg marsh causeway, screen 2 | rhine-2.webp |
| teutoburg-3.webp | Teutoburg marsh causeway, screen 3 | rhine-3.webp |
| teutoburg-4.webp | Teutoburg marsh causeway, screen 4 | rhine-4.webp |
| teutoburg-5.webp | Teutoburg marsh causeway, screen 5 | rhine-5.webp |
| hillfort-1.webp | Alamannic hillfort ramparts, screen 1 | hadrians-wall-1.webp |
| hillfort-2.webp | Alamannic hillfort ramparts, screen 2 | hadrians-wall-2.webp |
| hillfort-3.webp | Alamannic hillfort ramparts, screen 3 | hadrians-wall-3.webp |
| hillfort-4.webp | Alamannic hillfort ramparts, screen 4 | hadrians-wall-4.webp |
| hillfort-5.webp | Alamannic hillfort ramparts, screen 5 | hadrians-wall-5.webp |
| hillfort-pits-1-1.webp | Upper hillfort pits, screen 1 | burial-mounds-2-1.webp |
| hillfort-pits-1-2.webp | Upper hillfort pits, screen 2 | burial-mounds-2-2.webp |
| hillfort-pits-1-3.webp | Upper hillfort pits, screen 3 | burial-mounds-2-3.webp |
| hillfort-pits-2-1.webp | Lower hillfort pits, screen 1 | burial-mounds-3-1.webp |
| hillfort-pits-2-2.webp | Lower hillfort pits, screen 2 | burial-mounds-3-2.webp |
| hillfort-pits-2-3.webp | King Gibuld’s chamber | burial-mounds-3-3.webp |
| villa-1.webp | Italian countryside villa, screen 1 | pict-village-1.webp |
| villa-2.webp | Italian countryside villa, screen 2 | pict-village-2.webp |
| villa-3.webp | Italian countryside villa, screen 3 | pict-village-3.webp |
| alamanni-warrior-bot.webp | Alamannic warrior | mountain-bot.webp |
| forest-bot.webp | Hercynian Forest enemy | pict-lands-bot.webp |
| marsh-bot.webp | Teutoburg marsh enemy | wilderness-bot.webp |
| hillfort-guard-bot.webp | Hillfort and pits guard | wall-bot.webp |
| king-gibuld.webp | King Gibuld | nemesis-northman.webp |
| kid-son.webp | Rescued son | pict-villager.webp |
| kid-daughter.webp | Rescued daughter | pict-villager.webp |

## Abilities and side quests

The final files ship in `docs/assets/`, and `placeholderAssets` in
`docs/js/asset-manifest.js` records the donor for each file. Put replacement
backgrounds in `source-assets/gen9/<name>-raw.jpg` or `<name>-raw.png`, and
transparent sprites and icons in `source-assets/gen9/<name>-raw.png`. Run
`./scripts/optimize-assets --gen9` to rebuild the WebPs and refresh the
placeholder map.

| Final asset | Stands in for | Reuses |
| --- | --- | --- |
| sibyl-cave-1-1.webp | Cumae cave entrance | burial-mounds-1-1.webp |
| sibyl-cave-1-2.webp | Upper cave passage | burial-mounds-1-2.webp |
| sibyl-cave-1-3.webp | Stair down from the upper cave | burial-mounds-1-3.webp |
| sibyl-cave-2-1.webp | Lower cave landing | burial-mounds-2-1.webp |
| sibyl-cave-2-2.webp | Lower cave passage | burial-mounds-2-2.webp |
| sibyl-cave-2-3.webp | The Sibyl’s inner chamber | burial-mounds-2-3.webp |
| fabrica-1.webp | Imperial arms workshop at Augusta Treverorum | alexandria-2.webp |
| mine-1-1.webp | Hercynian mine entrance | burial-mounds-2-1.webp |
| mine-1-2.webp | Upper mine gallery | burial-mounds-2-2.webp |
| mine-1-3.webp | Stair down from the upper mine | burial-mounds-2-3.webp |
| mine-2-1.webp | Lower mine landing | burial-mounds-3-1.webp |
| mine-2-2.webp | Broken mine gallery | burial-mounds-3-2.webp |
| mine-2-3.webp | The iron seam | burial-mounds-3-3.webp |
| sibyl-npc.webp | Cumaean Sibyl | pict-villager.webp |
| smith-npc.webp | Master smith of the Fabrica | merchant-bot.webp |
| signifer-npc.webp | Roman standard-bearer | roman-soldier.webp |
| sibyl-cave-bot.webp | Cave sentry bot | barrow-wight-bot.webp |
| mine-bot.webp | Armored mine sentry bot | barrow-guardian-bot.webp |
| ability-ward.webp | Ward of the Sibyl icon | shield-heart-icon.webp |
| ability-draught.webp | Healing Draught icon | heart.webp |
| ability-fleet-foot.webp | Fleet Foot icon | magic-sword.webp |
| ability-standard.webp | Legion Standard rally icon | door-sign.webp |
| gilded-lorica.webp | Gilded Lorica inventory icon | lorica-x-fretensis.webp |
| iron-ore.webp | Hercynian iron ore pickup and inventory icon | armor-pickup.webp |
| legion-standard.webp | Lost standard pickup and inventory icon | door-sign.webp |
