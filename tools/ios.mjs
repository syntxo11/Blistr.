import { spawnSync } from 'node:child_process';
const action = process.argv[2];
if (!['sync', 'open'].includes(action)) throw new Error('Expected sync or open');
const result = spawnSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', action, 'ios'], {
  stdio: 'inherit',
  env: { ...process.env, CAP_TELEMETRY_DISABLED: '1' },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
