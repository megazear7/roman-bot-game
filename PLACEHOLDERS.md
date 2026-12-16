# Judaea art placeholders

Chapter I has no remaining art placeholders. The generated `placeholderAssets`
map in `docs/js/asset-manifest.js` is empty.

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
