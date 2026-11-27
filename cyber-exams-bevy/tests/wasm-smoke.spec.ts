import { expect, test } from '@playwright/test';

/**
 * Tier 4 WASM Smoke Tests for The Quadratic City (Bevy WASM build) across
 * Mobile, Tablet, and Web Desktop viewports.
 * Run against a local Trunk server (`trunk serve --port 8080`).
 */
const VIEWPORTS = [
  { name: 'Mobile Portrait (390x844)', width: 390, height: 844, hasTouch: true },
  { name: 'Tablet Portrait (768x1024)', width: 768, height: 1024, hasTouch: true },
  { name: 'Web Desktop (1280x800)', width: 1280, height: 800, hasTouch: false },
];

for (const vp of VIEWPORTS) {
  test(`Bevy WASM canvas boots cleanly on ${vp.name}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.hasTouch,
      isMobile: vp.width < 640,
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('http://127.0.0.1:8080/?autostart=1&untimed=1', {
      waitUntil: 'networkidle',
    });

    const canvas = page.locator('#cyber-exams-canvas');
    await expect(canvas).toBeVisible();

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(vp.width - 2);
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(vp.height - 2);

    const touchAction = await canvas.evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toBe('none');

    const panicErrors = consoleErrors.filter((e) => /panicked at|RuntimeError/i.test(e));
    expect(panicErrors).toEqual([]);

    await context.close();
  });
}
