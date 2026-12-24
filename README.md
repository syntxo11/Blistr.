![Blistr on two phone screens showing a Hinode blister and the skin collection](docs/media/cover.jpg)

# Blistr

[**Try the app**](https://syntxo11.github.io/Blistr./) &nbsp; · &nbsp; [**Explore the renderer**](https://syntxo11.github.io/Blistr./inside.html) &nbsp; · &nbsp; [**Material Studio**](https://syntxo11.github.io/Blistr./studio/#blister) &nbsp; · &nbsp; [**Pack editor**](https://syntxo11.github.io/Blistr./studio/packs.html)

[![iOS Simulator](https://github.com/syntxo11/Blistr./actions/workflows/ios.yml/badge.svg)](https://github.com/syntxo11/Blistr./actions/workflows/ios.yml)
[![Web and materials](https://github.com/syntxo11/Blistr./actions/workflows/web.yml/badge.svg)](https://github.com/syntxo11/Blistr./actions/workflows/web.yml)

Blistr is a medication tracking prototype built around a familiar gesture. Press a tablet through a virtual blister and the foil tears in its place. The same confirmation appears in the daily plan and the calendar. Dragging the pack changes the viewing angle without recording a dose.

The iOS project uses a SwiftUI host, Capacitor and a local WebGL 2 interface. The browser demo runs the same interaction and scheduling code. No account or installation is required.

> **Portfolio preview.** Use fictional entries. Reminders work only while the app is visible. The preview is unsuitable for managing treatment or relying on medication alerts.

## Try it in a minute

| Today | Calendar | Packs | Skins |
|:---:|:---:|:---:|:---:|
| [![One opened pocket on the Hinode pack](docs/media/today.webp)](docs/media/today.webp) | [![Calendar with one recorded dose](docs/media/calendar.webp)](docs/media/calendar.webp) | [![Peel opening gesture](docs/media/packs.webp)](docs/media/packs.webp) | [![A selection of illustrated and metallic finishes](docs/media/collection.webp)](docs/media/collection.webp) |

1. Open [Today](https://syntxo11.github.io/Blistr./) and drag the blister. Tap one pocket, then open **Calendar** to find that entry. Tap the empty pocket again to undo it.
2. Select the edit icon beside the medication names, then **Skins**. Try **Ginkgo**, choose **Apply** and select a sample medication.
3. Switch to **Packs**. Pull a seal past its threshold or tap **Pulse** four times. Cosmetic unlocks are independent of medication records.

## What makes the foil move?

<table>
<tr>
<td width="38%"><img src="docs/media/tilt.webp" alt="Ginkgo blister rotating through a sequence of live WebGL renders"></td>
<td>

A single light sweep would cross every part of the print. Blistr treats metallic ink, pearlescent areas and colored pigments separately. Baked masks define where each effect appears. Pocket covers use their own curved normals.

Open the <a href="https://syntxo11.github.io/Blistr./inside.html"><b>material viewer</b></a>, toggle metallic ink and drag from one side to the other. The illustration stays in place while the gold highlights change.

<a href="docs/rendering.md">Rendering notes</a> · <a href="docs/media/tilt.mp4">Short MP4</a>
</td>
</tr>
</table>

## Engineering highlights

- **Refill continuity.** A partially recorded dose can span two packs. Earlier history keeps its original time and amount after schedule edits.
- **Rendering.** Today and skin previews use one WebGL 2 canvas per active blister. Separate film, illustration, highlight and tablet passes preserve depth during tilt, press and undo. A layered renderer supports devices without WebGL 2.
- **Collection.** Four gesture patterns, 38 selectable skins across the catalog and 12 illustrated designs. A saved opening prevents a partial reveal from rerolling the reward.
- **iOS integration.** Local application resources, native haptic feedback and a SwiftUI cover for inactive scenes. The medication screens run inside WKWebView.
- **Storage.** A local profile and optional password-encrypted exports. The live profile itself is not encrypted by the app. No cloud account is used.

[Architecture and privacy](docs/architecture.md) · [Test results and limits](docs/performance.md) · [Third-party notices](THIRD_PARTY.md)

## Run locally

Use Node.js 24 and npm. The explicit local folder name keeps the checkout compatible with Windows. The repository name ends in a period, so the two dots before `git` are intentional.

```sh
git clone https://github.com/syntxo11/Blistr..git blistr-ios
cd blistr-ios
npm ci
npm run dev
```

Open [the tracker](http://127.0.0.1:4173/), [the viewer](http://127.0.0.1:4173/inside.html) or [the studio](http://127.0.0.1:4173/studio/). Restart the command after changing source files to rebuild the static preview.

### iOS Simulator

On macOS with Xcode 27 or later, after `npm ci` run

```sh
npm run ios:sync
npm run ios:open
```

Select the **App** scheme, pick an iPhone simulator and press **Run**. Repeat the sync after web changes. The [simulator workflow](.github/workflows/ios.yml) builds without signing. No App Store or TestFlight release is provided.

### Project map

| Location | Contents |
| --- | --- |
| [ios](ios) | Xcode project, SwiftUI entry point and Swift package manifest |
| [src/medications](src/medications) | Local calendar dates, schedule revisions, refill matching and sample data |
| [src/engine](src/engine) | Material definitions, GLSL, foil worker, pocket optics, collection state and backup format |
| [portfolio](portfolio) | Interactive layer viewer using the shared material definitions |
| [material-studio](material-studio) | Standalone design tools and their regression tests |
| [tests](tests) · [browser](browser) | Node and Playwright coverage |
| [tools](tools) | Reproducible web build, validation, texture preparation and offline GPU checks |

The [published snapshot](https://github.com/syntxo11/Blistr./tree/gh-pages) is built with `npm run build:site`. The app bundle is generated separately with `npm run build`. See [publishing notes](docs/publishing.md) for the two deployment modes.
