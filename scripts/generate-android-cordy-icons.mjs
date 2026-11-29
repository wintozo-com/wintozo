import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const resDir = resolve(root, "android/app/src/main/res");

const LEGACY_DENSITIES = [
  ["mdpi", 48],
  ["hdpi", 72],
  ["xhdpi", 96],
  ["xxhdpi", 144],
  ["xxxhdpi", 192],
];

// Adaptive foreground: 108dp в логических единицах Android.
const FOREGROUND_DENSITIES = [
  ["mdpi", 108],
  ["hdpi", 162],
  ["xhdpi", 216],
  ["xxhdpi", 324],
  ["xxxhdpi", 432],
];

const SPLASH_DIRS = [
  "drawable",
  "drawable-land-mdpi",
  "drawable-land-hdpi",
  "drawable-land-xhdpi",
  "drawable-land-xxhdpi",
  "drawable-land-xxxhdpi",
  "drawable-port-mdpi",
  "drawable-port-hdpi",
  "drawable-port-xhdpi",
  "drawable-port-xxhdpi",
  "drawable-port-xxxhdpi",
];

const C_PATH = "M86 42.5A27 27 0 1 0 86 85.5";

function defs() {
  return `
    <defs>
      <linearGradient id="cordy" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#4fb6ef"/>
        <stop offset="0.52" stop-color="#1e74b4"/>
        <stop offset="1" stop-color="#0d3c63"/>
      </linearGradient>
      <linearGradient id="cordySplash" x1="0" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#f7fcff"/>
        <stop offset="0.55" stop-color="#e6f5ff"/>
        <stop offset="1" stop-color="#cfe7f8"/>
      </linearGradient>
    </defs>`;
}

function mark(shape, viewBox = 128) {
  const background =
    shape === "round"
      ? `<circle cx="64" cy="64" r="64" fill="url(#cordy)"/>`
      : `<rect width="128" height="128" rx="${shape === "soft" ? 28 : 0}" fill="url(#cordy)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBox} ${viewBox}">
    ${defs()}
    ${background}
    <path d="${C_PATH}" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
  </svg>`;
}

function adaptiveForeground() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
    ${defs()}
    <g transform="translate(21 21) scale(0.515625)">
      <rect width="128" height="128" rx="28" fill="url(#cordy)"/>
      <path d="${C_PATH}" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function splash(width, height) {
  const size = Math.round(Math.min(width, height) * 0.26);
  const x = Math.round((width - size) / 2);
  const y = Math.round((height - size) / 2 - size * 0.08);
  const scale = size / 128;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
    ${defs()}
    <rect width="${width}" height="${height}" fill="url(#cordySplash)"/>
    <circle cx="${Math.round(width * 0.12)}" cy="${Math.round(height * 0.12)}" r="${Math.round(Math.min(width, height) * 0.42)}" fill="#ffffff" opacity="0.38"/>
    <circle cx="${Math.round(width * 0.9)}" cy="${Math.round(height * 0.88)}" r="${Math.round(Math.min(width, height) * 0.36)}" fill="#9ed9ff" opacity="0.28"/>
    <g transform="translate(${x} ${y}) scale(${scale})">
      <rect width="128" height="128" rx="28" fill="url(#cordy)"/>
      <path d="${C_PATH}" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
      <rect x="1.5" y="1.5" width="125" height="125" rx="26.5" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="3"/>
    </g>
  </svg>`;
}

async function render(svg, target, width, height = width) {
  await sharp(Buffer.from(svg)).resize(width, height).png().toFile(target);
}

for (const [density, size] of LEGACY_DENSITIES) {
  const dir = resolve(resDir, `mipmap-${density}`);
  await render(mark("square"), resolve(dir, "ic_launcher.png"), size);
  await render(mark("round"), resolve(dir, "ic_launcher_round.png"), size);
}

for (const [density, size] of FOREGROUND_DENSITIES) {
  await render(
    adaptiveForeground(),
    resolve(resDir, `mipmap-${density}`, "ic_launcher_foreground.png"),
    size
  );
}

for (const dirName of SPLASH_DIRS) {
  const dir = resolve(resDir, dirName);
  const target = resolve(dir, "splash.png");
  const { width, height } = await sharp(target).metadata();
  await render(splash(width, height), target, width, height);
}

// Подтверждение, что генерация прошла: размеры одного из ключевых файлов.
const check = await sharp(resolve(resDir, "mipmap-xxxhdpi/ic_launcher.png")).metadata();
console.log(`Cordy Android icons generated. Launcher: ${check.width}x${check.height}`);
