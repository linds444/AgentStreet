import { expect, test } from '@playwright/test';

test('overview shows unavailable metrics and links to the explorer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Intelligence for the agent economy.');
  await expect(page.getByText('No payment feed connected')).toBeVisible();
  await expect(page.getByLabel('Unavailable')).toHaveCount(4);
  await page.getByRole('link', { name: 'Explore the economy' }).click();
  await expect(page).toHaveURL('/explorer');
  await expect(page.getByRole('heading', { name: 'Economy Explorer', level: 1 })).toBeVisible();
});

test('global search opens by keyboard, filters, and navigates', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Search pages' });
  await expect(search).toBeFocused();
  await search.fill('foobar');
  await expect(page.getByText('No matching pages.')).toBeVisible();
  await search.fill('opportunity');
  await page.getByRole('dialog').getByRole('link', { name: 'Opportunity Scanner' }).click();
  await expect(page).toHaveURL('/opportunities');
  await expect(page.getByText('Planned integration')).toBeVisible();
});

test('the public foundation is reachable and protected routes fail closed without auth config', async ({ page, request }) => {
  for (const route of ['/marketplace', '/agents', '/jobs', '/developers', '/docs', '/pricing', '/status']) {
    expect((await request.get(route)).status()).toBe(200);
  }
  expect((await request.get('/nonexistent')).status()).toBe(404);
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ website: 'responding', auth: 'unconfigured' });
  expect(health.headers()['cache-control']).toBe('no-store');
  for (const route of ['/dashboard', '/admin']) {
    await page.goto(route);
    await expect(page).toHaveURL('/auth?notice=unavailable');
    await expect(page.getByText('Account access is unavailable in this environment.')).toBeVisible();
  }
});

test('phone layout has no horizontal overflow and mobile navigation works', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Agent Jobs' }).click();
  await expect(page).toHaveURL('/jobs');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('explorer exposes coverage, time filters, network search, and API validation', async ({ page, request }) => {
  await page.goto('/explorer');
  await expect(page.getByText('Coverage unavailable', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '7 days' }).click();
  await expect(page).toHaveURL(/period=7d/);
  await expect(page.getByRole('link', { name: '7 days' })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('combobox', { name: 'Network' }).selectOption('solana');
  await page.getByRole('textbox', { name: 'Transaction or wallet' }).fill('invalid');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Use a full' })).toBeVisible();
  await page.getByRole('link', { name: 'Ingestion health' }).click();
  await expect(page.getByRole('heading', { name: 'Ingestion health' })).toBeVisible();
  expect((await request.get('/api/v1/x402/transactions?limit=100')).status()).toBe(400);
  expect((await request.get('/api/v1/x402/stats')).status()).toBe(503);
  expect((await request.get('/openapi-x402.json')).status()).toBe(200);
});

test('marketplace search and protected marketplace actions handle an unconfigured environment', async ({page,request}) => {
  await page.goto('/marketplace');
  await expect(page.getByRole('heading',{name:'API Marketplace',level:1})).toBeVisible();
  await expect(page.getByText('Discovery data unavailable')).toBeVisible();
  await page.getByLabel('Search services').fill('research');
  await page.getByLabel('Protocol').selectOption('x402');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page).toHaveURL(/q=research/);
  await expect(page).toHaveURL(/protocol=x402/);
  await page.getByRole('link',{name:'Bookmarks',exact:true}).click();
  await expect(page).toHaveURL('/auth?notice=unavailable');
  expect((await request.get('/api/v1/discovery?limit=100')).status()).toBe(400);
  expect((await request.get('/api/v1/discovery')).status()).toBe(503);
  expect((await request.get('/api/v1/discovery/invalid')).status()).toBe(404);
  expect((await request.get('/.well-known/agentstreet-discovery.json')).status()).toBe(200);
});
