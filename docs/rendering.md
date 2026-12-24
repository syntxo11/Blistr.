# Inside the blister

[Overview](../README.md) · [Architecture](architecture.md) · [Measurements](performance.md)

![An interactive Ginkgo blister with its illustration, metal, film and reflection switches](media/inside.webp)

Open `/inside.html` on the local demo. The viewer creates a [BlisterScene](../src/engine/blister.js) with a fictional 12-pocket specimen. It shares the app’s material definitions and keeps its layers independently switchable. The viewer never opens a medication profile.

## A quick experiment

| Change | Watch for |
| --- | --- |
| Drag the angle from −26° to +26° | The edge facing the viewer changes sides. The print and reflections move by different amounts. |
| Toggle metallic ink on Ginkgo | The linework catches light only where the artwork mask permits it. |
| Turn off the illustration | The foil is visible beneath it. The metallic ink switch becomes unavailable. |
| Turn off optical films | The surfaces above and below the pockets stop contributing while the pocket reflections remain independent. |
| Press a pocket and reset | The tablet gives way to torn foil. Reset clears the simulated tear. |

## From artwork to pixels

**Printing.** [The print model](../src/engine/prints.js) separates foreground and background. The preparation tool [bakes masks](../tools/bake-masks.mjs) for metal, chromatic ink and pearl into red, green and blue channels. An authored metal plate replaces the estimated metal channel on foreground art. Separate alpha maps support the software renderer. All required assets are checked in.

**Foil.** The [shader module](../src/engine/shaders.js) contains the GLSL for the foil, print and pocket surfaces. The field and rim share a pass. Two film planes have separate depth and opacity. Motion updates the view vector. Sampled grain maps use mirrored addressing to avoid stretching a border texel when the card reaches the end of its rotation.

**Pocket covers.** A shape-specific normal field gives each clear cover a moving highlight. The WebGL path uses instanced rectangles for the visible pockets. The CPU path [reuses normals and lookup tables](../src/engine/pocket-optics.js). Empty pockets retain the tear geometry and a different reflection.

**Presentation.** Today and skin previews use [path C](../src/engine/unified.js) by default in the web and iOS bundles. Each active blister has one WebGL 2 output canvas. The renderer projects the foil, two illustrated planes, shadow, glints, two optical films and tablet surfaces in depth order. It reuses offscreen buffers and draws repeated pockets in batches. The shell, touch targets, accessibility labels and dose controller stay in the document. When switching medication the old blister can remain visible until the incoming frame is ready.

**Pocket motion.** The renderer shades three reflection bands for each shape and uses the saved tear index and rotation for each individual well. A press temporarily separates the moving pill, tear and cover. [Independent timelines](../src/engine/pocket-motion.js) run for 370 ms on press and 340 ms on return. A reversal starts from the last displayed pose. Reduced motion applies the final state directly.

**Prepared assets.** [The optional preparation script](../tools/bake-optics.mjs) renders the original pocket geometry into seven reusable templates and prepares cast shadows for twelve illustrations. Only the chosen template and applicable shadow are requested for a blister. The build already includes these files. To regenerate after artwork changes, install Playwright Chromium and Sharp locally, then run `node tools/bake-optics.mjs` from the repository root. Set `CHROMIUM_PATH` to use an existing browser.

**Fallback.** Missing resources, initialization errors or WebGL context loss switch the scene to [the layered renderer](../src/engine/renderer.js). When WebGL is unavailable, the bounded CPU renderer can send a batch of foil layers to a worker and recycle transferred buffers. Its sampling and lighting differ from the GPU path. Device tilt affects illumination while dragging also changes geometry.

## Source and credits

The original material parameters and the adapted directional effect are documented in [third-party notices](../THIRD_PARTY.md). The illustration generator in [tools/print-series.mjs](../tools/print-series.mjs) covers a subset of the artwork. The supplied plates are the canonical inputs. Mask generation requires ImageMagick. Regenerate in a working copy and inspect the resulting diff before updating the gallery.
