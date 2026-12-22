// One message contains every software plane for the same optical angle.
import { SoftwareSurface } from './software.js';
let textures;
const surfaces = [];
self.onmessage = ({ data }) => {
  if (data.textures) {
    textures = data.textures;
    return;
  }
  const frames = data.jobs.map(({ i, args }) => {
    // The scalar renderer writes RGBA directly. Only the UI owns a canvas.
    const surface = (surfaces[i] ??= new SoftwareSurface(
      {
        getContext: () => ({
          createImageData: (width, height) => ({
            width,
            height,
            data: new Uint8ClampedArray(width * height * 4),
          }),
          putImageData() {},
        }),
      },
      textures,
      i,
    ));
    // putImageData on the main thread has already copied the last result.
    // Reuse its transferred buffer while keeping the geometry cache intact.
    const prev = surface.image;
    if (prev && prev.width === args[0] && prev.height === args[1]) {
      const recycled = data.recycle?.[i],
        length = prev.width * prev.height * 4;
      prev.data = recycled?.length === length ? recycled : new Uint8ClampedArray(length);
    }
    surface.render(...args);
    const image = surface.image;
    const pixels = image.data;
    return { i, w: image.width, h: image.height, pixels, memory: surface.memory };
  });
  self.postMessage(
    { frames, revision: data.revision },
    frames.map((f) => f.pixels.buffer),
  );
};
