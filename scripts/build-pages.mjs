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
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of files) {
  await cp(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
await mkdir(new URL('assets/', output), { recursive: true });
await cp(new URL('../assets/mpl-school-logo.png', import.meta.url), new URL('assets/mpl-school-logo.png', output));
