/**
 * Regenerates every brand asset from packages/ui/src/brand.ts:
 *   pnpm brand:assets
 * Renders with the Playwright Chromium bundled for the web e2e tests.
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brandMarkSvg, colors, markPalettes } from "@psycoach/ui";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "apps/web/package.json"));
const { chromium } = require("@playwright/test") as typeof import("@playwright/test");

const navy = colors.navy900;
const dark = brandMarkSvg(markPalettes.dark);
const darkSmall = brandMarkSvg(markPalettes.dark, { bubble: false });
const light = brandMarkSvg(markPalettes.light);

/** A square canvas with optional background and the mark scaled to `scale` of the width. */
const canvas = (size: number, svg: string, scale: number, bg = "transparent", radius = 0) =>
  `<div style="width:${size}px;height:${size}px;background:${bg};border-radius:${radius}px;display:flex;align-items:center;justify-content:center">` +
  `<div style="width:${size * scale}px;height:${size * scale}px">${svg}</div></div>`;

/** Minimal ICO writer: header + directory + PNG payloads. */
function buildIco(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2); // palette
    dir.writeUInt8(0, o + 3); // reserved
    dir.writeUInt16LE(1, o + 4); // colour planes
    dir.writeUInt16LE(32, o + 6); // bits per pixel
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...images.map((i) => i.data)]);
}

async function main() {
  // Vector sources
  const brandDir = path.join(root, "packages/ui/brand");
  mkdirSync(brandDir, { recursive: true });
  writeFileSync(path.join(brandDir, "psychcoach-mark-light.svg"), light);
  writeFileSync(path.join(brandDir, "psychcoach-mark-dark.svg"), dark);
  writeFileSync(path.join(brandDir, "psychcoach-mark-small-dark.svg"), darkSmall);
  // Web favicon (Next.js app/icon.svg convention): navy rounded tile + small mark.
  writeFileSync(
    path.join(root, "apps/web/src/app/icon.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${navy}"/>` +
      `<g transform="translate(6 6) scale(0.8125)">${darkSmall.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</g></svg>`,
  );

  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const render = async (html: string, size: number, out: string, transparent = false) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:transparent">${html}</body>`);
    await page.screenshot({
      path: out,
      omitBackground: transparent,
      clip: { x: 0, y: 0, width: size, height: size },
    });
  };
  const mobile = (f: string) => path.join(root, "apps/mobile/assets", f);
  // Android launcher icon (legacy, full-bleed square; Android applies its own mask).
  await render(canvas(1024, dark, 0.72, navy), 1024, mobile("icon.png"));
  // Adaptive icon foreground: transparent, mark within the central 66% safe zone.
  await render(canvas(1024, dark, 0.56), 1024, mobile("adaptive-icon.png"), true);
  // Splash image (shown centred on navy by expo-splash-screen).
  await render(canvas(1024, dark, 0.8), 1024, mobile("splash.png"), true);
  await render(canvas(48, darkSmall, 0.9, navy, 10), 48, mobile("favicon.png"));
  // In-app mark for navy surfaces (sign-in header).
  await render(canvas(256, dark, 1), 256, mobile("logo-mark.png"), true);
  // iOS/Safari home-screen icon for the web app.
  await render(
    canvas(180, dark, 0.74, navy),
    180,
    path.join(root, "apps/web/src/app/apple-icon.png"),
  );
  // Web app manifest icons (Android "Add to home screen" / installable PWA).
  const publicDir = path.join(root, "apps/web/public");
  mkdirSync(publicDir, { recursive: true });
  for (const size of [192, 512]) {
    await render(
      canvas(size, dark, 0.74, navy, size * 0.22),
      size,
      path.join(publicDir, `icon-${size}.png`),
      true,
    );
  }
  // Maskable: full-bleed navy, mark inside the 80% safe circle.
  await render(canvas(512, dark, 0.6, navy), 512, path.join(publicDir, "icon-maskable-512.png"));
  // favicon.ico source tiles (16/32/48) for legacy browsers and /favicon.ico requests.
  const icoDir = path.join(root, "packages/ui/brand/ico");
  mkdirSync(icoDir, { recursive: true });
  for (const size of [16, 32, 48]) {
    await render(
      canvas(size, darkSmall, 0.86, navy, size * 0.2),
      size,
      path.join(icoDir, `${size}.png`),
      true,
    );
  }
  await browser.close();
  // Pack the PNG tiles into a multi-resolution ICO (PNG-compressed entries, supported by all
  // current browsers and Windows Vista+).
  const tiles = [16, 32, 48].map((size) => ({
    size,
    data: readFileSync(path.join(icoDir, `${size}.png`)),
  }));
  writeFileSync(path.join(root, "apps/web/src/app/favicon.ico"), buildIco(tiles));
  console.log("brand assets generated");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
