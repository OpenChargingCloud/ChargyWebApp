// Since chargy-gui 0.2.0 opening an archived session first re-verifies the
// stored original asynchronously and only then renders it. Mark the session
// panels of the currently shown document as stale, click "open" and wait for a
// freshly rendered panel, so later checks cannot match the previous document.
export async function openArchive(page,card){
    await page.evaluate(()=>document.querySelectorAll('.sessionPOI').forEach(element=>element.dataset.stale=''));
    await card.locator('[data-action=open-archive]').click();
    await page.locator('.sessionPOI:not([data-stale])').first().waitFor({state:'attached'});
}
