import { test, expect, type Page } from '@playwright/test';

const MOCK_RATES = {
  date: '2026-12-25',
  eur: {
    eur: 1,
    usd: 1.1,
    gbp: 0.85,
    jpy: 165.5,
    mad: 10.8,
  },
};

const MOCK_NAMES = {
  eur: 'Euro',
  usd: 'US Dollar',
  gbp: 'British Pound',
  jpy: 'Japanese Yen',
  mad: 'Moroccan Dirham',
};

const MOCK_HISTORY = {
  amount: 1,
  base: 'EUR',
  start_date: '2026-11-25',
  end_date: '2026-12-25',
  rates: {
    '2026-11-25': { USD: 1.0 },
    '2026-12-10': { USD: 1.05 },
    '2026-12-25': { USD: 1.1 },
  },
};

async function mockCurrencyApi(page: Page) {
  await page.route('https://cdn.jsdelivr.net/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/currencies/eur.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_RATES),
      });
      return;
    }
    if (url.endsWith('/currencies.json')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_NAMES),
      });
      return;
    }
    await route.abort();
  });

  await page.route('https://api.frankfurter.dev/**', async (route) => {
    const url = new URL(route.request().url());
    const to = (url.searchParams.get('to') || '').split(',').filter(Boolean);
    const hasUsd = to.includes('USD');
    if (!hasUsd) {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_HISTORY),
    });
  });
}

