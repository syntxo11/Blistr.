# Inside the blister

[Overview](../README.md) · [Architecture](architecture.md) · [Measurements](performance.md)

![An interactive Ginkgo blister with its illustration, metal, film and reflection switches](media/inside.webp)

Open `/inside.html` on the local demo. The viewer creates a [BlisterScene](../src/engine/blister.js) with a fictional 12-pocket specimen. It uses the same scene implementation as the app and never opens a medication profile.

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

**Presentation.** [The renderer](../src/engine/renderer.js) shares a WebGL 2 device across the optical surfaces for a scene. It presents separate canvas outputs so the tablet geometry can occlude the rear film without hiding the top glaze. A shared context still requires multiple draw calls. On a medication switch the previous view can remain visible until its replacement has presented a frame.

**Fallback.** When WebGL is unavailable, the bounded CPU renderer can send a batch of foil layers to a worker and recycle transferred buffers. Its sampling and lighting differ from the GPU path. Device tilt affects illumination while dragging also changes geometry.

## Source and credits

The original material parameters and the adapted directional effect are documented in [third-party notices](../THIRD_PARTY.md). The illustration generator in [tools/print-series.mjs](../tools/print-series.mjs) covers a subset of the artwork. The supplied plates are the canonical inputs. Mask generation requires ImageMagick. Regenerate in a working copy and inspect the resulting diff before updating the gallery.
