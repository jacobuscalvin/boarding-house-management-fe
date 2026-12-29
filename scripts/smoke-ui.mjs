/**
 * Browser smoke test for the demo seed. It uses an installed Chrome/Edge rather
 * than downloading a browser at install time. Requires the API and Vite dev
 * server to be running and the demo seed to have been applied.
 *
 *   SMOKE_ADMIN_EMAIL=admin@bhm.local SMOKE_ADMIN_PASSWORD=... npm run smoke:ui
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const baseUrl = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173';
const email = process.env.SMOKE_ADMIN_EMAIL;
const password = process.env.SMOKE_ADMIN_PASSWORD;
if (!email || !password) {
  console.error('SMOKE_ADMIN_EMAIL and SMOKE_ADMIN_PASSWORD are required.');
  process.exit(2);
}

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('No Chrome/Edge executable found. Set CHROME_PATH.');
  process.exit(2);
}

const outputDir = path.resolve('test-results');
fs.mkdirSync(outputDir, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  // A 401 from the anonymous session bootstrap is expected on public pages
  // and on the login page. Real exceptions are captured via pageerror and the
  // response listener below.
  if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
    browserErrors.push(`console: ${message.text()}`);
  }
});
page.on('response', (response) => {
  const url = response.url();
  const expectedAnonymousSession = response.status() === 401 && url.endsWith('/api/v1/auth/session');
  if (response.status() >= 400 && !expectedAnonymousSession) {
    browserErrors.push(`http ${response.status()}: ${url}`);
  }
});

try {
  // Public guest journey: property/floor selectors, published plan, room detail.
  await page.goto(`${baseUrl}/floor-plans`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Ground Floor' }).waitFor();
  const publicBlocks = page.locator('[data-room-block="true"]');
  if ((await publicBlocks.count()) < 4) throw new Error('Expected the seeded public floor plan to contain room blocks.');
  const publicBody = await page.locator('body').innerText();
  if (!publicBody.includes('Kost Melati') || publicBody.includes('Budi Santoso')) {
    throw new Error('Public page did not show the public property or leaked a tenant name.');
  }
  await page.screenshot({ path: path.join(outputDir, 'public-floor-plan.png'), fullPage: true });

  await publicBlocks.first().click();
  await page.waitForURL(/\/rooms\/[0-9a-f-]+$/);
  await page.getByRole('heading', { name: /Room 101/ }).waitFor();
  const publicRoomText = await page.locator('body').innerText();
  if (publicRoomText.includes('Budi Santoso') || publicRoomText.includes('INV-') || publicRoomText.includes('profileNotes')) {
    throw new Error('Public room detail leaked private tenant or finance information.');
  }
  await page.screenshot({ path: path.join(outputDir, 'public-room-detail.png'), fullPage: true });

  // Admin journey: authenticate, load the designer, open the authorized room drawer.
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Interactive room floor plans' }).waitFor();
  await page.getByTestId('floor-plan-viewer').waitFor();
  await page.getByRole('button', { name: 'Publish layout' }).waitFor();
  const adminBlocks = page.locator('[data-room-block="true"]');
  if ((await adminBlocks.count()) < 4) throw new Error('Expected the admin designer to show the seeded room blocks.');
  await page.screenshot({ path: path.join(outputDir, 'admin-floor-plan-designer.png'), fullPage: true });

  await adminBlocks.first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('heading', { name: 'Current tenant' }).waitFor();
  const drawerText = await dialog.innerText();
  if (!drawerText.includes('Budi Santoso') || !drawerText.includes('INV-')) {
    throw new Error('Admin room drawer did not expose the authorized tenant and invoice projection.');
  }
  await page.screenshot({ path: path.join(outputDir, 'admin-room-detail.png'), fullPage: true });
  await page.getByRole('button', { name: 'Close room details' }).click();

  // Inventory onboarding surface: property controls, floors, rooms, and forms.
  await page.getByRole('link', { name: 'Inventory' }).click();
  await page.waitForURL('**/admin/inventory');
  await page.getByRole('heading', { name: 'Property & room inventory' }).waitFor();
  await page.getByRole('heading', { name: 'Ground Floor' }).waitFor();
  if ((await page.getByRole('button', { name: 'Manage room' }).count()) < 4) {
    throw new Error('Inventory should list the seeded rooms with management actions.');
  }
  await page.getByRole('button', { name: '+ New property' }).click();
  await page.getByRole('heading', { name: 'Create a property' }).waitFor();
  await page.getByRole('button', { name: 'Cancel new property' }).click();
  await page.getByRole('button', { name: '+ Add room' }).first().click();
  await page.getByLabel('Room number').waitFor();
  await page.screenshot({ path: path.join(outputDir, 'admin-inventory.png'), fullPage: true });
  await page.getByRole('button', { name: 'Cancel add room' }).click();

  await page.getByRole('button', { name: 'Manage room' }).first().click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Current tenant' }).waitFor();
  const inventoryDrawerText = await page.getByRole('dialog').innerText();
  if (!inventoryDrawerText.includes('Budi Santoso') || !inventoryDrawerText.includes('INV-')) {
    throw new Error('Inventory room drawer lost the authorized tenant/finance projection.');
  }
  await page.getByRole('button', { name: 'Close room details' }).click();

  // Responsive check: a phone-sized guest must not get horizontal overflow.
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on('pageerror', (error) => browserErrors.push(`mobile pageerror: ${error.message}`));
  await mobilePage.goto(`${baseUrl}/floor-plans`, { waitUntil: 'networkidle' });
  await mobilePage.getByTestId('floor-plan-viewer').waitFor();
  const hasHorizontalOverflow = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  if (hasHorizontalOverflow) {
    throw new Error('Public floor plan page overflows horizontally at a 390px viewport.');
  }
  await mobilePage.screenshot({ path: path.join(outputDir, 'public-floor-plan-mobile.png'), fullPage: true });
  await mobileContext.close();

  if (browserErrors.length > 0) {
    throw new Error(`Browser console reported errors:\n${browserErrors.join('\n')}`);
  }
  console.log('UI smoke passed: public plan, public room detail, admin login, admin designer, admin room drawer, inventory onboarding surface, mobile layout.');
  console.log(`Screenshots saved to ${outputDir}`);
} finally {
  await browser.close();
}
