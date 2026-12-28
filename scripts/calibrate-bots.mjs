// Runs scripts/calibrate-bots.ts through Vite's local TypeScript module loader (no network or extra deps).
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});

let exitCode = 0;
try {
  const mod = await server.ssrLoadModule('/scripts/calibrate-bots.ts');
  await mod.runCalibration(process.argv.slice(2));
} catch (err) {
  console.error(err);
  exitCode = 1;
} finally {
  await server.close();
}
setTimeout(() => process.exit(exitCode), 50);
