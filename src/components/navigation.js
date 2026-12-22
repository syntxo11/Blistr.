const navigationTabs = ['home', 'reminders', 'calendar'];
const navLens = document.querySelector('.nav-liquid-lens');
export function navigation(motionReduced) {
  let lensIndex = 0,
    lensAnimation = null;
  // Equal-width cells keep the old elastic lens entirely on the compositor.
  // Read its current pose only when a new tap interrupts an animation.
  function updateNavLens(tab, animated = false) {
    const index = navigationTabs.indexOf(tab);
    if (index < 0 || !navLens) return;
    let from = lensIndex,
      sx = 1,
      sy = 1;
    if (lensAnimation && typeof DOMMatrixReadOnly === 'function' && navLens.offsetWidth) {
      try {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(navLens).transform);
        from = matrix.m41 / navLens.offsetWidth;
        sx = matrix.a;
        sy = matrix.d;
      } catch {}
    }
    lensAnimation?.cancel();
    lensAnimation = null;
    navLens.style.setProperty('--nav-index', String(index));
    lensIndex = index;
    if (
      !animated ||
      motionReduced() ||
      typeof navLens.animate !== 'function' ||
      Math.abs(index - from) < 0.005
    )
      return;
    const delta = index - from,
      stretch = 1 + Math.min(0.48, Math.abs(delta) * 0.3);
    const pose = (x, a = 1, b = 1) => 'translateX(' + x * 100 + '%) scale(' + a + ',' + b + ')';
    const frames = [
      { offset: 0, transform: pose(from, sx, sy) },
      { offset: 0.27, transform: pose(from + delta * 0.28, stretch, 0.96) },
      { offset: 0.65, transform: pose(from + delta * 0.8, 1.13, 0.98) },
      { offset: 0.86, transform: pose(index + Math.sign(delta) * 0.033, 0.96, 1.025) },
      { offset: 1, transform: pose(index) },
    ];
    const animation = navLens.animate(frames, {
      duration: 610,
      easing: 'cubic-bezier(.19,.67,.22,1)',
      fill: 'both',
    });
    lensAnimation = animation;
    animation.finished
      .catch(() => {})
      .then(() => {
        if (lensAnimation === animation) {
          animation.cancel();
          lensAnimation = null;
        }
      });
  }
  return { updateNavLens };
}
