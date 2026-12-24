# Verification notes

[Overview](../README.md) · [Architecture](architecture.md) · [Renderer](rendering.md)

## Unified renderer checks

A local Chromium session using SwiftShader exercised all 38 skins at rest and at both opposing pitch and yaw limits. Each scene used one output canvas and reported no WebGL errors. The test rotated through four shapes, several pack sizes from 1 to 20, five tints and all eight tear variants. A separate touch run checked drag without confirmation, press, undo, applying Ginkgo with an empty pocket and reloading. The initial blister also reloaded offline with WebGL 2 enabled and disabled.

[Browser regressions](../browser/unified.spec.mjs) cover the default renderer and fallback. [Motion tests](../tests/pocket-motion.test.mjs) check return timing, overshoot, reversal and independent transitions. These are functional results from a software GPU. Physical iPhone frame pacing remains unmeasured for this build.

## Earlier baseline

The local checks below ran against a clean copy of the portfolio sources on Linux with Node 24.24.0. No physical iPhone was connected.

| Check | Result | Scope |
| --- | --- | --- |
| Source validation | 116 scripts and 38 gallery preview files | Syntax, relative imports and required icons |
| Node test suite | 120 passed | App and Studio, including the four additional portfolio regressions |
| Browser suite | 8 passed | Headless Chromium with SwiftShader, project URL prefix, 320, 390 and 430 CSS px |
| Capacitor sync | Passed | Native web bundle copied, Swift package references generated, Haptics registered |
| Mesa GLES 3.2 | Passed | 132 foil draws, 260 artwork draws, gold continuity at 10 poses, four extreme Hanami rim checks and separate pocket tests |
| CPU pocket shading | 0.1703 ms per tile | Median in one local run, seven timed batches after warm-up |

The CPU benchmark shades 56 × 56 tiles for four shapes and 60 view vectors. Its median divides each timed batch by 240. This excludes compositing, artwork, layout, user input, screen presentation and GPU cost. It cannot predict device FPS. The GLES run used llvmpipe, a software renderer. The four-second [motion sample](media/tilt.mp4) assembles 80 captured viewer positions at 20 frames per second for playback. It is not a real-time throughput measurement.

## Reproduce

Run the following from the repository root with Node 24 and npm.

```sh
npm ci
npm run check
npm test
npx playwright install chromium
npm run test:browser
npm run benchmark
npm run ios:sync
```

The optional Linux graphics test needs Python, NumPy, Pillow, Mesa EGL and GLES libraries. Run `python3 tools/verify-gles.py`. The output is stored in the ignored `qa-output/` directory.

[The iOS build](https://github.com/syntxo11/Blistr./actions/runs/51173835543) succeeded with Xcode 27.1 for a generic iOS Simulator destination without signing. [GitHub Actions](https://github.com/syntxo11/Blistr./actions) lists the separate macOS simulator and web verification runs. Building for a simulator verifies compilation and linking. Haptic feel, physical sensor permission flow, WebKit graphics, battery drain and real device frame pacing still need hands-on testing.

## On-device test plan

1. On the same phone, compare Carbon, Hinode and Ginkgo at fixed brightness and the same pocket count. Test cold launch separately from a warmed scene.
2. Repeat a 30-second tilt, a quick reversal and a blister switch. Collect frame intervals, missed frames and peak memory using Instruments and Safari Web Inspector. Check center, all four diagonal limits and the first frame after a switch.
3. Repeat with low power mode and a warm device. Record the device, OS, display refresh rate and thermal conditions with each result. A 60 Hz frame has a budget of roughly 16.7 ms.
