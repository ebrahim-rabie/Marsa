import { expect, test } from '@playwright/test';

test.describe('Marsa Public Flows, RTL/LTR & RBAC Smoke Suite', () => {
  test('renders Arabic landing page in RTL and English landing page in LTR', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('computes Egypt import landed cost live on /ar/calculator', async ({ page }) => {
    await page.goto('/ar/calculator');
    const totalEl = page.getByTestId('landed-total-egp');
    const unitEl = page.getByTestId('landed-unit-egp');

    await expect(totalEl).toBeVisible();
    await expect(totalEl).toContainText('EGP');
    await expect(unitEl).toContainText('EGP');

    // Switch category preset and verify calculation remains rendered and valid
    const categorySelect = page.locator('select').first();
    await categorySelect.selectOption('raw_materials');
    await expect(totalEl).toContainText('EGP');
  });

  test('updates URL query params cleanly on /en/suppliers filter bar', async ({ page }) => {
    await page.goto('/en/suppliers', { waitUntil: 'networkidle' });
    await page.getByLabel('Country').selectOption('EG');
    await expect(page).toHaveURL(/country=EG/, { timeout: 15_000 });

    await page.getByRole('checkbox').check();
    await expect(page).toHaveURL(/factoriesOnly=1/, { timeout: 15_000 });
  });

  test('validates required inputs on /en/request/new wizard before advancing', async ({ page }) => {
    await page.goto('/en/request/new', { waitUntil: 'networkidle' });
    const continueBtn = page.getByRole('button', { name: /Continue/i });
    await expect(continueBtn).toBeVisible();
    await expect(continueBtn).toBeDisabled();

    await page.getByLabel(/Product name/i).fill('Industrial LED Floodlights 200W');
    await page.getByLabel(/Technical specifications/i).fill('IP66 aluminum housing, 220V, 6500K');
    await expect(continueBtn).toBeEnabled();
    await continueBtn.click();
    await expect(page.getByRole('heading', { name: /Step 2/i })).toBeVisible();
  });

  test('exposes OpenAPI 3.1 spec with Phase 3 routes and live /api/fx', async ({ request }) => {
    const openApiRes = await request.get('/api/openapi.json');
    expect(openApiRes.ok()).toBe(true);
    const spec = (await openApiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/fx']).toBeDefined();
    expect(spec.paths['/api/admin/export']).toBeDefined();
    expect(spec.paths['/api/cron/expire-stale']).toBeDefined();

    const fxRes = await request.get('/api/fx');
    expect(fxRes.ok()).toBe(true);
    const fx = (await fxRes.json()) as { rates: { USD: number; EGP: number; CNY: number } };
    expect(fx.rates.USD).toBe(1);
    expect(fx.rates.EGP).toBeGreaterThan(10);
    expect(fx.rates.CNY).toBeGreaterThan(1);
  });

  test('redirects unauthenticated requests from /ar/admin to /ar/auth/login', async ({ page }) => {
    await page.goto('/ar/admin');
    await expect(page).toHaveURL(/\/ar\/auth\/login/);
  });

  test('renders bilingual offline fallback page cleanly', async ({ page }) => {
    await page.goto('/ar/offline');
    await expect(page.locator('h1')).toContainText('لا يوجد اتصال بالإنترنت');
    await page.goto('/en/offline');
    await expect(page.locator('h1')).toContainText('Currently Offline');
  });
});
