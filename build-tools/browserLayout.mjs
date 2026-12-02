// Chromium may report the new innerWidth right after page.setViewportSize()
// while the document is still laid out for the previous viewport. Wait for
// the reflow (up to 2s) before reporting horizontal overflow, so the check
// measures the real mobile layout instead of a stale desktop frame on CI.
export async function fitsViewport(page, timeout = 2000){
    try {
        await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, { timeout });
        return true;
    } catch {
        return false;
    }
}
