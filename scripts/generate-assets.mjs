import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const rotor = `
  <g fill="none" stroke="#2b2b2b" stroke-width="14">
    <circle cx="512" cy="512" r="300"/>
    <circle cx="512" cy="512" r="250"/>
  </g>
  <g stroke="#3d3d3d" stroke-width="14" stroke-linecap="round">
    <path d="M512 170v70M512 784v70M170 512h70M784 512h70"/>
  </g>
  <defs>
    <g id="blade">
      <path d="M60 -44 L390 -104 L610 -86 L640 -34 L640 34 L610 86 L390 104 L60 44 Z" fill="#f7f9fb"/>
    </g>
  </defs>
  <g transform="translate(512 512)">
    <use href="#blade" transform="rotate(-45)"/>
    <use href="#blade" transform="rotate(45)"/>
    <use href="#blade" transform="rotate(135)"/>
    <use href="#blade" transform="rotate(-135)"/>
    <g transform="rotate(-45)">
      <path d="M560 -92 L610 -86 L640 -34 L640 34 L610 86 L560 92 Z" fill="#ff3b30"/>
    </g>
  </g>
  <circle cx="512" cy="512" r="128" fill="#f7f9fb"/>
  <circle cx="512" cy="512" r="96" fill="#050607"/>
  <circle cx="512" cy="512" r="70" fill="#f7f9fb"/>
  <circle cx="512" cy="512" r="36" fill="#050607"/>
  <circle cx="512" cy="512" r="18" fill="#f7f9fb"/>
  <g fill="#050607">
    <circle cx="512" cy="456" r="9"/>
    <circle cx="568" cy="512" r="9"/>
    <circle cx="512" cy="568" r="9"/>
    <circle cx="456" cy="512" r="9"/>
  </g>
  <circle cx="512" cy="512" r="160" fill="none" stroke="#f7f9fb" stroke-width="24" stroke-dasharray="120 132" transform="rotate(22 512 512)"/>
`;

// Keep the complete four-blade rotor inside the canvas with a clean margin.
const ICON_SCALE = 0.86;
// Adaptive icons only show the central ~66% of the canvas, so the foreground
// needs a smaller rotor to stay inside the launcher mask.
const FOREGROUND_SCALE = 0.58;
const SPLASH_SCALE = 0.6;

function svg({ background = false, scale = 1 } = {}) {
  const bg = background ? '<rect width="1024" height="1024" fill="#000000"/>' : '';
  const body =
    scale === 1
      ? rotor
      : `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${rotor}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg}${body}</svg>`;
}

async function render(svgText, outPath, size) {
  await sharp(Buffer.from(svgText)).resize(size, size).png().toFile(outPath);
}

await mkdir('assets', { recursive: true });
await mkdir('public', { recursive: true });

const fullIcon = svg({ background: true, scale: ICON_SCALE });
await writeFile('public/icon.svg', fullIcon);
await render(fullIcon, 'public/icon-192.png', 192);
await render(fullIcon, 'public/icon-512.png', 512);

await render(fullIcon, 'assets/icon-only.png', 1024);
await render('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#000000"/></svg>', 'assets/icon-background.png', 1024);
await render(svg({ background: false, scale: FOREGROUND_SCALE }), 'assets/icon-foreground.png', 1024);
await render(svg({ background: true, scale: SPLASH_SCALE }), 'assets/splash.png', 2732);
await render(svg({ background: true, scale: SPLASH_SCALE }), 'assets/splash-dark.png', 2732);

console.log('Generated RotorWatch icon and splash assets.');
