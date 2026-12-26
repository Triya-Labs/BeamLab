import { expect, test, type Page } from '@playwright/test';

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});

test.afterEach(() => expect(errors).toEqual([]));

const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

const results = async (page: Page) => ({
  verdict: await page.locator('#verdict .n').allTextContents(),
  reactions: await page
    .locator('#beam text')
    .filter({ hasText: /^[A-Z] {2}/ })
    .allTextContents(),
  shear: await page.locator('[data-dg=V] svg').innerHTML(),
  moment: await page.locator('[data-dg=M] svg').innerHTML(),
});

test('starts light even when the system is dark, and remembers the choice @phone', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await theme(page)).toBe('light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.click('#b-theme');
  expect(await theme(page)).toBe('dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(21, 21, 21)');
  await page.reload();
  expect(await theme(page)).toBe('dark');
});

test('the top bar links out and fits the screen @phone', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#b-home')).toHaveAttribute('href', 'https://www.openengtools.com');
  await expect(page.locator('#b-bug')).toHaveAttribute('href', /Triya-Labs\/BeamLab\/issues\/new/);
  for (const id of ['#b-home', '#b-bug', '#b-help', '#b-theme']) {
    await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the moving load changes reactions, shear, moment and the checks @phone', async ({ page }) => {
  await page.goto('/');
  const without = await results(page);
  await page.click('#t-moving');
  await page.locator('#tb-pos').fill('250');
  await page.click('#t-diagrams');
  const left = await results(page);
  await page.locator('#tb-pos').fill('600');
  await expect(page.locator('#tb-at')).toContainText('5.52');
  await expect.poll(async () => (await results(page)).verdict[1]).not.toBe(left.verdict[1]);
  const right = await results(page);
  for (const k of ['reactions', 'shear', 'moment'] as const) {
    expect(left[k]).not.toEqual(without[k]);
    expect(right[k]).not.toEqual(left[k]);
  }
  // the checks cover the worst position, so they do not depend on where the train stands
  expect(right.verdict[0]).toBe(left.verdict[0]);
  expect(right.verdict[0]).not.toBe(without.verdict[0]);
  await page.click('#tb-off');
  expect((await results(page)).reactions).toEqual(without.reactions);
});

test('rolling moves the train on its own', async ({ page }) => {
  await page.goto('/#moving');
  await page.click('#tb-play');
  const at = () => page.locator('#tb-at').textContent();
  const first = await at();
  await expect.poll(at).not.toBe(first);
  await page.click('#tb-play');
  await expect(page.locator('#tb-play')).toHaveText('Roll the load');
});

test('a typed cut position is kept exactly', async ({ page }) => {
  await page.goto('/');
  await page.fill('#cutx', '1.2345');
  await page.press('#cutx', 'Tab');
  await expect(page.locator('#cutx')).toHaveValue('1.2345');
});

test('an unusable value keeps the last good one', async ({ page }) => {
  await page.goto('/');
  await page.fill('#f-m-L', '0');
  await page.press('#f-m-L', 'Tab');
  await expect(page.locator('#f-m-L')).toHaveValue('8');
});

test('every tab draws and the PDF downloads', async ({ page }) => {
  await page.goto('/');
  for (const t of ['section-cut', 'checks', 'hand', 'moving', 'vibration', 'diagrams', 'report']) {
    await page.click(`#t-${t}`);
    await expect(page.locator('#panel')).not.toContainText('hit an error');
  }
  await expect(page.locator('#rp-p svg').first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.click('#rp-dl');
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});

test('about shows version, license and source', async ({ page }) => {
  await page.goto('/');
  await page.click('#b-file');
  await page.click('[data-act=about]');
  await expect(page.locator('#dlg')).toContainText('1.0.0');
  await expect(page.locator('#dlg a', { hasText: 'MIT' })).toBeVisible();
  await expect(page.locator('#dlg a', { hasText: 'GitHub' })).toBeVisible();
});

test('help opens in a new tab with its pictures', async ({ page, context }) => {
  await page.goto('/');
  const opened = context.waitForEvent('page');
  await page.click('#b-help');
  const help = await opened;
  await expect(help.locator('h1')).toBeVisible();
  for (const img of await help.locator('img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  }
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#toast')).toContainText('offline', { timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#verdict .n').first()).toBeVisible();
  await page.click('#t-hand');
  await expect(page.locator('.katex').first()).toBeVisible();
  await page.click('#t-report');
  await expect(page.locator('#rp-p svg').first()).toBeVisible();
  await page.goto('/help/');
  await expect(page.locator('h1')).toBeVisible();
});
