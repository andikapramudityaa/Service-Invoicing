/**
 * Capture the Invoices overview (/invoices) in light and dark themes with the
 * seeded demo data, then composite them into a diagonal-split showcase WebP.
 *
 * Prerequisites (run from the repo root):
 *   1. Seed a fresh database without touching the local ./data/app.db:
 *        DATABASE_PATH=/tmp/opencode/ledgerly-capture/app.db npm run db:seed
 *   2. Start the app against that database on a free port, e.g. 3100:
 *        DATABASE_PATH=/tmp/opencode/ledgerly-capture/app.db npm run dev -- -p 3100
 *      (or after `npm run build`:
 *        DATABASE_PATH=/tmp/opencode/ledgerly-capture/app.db npm run start -- -p 3100)
 *   3. Capture and composite:
 *        BASE_URL=http://localhost:3100 npm run screenshots:showcase
 *
 * The script expects the server to already be running against a freshly seeded
 * database with the six demo invoices (INV-0007..INV-0012) and the expanded
 * sidebar. It logs in, opens /invoices, captures light, toggles the theme to
 * dark through the UI without reloading, captures dark, then builds the split
 * image with ImageMagick (`magick` must be on PATH).
 *
 * Environment overrides:
 *   BASE_URL            Server URL (default http://localhost:3000)
 *   ADMIN_EMAIL         Login email (default admin@example.com)
 *   ADMIN_PASSWORD      Login password (default ledgerly-demo)
 *   LIGHT_OUTPUT        Raw light capture path (default docs/screenshots/invoices-light.png)
 *   DARK_OUTPUT         Raw dark capture path (default docs/screenshots/invoices-dark.png)
 *   SHOWCASE_OUTPUT     Composite path (default docs/screenshots/invoices-light-dark.webp)
 *   WIDTH / HEIGHT      Viewport and output size (default 1440 x 960)
 *   SPLIT_TOP           Dark share of the top edge, 0..1 (default 0.72)
 *   SPLIT_BOTTOM        Dark share of the bottom edge, 0..1 (default 0.48)
 *   SEAM_WIDTH          Diagonal seam stroke width in px (default 2)
 *   ACCENT_COLOR        Seam color (default #27272a, the dark --accent token)
 *   MAX_BYTES           Maximum WebP byte size (default 250000)
 *   WEBP_QUALITY        Starting WebP quality; lowers automatically to fit (default 85)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function envString(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

function envNumber(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number, got "${raw}"`);
  return value;
}

function fromRoot(value) {
  return path.resolve(ROOT, value);
}

const BASE_URL = envString("BASE_URL", "http://localhost:3000").replace(/\/+$/, "");
const ADMIN_EMAIL = envString("ADMIN_EMAIL", "admin@example.com");
const ADMIN_PASSWORD = envString("ADMIN_PASSWORD", "ledgerly-demo");
const LIGHT_OUTPUT = fromRoot(
  envString("LIGHT_OUTPUT", "docs/screenshots/invoices-light.png"),
);
const DARK_OUTPUT = fromRoot(envString("DARK_OUTPUT", "docs/screenshots/invoices-dark.png"));
const SHOWCASE_OUTPUT = fromRoot(
  envString("SHOWCASE_OUTPUT", "docs/screenshots/invoices-light-dark.webp"),
);
const WIDTH = envNumber("WIDTH", 1440);
const HEIGHT = envNumber("HEIGHT", 960);
const SPLIT_TOP = envNumber("SPLIT_TOP", 0.72);
const SPLIT_BOTTOM = envNumber("SPLIT_BOTTOM", 0.48);
const SEAM_WIDTH = envNumber("SEAM_WIDTH", 2);
// Dark theme --accent from src/app/globals.css (light --accent is #f4f4f5, which
// would disappear against the light capture).
const ACCENT_COLOR = envString("ACCENT_COLOR", "#27272a");
const MAX_BYTES = envNumber("MAX_BYTES", 250_000);
const WEBP_QUALITY = envNumber("WEBP_QUALITY", 85);

if (!(SPLIT_TOP >= 0 && SPLIT_TOP <= 1) || !(SPLIT_BOTTOM >= 0 && SPLIT_BOTTOM <= 1)) {
  throw new Error("SPLIT_TOP and SPLIT_BOTTOM must be between 0 and 1.");
}

function runMagick(args) {
  try {
    return execFileSync("magick", args, { encoding: "utf8" });
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new Error("ImageMagick (`magick`) is required on PATH for compositing.");
    }
    throw error;
  }
}

function imageSize(file) {
  const [w, h] = runMagick(["identify", "-format", "%w %h", file]).trim().split(/\s+/).map(Number);
  return { width: w, height: h };
}

const HIDE_OVERLAYS_CSS = `
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
    caret-color: transparent !important;
  }
  html, body {
    scrollbar-width: none !important;
  }
  ::-webkit-scrollbar {
    display: none !important;
    width: 0 !important;
    height: 0 !important;
  }
  [data-sonner-toaster],
  [data-sonner-toast] {
    display: none !important;
  }
  [role="tooltip"] {
    display: none !important;
  }
  :focus,
  :focus-visible {
    outline: none !important;
  }
`;

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForLoadState("networkidle");
}

async function clearTransientUi(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });
  // Park the pointer in an inert corner so no row/link/button hover state shows.
  await page.mouse.move(WIDTH - 2, HEIGHT - 2);
}

async function capture() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await page.locator("#email").fill(ADMIN_EMAIL);
    await page.locator("#password").fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/invoices$/, { waitUntil: "networkidle" });

    // Fresh navigation clears the login toast and resets scroll/filters.
    await page.goto(`${BASE_URL}/invoices`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: "Invoices" }).waitFor();

    const bodyText = await page.locator("body").innerText();
    if (!bodyText.includes("Showing 6 invoices")) {
      throw new Error(
        "Expected the seeded demo state (6 invoices). Seed a fresh database before capturing.",
      );
    }
    for (const number of ["INV-0012", "INV-0011", "INV-0010", "INV-0009", "INV-0008", "INV-0007"]) {
      if (!bodyText.includes(number)) {
        throw new Error(`Missing seeded invoice ${number} on /invoices. Seed a fresh database.`);
      }
    }

    const sidebarWidth = await page.locator("#app-sidebar").evaluate((el) => el.clientWidth);
    if (sidebarWidth < 200) {
      throw new Error(`Expected the expanded sidebar (got ${sidebarWidth}px).`);
    }

    await page.addStyleTag({ content: HIDE_OVERLAYS_CSS });
    await settle(page);
    await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
    await clearTransientUi(page);
    await settle(page);

    fs.mkdirSync(path.dirname(LIGHT_OUTPUT), { recursive: true });
    fs.mkdirSync(path.dirname(DARK_OUTPUT), { recursive: true });
    fs.mkdirSync(path.dirname(SHOWCASE_OUTPUT), { recursive: true });

    await page.screenshot({
      path: LIGHT_OUTPUT,
      animations: "disabled",
      caret: "hide",
    });

    // Toggle the theme through the real UI on the same page, no reload.
    await page.getByRole("button", { name: "Change color theme" }).click();
    await page.getByRole("menuitem", { name: "Dark", exact: true }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    await page.getByRole("menu").waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor === "rgb(9, 9, 11)",
    );
    await settle(page);
    await clearTransientUi(page);
    await settle(page);
    await page.waitForTimeout(100);

    const darkBodyText = await page.locator("body").innerText();
    if (!darkBodyText.includes("Showing 6 invoices")) {
      throw new Error("Invoice data changed between the light and dark captures.");
    }

    await page.screenshot({
      path: DARK_OUTPUT,
      animations: "disabled",
      caret: "hide",
    });

    await context.close();
  } finally {
    await browser.close();
  }
}

function composite() {
  for (const file of [LIGHT_OUTPUT, DARK_OUTPUT]) {
    if (!fs.existsSync(file)) throw new Error(`Missing capture: ${file}`);
    const { width, height } = imageSize(file);
    if (width !== WIDTH || height !== HEIGHT) {
      throw new Error(
        `Capture ${path.basename(file)} is ${width}x${height}; expected ${WIDTH}x${HEIGHT}.`,
      );
    }
  }

  const topX = WIDTH * SPLIT_TOP;
  const bottomX = WIDTH * SPLIT_BOTTOM;
  const tempBase = fs.existsSync("/tmp/opencode") ? "/tmp/opencode" : os.tmpdir();
  const tempDir = fs.mkdtempSync(path.join(tempBase, "ledgerly-showcase-"));

  try {
    // Supersample the polygon mask so the diagonal edge is smooth.
    const scale = 4;
    const mask = path.join(tempDir, "mask.png");
    runMagick([
      "-size",
      `${WIDTH * scale}x${HEIGHT * scale}`,
      "xc:black",
      "-fill",
      "white",
      "-stroke",
      "none",
      "-draw",
      `polygon 0,0 ${topX * scale},0 ${bottomX * scale},${HEIGHT * scale} 0,${HEIGHT * scale}`,
      "-filter",
      "Lanczos",
      "-resize",
      `${WIDTH}x${HEIGHT}`,
      "png:" + mask,
    ]);

    const maskedDark = path.join(tempDir, "dark-masked.png");
    runMagick([
      DARK_OUTPUT,
      mask,
      "-alpha",
      "off",
      "-compose",
      "CopyOpacity",
      "-composite",
      "png:" + maskedDark,
    ]);

    const split = path.join(tempDir, "split.png");
    runMagick([
      LIGHT_OUTPUT,
      maskedDark,
      "-compose",
      "Over",
      "-composite",
      "png:" + split,
    ]);

    const seamed = path.join(tempDir, "seamed.png");
    runMagick([
      split,
      "-fill",
      "none",
      "-stroke",
      ACCENT_COLOR,
      "-strokewidth",
      String(SEAM_WIDTH),
      "-draw",
      `line ${topX},0 ${bottomX},${HEIGHT}`,
      "-strip",
      "png:" + seamed,
    ]);

    const qualitySteps = [85, 82, 80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60, 55, 50, 45, 40];
    const qualities = [
      ...new Set([WEBP_QUALITY, ...qualitySteps.filter((q) => q < WEBP_QUALITY)]),
    ];

    let chosenQuality = null;
    let finalBytes = 0;
    for (const quality of qualities) {
      runMagick([
        seamed,
        "-strip",
        "-quality",
        String(quality),
        "-define",
        "webp:method=6",
        "webp:" + SHOWCASE_OUTPUT,
      ]);
      finalBytes = fs.statSync(SHOWCASE_OUTPUT).size;
      chosenQuality = quality;
      if (finalBytes <= MAX_BYTES) break;
    }

    if (finalBytes > MAX_BYTES) {
      throw new Error(
        `Could not fit ${path.basename(SHOWCASE_OUTPUT)} under ${MAX_BYTES} bytes (last try: ${finalBytes} bytes at quality ${chosenQuality}).`,
      );
    }

    const { width, height } = imageSize(SHOWCASE_OUTPUT);
    if (width !== WIDTH || height !== HEIGHT) {
      throw new Error(
        `Composite is ${width}x${height}; expected ${WIDTH}x${HEIGHT}.`,
      );
    }

    return { chosenQuality, finalBytes, width, height };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function main() {
  const target = `${BASE_URL}/invoices`;
  console.log(`Capturing ${target} at ${WIDTH}x${HEIGHT}...`);
  await capture();
  console.log(`  light: ${path.relative(ROOT, LIGHT_OUTPUT)} (${fs.statSync(LIGHT_OUTPUT).size} bytes)`);
  console.log(`  dark:  ${path.relative(ROOT, DARK_OUTPUT)} (${fs.statSync(DARK_OUTPUT).size} bytes)`);

  const result = composite();
  console.log(
    `Showcase: ${path.relative(ROOT, SHOWCASE_OUTPUT)} (${result.width}x${result.height}, ` +
      `${result.finalBytes} bytes, WebP quality ${result.chosenQuality})`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
