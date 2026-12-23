// Wall-clock sampling includes stalls. No smoothing, synthetic frames or FPS cap.
export const duration = 5000;
export const warmup = 800;
export function trajectory(t) {
  const phase = Math.PI * 2 * Math.min(1, Math.max(0, t));
  return [22 * Math.sin(phase * 2), 25 * Math.sin(phase)];
}
export function percentile(values, q) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)];
}
export function summarize(dt, submissionMs, opticalFrames, gpuMs = []) {
  if (!dt.length || dt.some((n) => n < 0 || !Number.isFinite(n))) throw Error('Missing frame intervals');
  const elapsed = dt.reduce((sum, t) => sum + t, 0),
    target = 1000 / 60;
  if (!elapsed) throw Error('Invalid clock');
  return {
    elapsedMs: elapsed,
    intervals: dt.length,
    fps: (dt.length * 1000) / elapsed,
    opticalFps: (opticalFrames * 1000) / elapsed,
    medianMs: percentile(dt, 0.5),
    p95Ms: percentile(dt, 0.95),
    longestMs: Math.max(...dt),
    missedAt60: dt.reduce((n, t) => n + Math.max(0, Math.round(t / target) - 1), 0),
    over33ms: dt.filter((t) => t > 33.5).length,
    jsP95: percentile(submissionMs, 0.95),
    gpuP50: percentile(gpuMs, 0.5),
    gpuSamples: gpuMs.length,
  };
}

// Sample complete optical submissions. Resolve nonblocking queries only after
// timing ends. Disjoint/unsupported/unfinished results are deliberately absent.
function gpuClock(gl) {
  const ext = gl?.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return null;
  const samples = [];
  gl.getParameter(ext.GPU_DISJOINT_EXT);
  return {
    begin() {
      const q = gl.createQuery();
      if (!q) return false;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      samples.push(q);
      return true;
    },
    end() {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
    },
    read() {
      const measured = [];
      if (!gl.isContextLost() && !gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        for (const q of samples)
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
            const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
            if (ns > 0 && Number.isFinite(ns)) measured.push(ns / 1e6);
          }
      }
      for (const q of samples) gl.deleteQuery(q);
      return measured;
    },
  };
}
export async function measure(sample, signal, onProgress) {
  const frame = () =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason);
        return;
      }
      const id = requestAnimationFrame((t) => {
        signal.removeEventListener('abort', cancel);
        resolve(t);
      });
      function cancel() {
        cancelAnimationFrame(id);
        reject(signal.reason);
      }
      signal.addEventListener('abort', cancel, { once: true });
    });
  const { ctrl, gl } = sample;
  const layout = ctrl.size;
  const check = () => {
    if (
      document.hidden ||
      layout !== ctrl.size ||
      gl?.isContextLost() ||
      (sample.scene.engine?.device?.gl !== gl && sample.mode === 'A')
    )
      throw Error('Interrupted');
  };
  const dt = [],
    cpu = [];
  let gpuMs = [],
    opticalFrames = 0;
  const timer = gpuClock(gl);
  ctrl.reset(false);
  ctrl.card.classList.add('is-tilting');
  try {
    const pre = await frame();
    for (let t = pre; t - pre < warmup; t = await frame()) {
      check();
      sample.pose(...trajectory((t - pre) / warmup));
    }
    ctrl.reset();
    ctrl.card.classList.add('is-tilting');
    await frame();
    const start = await frame();
    let stamp = start,
      updated = -Infinity;
    // Each counted pose gets a complete interval up to the following rAF.
    while (stamp - start < duration) {
      check();
      const elapsed = stamp - start;
      if (stamp - updated >= 120) {
        onProgress(elapsed / duration);
        updated = stamp;
      }
      const [x, y] = trajectory(elapsed / duration);
      const timed = dt.length % 15 === 3 && timer?.begin();
      const before = sample.frames;
      const now = performance.now();
      try {
        sample.pose(x, y);
      } finally {
        if (timed) timer.end();
      }
      cpu.push(performance.now() - now);
      if (sample.frames > before) opticalFrames++;
      const next = await frame();
      dt.push(next - stamp);
      stamp = next;
    }
    check();
    onProgress(1);
    await frame();
    check();
  } finally {
    gpuMs = timer?.read() ?? [];
    ctrl.reset();
  }
  return {
    mode: sample.mode,
    skin: sample.skin,
    backend: sample.backend,
    outputs: sample.outputs,
    cssSize: [layout.w, layout.h],
    buffer: sample.size,
    loadMs: sample.startMs,
    ...summarize(dt, cpu, opticalFrames, gpuMs),
    frameMs: dt,
    submitMs: cpu,
    gpuMs,
  };
}
