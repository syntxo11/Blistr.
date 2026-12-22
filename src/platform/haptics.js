// Bundle this adapter separately. All other modules also run directly in a browser.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export function haptics(host, bridge = Capacitor, plugin = Haptics) {
  const native = bridge.isNativePlatform() && bridge.isPluginAvailable('Haptics');
  const vibration = host.navigator?.vibrate?.bind(host.navigator);
  return {
    supported: native || Boolean(vibration),
    play(pattern) {
      try {
        if (!native) {
          vibration?.(pattern);
          return;
        }
        // A single native impulse avoids lingering timers on interrupted gestures.
        const level = Array.isArray(pattern) ? Math.max(...pattern.filter((_, i) => i % 2 === 0)) : pattern;
        const style = level < 10 ? ImpactStyle.Light : level < 20 ? ImpactStyle.Medium : ImpactStyle.Heavy;
        void plugin.impact({ style }).catch(() => {});
      } catch {
        // Feedback is optional and cannot interrupt a dose confirmation.
      }
    },
  };
}
