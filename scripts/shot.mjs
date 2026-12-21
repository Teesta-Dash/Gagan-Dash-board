import { chromium } from 'playwright';
const base = process.env.BASE || 'http://127.0.0.1:4173';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForSelector('h1', { timeout: 20000 });
await page.waitForTimeout(2500);
console.log('TITLE:', await page.title());
console.log('H1:', await page.locator('h1').first().innerText());
const kpis = await page.locator('.panel p.text-\\[26px\\], .panel p.text-\\[28px\\]').allInnerTexts();
console.log('KPIs:', kpis.join(' | '));
await page.screenshot({ path: 'scripts/out/01-overview.png', fullPage: true });

const tabs = ['Sales','Purchases','Production','Stock & tanks','Orders','Receivables','Ledger','Data source'];
let i = 2;
for (const t of tabs) {
  await page.getByRole('button', { name: t, exact: true }).first().click();
  await page.waitForTimeout(1400);
  const name = t.replace(/[^a-z]/gi, '-').toLowerCase();
  await page.screenshot({ path: `scripts/out/${String(i).padStart(2,'0')}-${name}.png`, fullPage: true });
  i++;
}
console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
await browser.close();
