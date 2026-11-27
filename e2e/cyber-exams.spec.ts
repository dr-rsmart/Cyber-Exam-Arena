import { expect, test } from '@playwright/test';

test.describe('Cyber-Exam Arena Full-Stack E2E & Mobile Regression', () => {
  test('API contract, PII defense, CSRF guard, and Prometheus metrics are healthy', async ({
    request,
  }) => {
    const ready = await request.get('/api/v1/ready');
    expect(ready.status()).toBe(200);
    const readyJson = await ready.json();
    expect(readyJson.ready).toBe(true);

    const spec = await request.get('/api/v1/openapi.json');
    expect(spec.status()).toBe(200);
    const specJson = await spec.json();
    expect(specJson.openapi).toBe('3.1.0');
    expect(specJson.paths['/runs']).toBeDefined();

    const profiles = await request.get('/api/v1/profiles');
    expect(profiles.status()).toBe(200);
    const profilesJson = await profiles.json();
    for (const p of profilesJson.profiles) {
      expect(p.email).toBeUndefined();
    }

    const unauthRun = await request.post('/api/v1/runs', { data: {} });
    expect(unauthRun.status()).toBe(401);

    const csrf = await request.post('/api/v1/auth/logout', {
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(csrf.status()).toBe(403);

    const metrics = await request.get('/api/v1/metrics');
    expect(metrics.status()).toBe(200);
    expect(await metrics.text()).toContain('cyber_pg_pool_connections');
  });

  test('Sign Up, reload persistence, Classic Test Run, NSC P2 Geometry & 0px mobile overflow', async ({
    page,
    request,
  }) => {
    // Pre-React HTML serves the game icon loading splash immediately on initial response
    const htmlRes = await request.get('/');
    expect(htmlRes.status()).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('id="boot-splash"');
    expect(html).toContain('Cyber-Exam Arena emblem');

    const uniqueEmail = `e2e-${Date.now()}@academy.test`;

    await page.goto('/');
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    await expect(page.getByTestId('arena-canvas')).toBeVisible();
    await expect(page.getByTestId('arena-loading-screen')).toHaveCount(0);
    await page.locator('[data-welcome-start="true"]').click();

    await page.getByPlaceholder(/full name|display name/i).fill('E2E Scholar');
    await page.getByPlaceholder(/email/i).fill(uniqueEmail);
    await page.getByPlaceholder(/create a password/i).fill('E2eSecret2026');
    await page.getByRole('button', { name: /create account/i }).click();

    // Lands on Main Menu with Classic Arena framed as Test Run
    await expect(page.getByRole('button', { name: /Start Test Run/i })).toBeVisible();

    // Reload preserves persistent login session
    await page.reload();
    await expect(page.getByRole('button', { name: /Start Test Run/i })).toBeVisible();

    // Launch Classic Test Run and assert zero horizontal overflow
    await page.getByRole('button', { name: /Start Test Run/i }).click();
    await expect(page.getByTestId('active-equation')).toBeVisible();
    const classicOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(classicOverflow).toBe(true);

    // Pause -> Title -> Launch NSC 2025 P2 Sector 4 (Euclidean Geometry)
    await page.locator('button[aria-label="Pause Game (P)"]:visible').first().click();
    await page.getByRole('button', { name: /Title Screen/i }).click();
    await page.locator('[data-campaign-tab="nsc-2025-p2"]').click();
    await page.locator('[data-sector-card="4"]').click();
    await page.locator('[data-start="true"]').click();

    await expect(page.getByTestId('active-equation')).toBeVisible();
    const p2Overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(p2Overflow).toBe(true);

    // Open Help protocol and verify hint panel renders cleanly
    await page.locator('button[aria-label*="Toggle Help Protocol"]:visible').first().click();
    await expect(page.getByTestId('hint-panel')).toBeVisible();
  });
});
