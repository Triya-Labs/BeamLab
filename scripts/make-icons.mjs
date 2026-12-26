// Draws the PNG icons from public/icons/icon.svg. Run `npm run icons` after changing the SVG.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const dir = new URL('../public/icons/', import.meta.url).pathname;
const svg = await readFile(dir + 'icon.svg', 'utf8');
// no rounded corners where the system cuts its own shape, and a smaller mark inside the safe zone
const full = svg.replace(' rx="13"', '');
const maskable = full
  .replace('<path', '<g transform="translate(9.6 9.6) scale(.7)"><path')
  .replace('</svg>', '</g></svg>');

const png = (source, size, name) =>
  sharp(Buffer.from(source), { density: (72 * size) / 64 })
    .resize(size, size)
    .png()
    .toFile(dir + name);

await Promise.all([
  png(svg, 192, 'icon-192.png'),
  png(svg, 512, 'icon-512.png'),
  png(maskable, 512, 'maskable-512.png'),
  png(full, 180, 'apple-touch-icon.png'),
]);