test.describe('Currency Converter', () => {
  test.beforeEach(async ({ page }) => {
    await mockCurrencyApi(page);
  });

  test('renders base EUR line, converts values bidirectionally, and persists lines', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Currency Converter' })).toBeVisible();
    const eurInput = page.getByLabel('Value for EUR');
    await expect(eurInput).toHaveValue('1');

    // Open currency adder and add USD
    await page.getByRole('button', { name: 'Add Currency' }).click();
    const searchInput = page.getByPlaceholder('Search currency (USD, Euro, Yen...)');
    await searchInput.fill('USD');
    await page.getByRole('button', { name: /USD.*US Dollar/i }).click();

    const usdInput = page.getByLabel('Value for USD');
    await expect(usdInput).toHaveValue('1.1');
    await expect(page.getByText('1€ = 1.1000 USD')).toBeVisible();

    // Update EUR -> recalculates USD
    await eurInput.fill('10');
    await expect(usdInput).toHaveValue('11');

    // Update USD -> recalculates EUR
    await usdInput.fill('22');
    await expect(eurInput).toHaveValue('20');

    // Reload and verify IndexedDB persistence
    await page.reload();
    await expect(page.getByLabel('Value for EUR')).toHaveValue('20');
    await expect(page.getByLabel('Value for USD')).toHaveValue('22');

    // Remove USD line via its trash button
    const usdRow = page.locator('div.rounded-xl', { hasText: '1€ = 1.1000 USD' });
    await usdRow.locator('button').last().click();
    await expect(page.getByLabel('Value for USD')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('renders 30-day Frankfurter sparkline and omits it for unsupported currencies', async ({ page }) => {
    await page.goto('/');

    // Add USD (covered by Frankfurter mock)
    await page.getByRole('button', { name: 'Add Currency' }).click();
    await page.getByPlaceholder('Search currency (USD, Euro, Yen...)').fill('USD');
    await page.getByRole('button', { name: /USD.*US Dollar/i }).click();

    const usdSparkline = page.getByTestId('sparkline-USD');
    await expect(usdSparkline).toBeVisible();
    await expect(usdSparkline).toContainText('+10.00%');
    await expect(usdSparkline.locator('svg polyline')).toBeVisible();

    // Add MAD (not covered by Frankfurter mock) — falls back gracefully without a chart
    await page.getByRole('button', { name: 'Add Currency' }).click();
    await page.getByPlaceholder('Search currency (USD, Euro, Yen...)').fill('MAD');
    await page.getByRole('button', { name: /MAD.*Moroccan Dirham/i }).click();

    await expect(page.getByText('1€ = 10.8000 MAD')).toBeVisible();
    await expect(page.getByTestId('sparkline-MAD')).toHaveCount(0);
  });

  test('displays cache age and allows forcing a rates refresh', async ({ page }) => {
    let usdRate = 1.1;
    let shouldFail = false;

    await page.route('https://cdn.jsdelivr.net/**', async (route) => {
      if (shouldFail) {
        await route.abort('failed');
        return;
      }
      const url = route.request().url();
      if (url.endsWith('/currencies/eur.json')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            date: '2026-12-25',
            eur: { ...MOCK_RATES.eur, usd: usdRate },
          }),
        });
        return;
      }
      if (url.endsWith('/currencies.json')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(MOCK_NAMES),
        });
        return;
      }
      await route.abort();
    });

    await page.goto('/');
    await expect(page.getByTestId('rates-cache-age')).toHaveText(/Updated just now/);

    // Add USD at initial rate 1.1
    await page.getByRole('button', { name: 'Add Currency' }).click();
    await page.getByPlaceholder('Search currency (USD, Euro, Yen...)').fill('USD');
    await page.getByRole('button', { name: /USD.*US Dollar/i }).click();
    await expect(page.getByLabel('Value for USD')).toHaveValue('1.1');

    // Force refresh with a new rate 1.25
    usdRate = 1.25;
    await page.getByRole('button', { name: 'Refresh exchange rates' }).click();
    await expect(page.getByLabel('Value for USD')).toHaveValue('1.25');
    await expect(page.getByText('1€ = 1.2500 USD')).toBeVisible();

    // Failing refresh keeps cached data and shows inline warning
    shouldFail = true;
    await page.getByRole('button', { name: 'Refresh exchange rates' }).click();
    await expect(page.getByRole('alert')).toContainText('Unable to refresh rates');
    await expect(page.getByLabel('Value for USD')).toHaveValue('1.25');
  });

  test('toggles dark mode and exposes personal footer links', async ({ page }) => {
    await page.goto('/');

    const html = page.locator('html');
    const initialDark = await html.evaluate((el) => el.classList.contains('dark'));

    const themeButton = page.getByRole('button', { name: /Mode$/i });
    await themeButton.click();

    const afterToggleDark = await html.evaluate((el) => el.classList.contains('dark'));
    expect(afterToggleDark).toBe(!initialDark);

    const personalNav = page.getByRole('navigation', { name: 'Personal' });
    await expect(personalNav).toBeVisible();

    const personalLink = personalNav.getByRole('link', { name: 'Personal Page' });
    await expect(personalLink).toHaveAttribute('href', 'https://www.louisvolant.com');
    await expect(personalLink).toHaveAttribute('target', '_blank');
    await expect(personalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const portfolioLink = personalNav.getByRole('link', { name: 'Portfolio' });
    await expect(portfolioLink).toHaveAttribute('href', 'https://www.louisvolant.com/portfolio');
    await expect(portfolioLink).toHaveAttribute('target', '_blank');
    await expect(portfolioLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('keeps page pinch-zoom accessible while preventing auto-zoom on numeric inputs', async ({ page }) => {
    await page.goto('/');

    const viewportContent = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewportContent).toBeTruthy();
    expect(viewportContent).not.toContain('user-scalable=no');
    expect(viewportContent).not.toContain('maximum-scale=1');

    const eurInput = page.getByLabel('Value for EUR');
    const styles = await eurInput.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        fontSize: parseFloat(computed.fontSize),
        touchAction: computed.touchAction,
      };
    });
    expect(styles.fontSize).toBeGreaterThanOrEqual(16);
    expect(styles.touchAction).toBe('manipulation');
  });

  test('serves valid PWA manifest and registers active service worker', async ({ page, request }) => {
    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe('Currency Converter');

    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBeTruthy();

    await page.goto('/');
    const swRegistered = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration && registration.active && registration.active.scriptURL.endsWith('/sw.js'));
    });
    expect(swRegistered).toBeTruthy();
  });
});
