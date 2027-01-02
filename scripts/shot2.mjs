import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:4173/Gagan-Dash-board/', { waitUntil: 'networkidle' });
await page.waitForSelector('h1', { timeout: 20000 });
await page.waitForTimeout(2500);
const tabs = ['Overview','Sales','Purchases','Pricing','Parties','Production','Stock & tanks','Orders','Receivables','Ledger','Data source'];
for (const t of tabs) {
  const b = page.getByRole('button', { name: t, exact: true }).first();
  if (await b.count() === 0) { console.log('MISSING TAB', t); continue; }
  await b.click(); await page.waitForTimeout(900);
  await page.screenshot({ path: `/tmp/shots-${t.replace(/[^a-z0-9]/gi,'-')}.png`, fullPage: true });
}
console.log('PAGEERRORS:', errors.length ? errors.join(' || ') : 'none');
await browser.close();
