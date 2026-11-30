import { expect, test } from "@playwright/test";

test("landing and pricing are usable on a phone without horizontal scrolling", async ({ page }) => {
  for (const path of ["/", "/pricing", "/learn"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
  }
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Start practising free/ })).toBeVisible();
});
