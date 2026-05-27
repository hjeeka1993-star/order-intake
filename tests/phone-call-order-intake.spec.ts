import { test, expect } from '@playwright/test';

test('mock Phone Call / Order intake buttons work', async ({ page }) => {
  await page.goto('/');

  const nextBtn = page.getByRole('button', { name: 'Next >>' });
  const cancelBtn = page.getByRole('button', { name: 'Cancel' });

  // Step 0: Check Serviceability
  await expect(nextBtn).toBeDisabled();

  const addressInput = page.getByLabel('Address');
  await addressInput.fill('12 London Road');

  const checkBtn = page.getByRole('button', { name: 'Check serviceability' });
  await checkBtn.click();

  await expect(nextBtn).toBeEnabled();
  await page.getByRole('button', { name: 'Next >>' }).click();

  // Step 1: Contact options
  await expect(nextBtn).toBeDisabled();
  const phoneInput = page.getByLabel('Phone');
  await phoneInput.fill('987654321');

  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();

  // Step 2: Plan & Order
  await expect(nextBtn).toBeDisabled();
  await page.getByRole('button', { name: '500 Mbps Internet' }).click();
  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();

  // Step 3: Fulfillment details
  const dateInput = page.getByLabel('Preferred install date');
  await dateInput.fill('2026-05-30');

  const searchBtn = page.getByRole('button', { name: 'Search slots' });
  await expect(searchBtn).toBeEnabled();
  await searchBtn.click();

  const slotBtns = page.locator('.oc-slotGrid .oc-slotBtn');
  await expect(slotBtns.first()).toBeVisible();
  await slotBtns.first().click();

  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();

  // Step 4: Payment (coming soon stub)
  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();

  // Step 5: Wrap up (last step)
  await expect(nextBtn).toBeDisabled();

  // Tabs should be interactive and show data after fulfillment
  // (At this point, we should already have generated mock orders.)
  const productTab = page.getByRole('button', { name: /Product Orders/ });
  const workTab = page.getByRole('button', { name: /Work Orders/ });
  await productTab.click();
  const firstProductOrder = page.locator('td').filter({ hasText: /S-\d+/ }).first();
  await expect(firstProductOrder).toBeVisible();

  await workTab.click();
  const firstWorkOrder = page.locator('td').filter({ hasText: /WO-\d+/ }).first();
  await expect(firstWorkOrder).toBeVisible();

  // Cancel should reset back to Step 0
  await cancelBtn.click();
  await expect(nextBtn).toBeDisabled();
  await expect(page.locator('.oc-stepPanelTitle').first()).toHaveText(/Check Serviceability/i);
});

