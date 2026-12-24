# Blistr Performance

[Open on a phone](https://syntxo11.github.io/Blistr./performance/) · [Original](https://syntxo11.github.io/Blistr./performance/?mode=A&skin=20) · [Optimized layers](https://syntxo11.github.io/Blistr./performance/?mode=B&skin=20) · [Unified](https://syntxo11.github.io/Blistr./performance/?mode=C&skin=20)

A standalone comparison of three render paths for the same 12-pocket Blistr. It uses the public web preview’s geometry, gestures, DOM hit areas, optical shaders and art. The entry point loads a synthetic pack. There is no medication store, profile access or telemetry. This directory is additive to the published snapshot. Keep it alongside the matching engine when regenerating the site.

## Run on iPhone

1. Open the link in Safari. Choose Carbon, Hinode or Ginkgo. Drag, tap a pocket and switch renderers. The optional phone button requests access to orientation and moves the light only.
2. Tap **Порівняти A · B · C** for one skin. For all nine runs, use the chart button and **Перевірити всі 3 скіни**. Keep the tab visible and hold the screen orientation constant. The test suspends sensor input and uses a fresh full pack for every run. Tap the progress button to stop.
3. The sheet shows the results. Expand **Запуск і час обчислень** for initialization, CPU submission and available timer-query samples. **Поділитися результатами** exports raw intervals and summary statistics in JSON through a user-initiated share or download. No results leave the browser automatically.
4. Repeat on the same device with the same power setting and brightness. Check cold start, repeated runs and a warm device separately. Compare the tail of frame times as well as mean FPS. Use a device trace to verify actual presentation and battery impact before integrating.

## Paths

| Path | Rendering |
| --- | --- |
| A | Uses the existing BlisterScene, MaterialEngine and PocketOptics, balanced settings. |
| B | Keeps the individual output planes and native CSS pockets. Uses specialized programs for the active coatings, skips empty foreground fragments and covered portions of the opaque Hinode background, and shades three optical bands for twelve round domes. |
| C | Uses the same optimized kernels. A single visible WebGL 2 canvas composites the field, separated ink and masks, cast shadow, instanced fragments, films, pocket atlas and moving dome reflections. CSS retains the shell, label, tear reflection, input targets and overall perspective rotation. |

C uses internal framebuffers. A single output still needs multiple drawing passes. The atlas contains one intact pocket and twelve deterministic torn states rendered from the existing geometry. Its curved reflections remain dynamic. During a tap, C replaces just the moving pocket with four layers in the same canvas. The well, torn foil, tablet and film use the original shapes. The tablet returns from 72% through 103.5% to 100% in 340 ms. All moving pockets share one extra draw per frame. Once settled, rotation uses the same fixed atlas path as before. The separate layer sheet adds about 390 kB per skin to download and about 5.3 MiB for an RGBA8 texture with mipmaps. Small differences in edge filtering, lettering overlap, fragment shadows and foil appearance remain. Scope is limited to the round 3 × 4 pack and these three materials.

## Measurement

Every measured pass follows the same time-based two-axis sweep, up to 22° and 25°. An 800 ms warm-up precedes a 5 s window. Sampling includes the final complete interval, including stalls. The full sequence rotates ABC, BCA, CAB to vary order. Changes of viewport, visibility, context or a manual stop invalidate the active pass. The original software fallback is available where WebGL 2 is absent. Unavailable paths are excluded.

- FPS counts requestAnimationFrame intervals. Optical FPS counts intervals with a material submission. Neither is a physical display counter. The separate 2D particle canvas in A/B is excluded from the count of main optical outputs.
- Estimated missed 60 Hz refreshes are the sum of `max(0, round(dt / (1000/60)) - 1)`. These numbers depend on the browser’s scheduling policy. A 30 Hz cap can look like missing frames.
- JS time covers the pose update and synchronous command submission, including driver stalls. Load time goes from sample initialization to the first ready animation callback and is cache sensitive. It excludes the first document download.
- GPU medians use optional WebGL 2 timer queries on sampled submissions. The test reads completed results after the run. Missing and disjoint queries remain unavailable. A software WebGL backend can also implement those queries.

## Reproduce

From the gh-pages checkout, run `python3 -m http.server 4173 --bind 127.0.0.1` and open [the local page](http://127.0.0.1:4173/performance/). Use Node 24 for the numerical tests. Browser checks use Playwright Chromium with optional Sharp for rebuilding the WebP plates.

```sh
node --test performance/tests/*.test.mjs
npm install --no-save --package-lock=false playwright sharp
npx playwright install chromium
node performance/tests/preview.cjs --bench
node performance/tests/preview.cjs --no-webgl
# Optional regeneration overwrites only the derived WebP plates
node performance/tests/bake.cjs
```

The existing asset credits and license notices in the parent project still apply. The experiment imports the original shaders and inherits their upstream attributions.

## Original rotation benchmark (before the return animation)

[Raw run](tests/swiftshader.json) from headless Chromium 158.0.8127.0 on Linux using ANGLE SwiftShader, mobile viewport 390 × 844 CSS px, DPR 3, 339 × 469 CSS px blister. The software renderer on this host was very slow. This single run validates the harness and exposes expensive work. It cannot predict iPhone frame rates. Each cell shows rAF calls per second and p95 interval in ms.

| Skin | A | B | C |
| --- | --- | --- | --- |
| Carbon | 2.52 / 816.7 | 8.85 / 216.7 | 4.00 / 399.9 |
| Hinode | 2.08 / 899.9 | 4.15 / 466.6 | 3.84 / 399.9 |
| Ginkgo | 2.33 / 783.3 | 2.79 / 699.9 | 2.67 / 900.1 |

B produced the highest average rate in this sample. C had a shorter p95 interval than B on Hinode, and longer intervals than A on Ginkgo. Each pass contains just 11–45 intervals, so repeat on physical hardware before choosing a default. Keep the main tracker unchanged until that comparison is complete.
