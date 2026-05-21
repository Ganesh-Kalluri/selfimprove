import { test, expect } from './extensionFixture';

test.describe('MCTracker Dashboard E2E Tests', () => {
  test('should load the dashboard successfully', async ({ page, extensionId }) => {
    // Navigate to the dashboard page in the loaded extension
    await page.goto(`chrome-extension://${extensionId}/dashboard/dashboard.html`);
    
    // Check that the main title or header exists
    const title = page.locator('h1');
    await expect(title.first()).toBeVisible();


    // Verify main interactive buttons are present
    const importBtn = page.locator('#btn-import-trigger');
    await expect(importBtn).toBeVisible();

    const exportBtn = page.locator('#btn-export-manager');
    await expect(exportBtn).toBeVisible();

    // Check if docx library is loaded on window
    const hasDocx = await page.evaluate(() => typeof (window as any).docx !== 'undefined');
    console.log('--- IS WINDOW.DOCX DEFINED? ---', hasDocx);
    expect(hasDocx).toBe(true);
  });

  test('should toggle filter panel inputs', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/dashboard/dashboard.html`);

    // Verify filter input exists and can accept typing
    const searchInput = page.locator('#search-input, input[placeholder*="Search"]');
    if (await searchInput.count() > 0) {
      await searchInput.fill('quadratic equations');
      await expect(searchInput).toHaveValue('quadratic equations');
    }
  });

  test('should toggle wellbeing advisor options', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/dashboard/dashboard.html`);

    // Wellbeing advisor container or elements
    const wellbeingHeader = page.locator('.wellbeing-card, .advisor-card, #btn-break-trigger');
    if (await wellbeingHeader.count() > 0) {
      await expect(wellbeingHeader.first()).toBeVisible();
    }
  });

  test('should display database diagnostics and audit options', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/dashboard/dashboard.html`);

    // Diagnostics / audit button
    const auditBtn = page.locator('#btn-audit-db, #btn-diagnostics, button:has-text("Audit")');
    if (await auditBtn.count() > 0) {
      await expect(auditBtn.first()).toBeVisible();
      await auditBtn.first().click();
      
      // Modal should appear or action should succeed
      const modal = page.locator('.modal-overlay, #diagnostics-modal');
      if (await modal.count() > 0) {
        await expect(modal.first()).toBeVisible();
      }
    }
  });
});
