import { cp, mkdir, rm } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const files = [
  'index.html',
  'led-control.html',
  'bridge.html',
  'school.css',
  'led-control.css',
  'led-control.js',
  'bridge-control.js',
  'manifest.webmanifest',
  'service-worker.js',
  'pwa-register.js',
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of files) {
  await cp(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
await mkdir(new URL('assets/', output), { recursive: true });
await cp(new URL('../assets/mpl-school-logo.png', import.meta.url), new URL('assets/mpl-school-logo.png', output));
for (const icon of ['pwa-icon-192.png', 'pwa-icon-512.png', 'pwa-maskable-512.png']) {
  await cp(new URL(`../assets/${icon}`, import.meta.url), new URL(`assets/${icon}`, output));
}
