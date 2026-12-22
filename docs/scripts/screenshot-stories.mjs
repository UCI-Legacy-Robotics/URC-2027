// Screenshots every <Story id> used in content/ from the Storybook built into public/storybook, so widget pages
// show images instead of running a Storybook app per story. Run after `pnpm build:storybook`.
//
// Writes public/storybook-images/<id>.png and public/storybook-images/index.json ({ id: { width, height } } in CSS
// pixels), which lib/remark-story.ts reads to size each image.

import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const docs = resolve(import.meta.dirname, '..');
const storybook = join(docs, 'public/storybook');
const out = join(docs, 'public/storybook-images');

/** The docs column is about this wide, so panels are shot at the size readers see them. */
const panelWidth = 720;
/** Modals are laid out for the app's window. */
const modalViewport = { width: 960, height: 1600 };

function storyIds() {
  const ids = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.mdx')) {
        for (const match of readFileSync(path, 'utf8').matchAll(/<Story\s+id="([^"]+)"(?:\s+mode="(control|viewer)")?/g)) {
          ids.set(match[1], match[2] ?? 'control');
        }
      }
    }
  };
  walk(join(docs, 'content'));
  return ids;
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };

function serve() {
  const server = createServer((req, res) => {
    const path = join(storybook, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!path.startsWith(storybook) || !existsSync(path) || statSync(path).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

if (!existsSync(join(storybook, 'index.json'))) {
  console.error('public/storybook is missing: run pnpm build:storybook first');
  process.exit(1);
}

const ids = storyIds();
const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: panelWidth, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const sizes = {};

for (const [id, mode] of ids) {
  await page.setViewportSize({ width: panelWidth, height: 900 });
  await page.goto(`${origin}/iframe.html?id=${id}&viewMode=story&globals=mode:${mode}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('#storybook-root > *, [role="dialog"]'));
  await page.evaluate(() => document.fonts.ready);

  let clip;
  if (await page.$('[role="dialog"]')) {
    await page.setViewportSize(modalViewport);
    await page.waitForTimeout(500);
    const box = await page.locator('[role="dialog"]').boundingBox();
    const margin = 24;
    clip = { x: box.x - margin, y: box.y - margin, width: box.width + 2 * margin, height: box.height + 2 * margin };
  } else {
    await page.waitForTimeout(500);
    // The story's own element (its decorator sets the panel's width) plus Storybook's padding around it.
    const box = await page.locator('#storybook-root > *').first().boundingBox();
    clip = { x: 0, y: 0, width: Math.ceil(box.x * 2 + box.width), height: Math.ceil(box.y * 2 + box.height) };
  }
  clip = Object.fromEntries(Object.entries(clip).map(([key, value]) => [key, Math.max(0, Math.round(value))]));
  await page.screenshot({ path: join(out, `${id}.png`), clip });
  sizes[id] = { width: clip.width, height: clip.height };
  console.log(`${id} ${clip.width}×${clip.height}`);
}

writeFileSync(join(out, 'index.json'), `${JSON.stringify(sizes, null, 2)}\n`);
await browser.close();
server.close();
console.log(`${ids.size} stories → public/storybook-images/`);
