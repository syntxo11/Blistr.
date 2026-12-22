# Source and asset notices

This repository publishes Blistr as a portfolio project. It does not grant a blanket open-source license for the original application or its artwork. The following third-party materials retain their own terms.

| Source | Included material | Terms |
| --- | --- | --- |
| [Daniel Ilett, shaders-holo-card](https://github.com/daniel-ilett/shaders-holo-card) | Adapted directional shader logic, material values, Gradient-2.png, Gradient-3.png, ilett-mask.png and ilett-ramp.png | [MIT notice](src/licenses/Daniel-Ilett-MIT.txt) |
| [Simon Goellner, pokemon-cards-css](https://github.com/simeydotme/pokemon-cards-css/tree/main/public/img) | [Original glitter.png](src/assets/goellner/glitter.png) distributed with its [source notice](src/assets/goellner/README.txt) | [GPL v3 license supplied upstream](src/assets/goellner/LICENSE.txt) |
| [Capacitor](https://github.com/ionic-team/capacitor) | iOS host template and runtime | [MIT notice](src/licenses/Capacitor-MIT.txt) |
| [Capacitor Haptics](https://github.com/ionic-team/capacitor-plugins) | Native feedback bridge | [MIT notice](src/licenses/Haptics-MIT.txt) |

The Git blob IDs for the upstream glitter image and its license were checked against this copy. They are `2bc0e387703e5e4d6563d772ef46ec43e3158daf` and `d291055b49f5bd7f15d5c047923d38ae056f37b1`. The Daniel Ilett license matches `f7bb0d132330a4fe36367100140f5dc26d1b9a6c`.

Other dependencies are pinned by the npm lockfile. Their package distributions include their respective notices. The Blistr application and Material Studio use the assets from their current project snapshots. No external game video, game characters or Figma resource files are bundled. The visual preview uses fictional sample entries and browser-rendered screens.
