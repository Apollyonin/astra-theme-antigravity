const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/Administrator/.gemini/config/skills/motion-showreel/scripts/node_modules/playwright');

const ROOT = 'c:/Users/Administrator/Documents/Gemini Antigravity/Ad Astra';
const OUT_DIR = path.join(ROOT, 'ad-astra-xhs', 'out');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const CARDS = [
  { id: 'card-01', file: '01-cover.png' },
  { id: 'card-02', file: '02-boot-splash.png' },
  { id: 'card-03', file: '03-transitions.png' },
  { id: 'card-04', file: '04-design-system.png' },
  { id: 'card-05', file: '05-mcp-studio.png' },
  { id: 'card-06', file: '06-architecture-github.png' },
];

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const srv = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent(req.url.split('?')[0]);
    const filePath = path.normalize(path.join(ROOT, cleanUrl));
    if (!filePath.startsWith(path.normalize(ROOT))) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1800 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/ad-astra-xhs/cards.html`, { waitUntil: 'networkidle' });

  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => {})));
  });

  for (const c of CARDS) {
    const loc = page.locator(`#${c.id}`);
    const outPath = path.join(OUT_DIR, c.file);
    await loc.screenshot({ path: outPath, type: 'png' });
    const sizeKB = Math.round(fs.statSync(outPath).size / 1024);
    const box = await loc.boundingBox();
    console.log(`✓ ${c.file}: ${Math.round(box.width)}x${Math.round(box.height)} (${sizeKB} KB)`);
  }

  await browser.close();
  srv.close();
})();
