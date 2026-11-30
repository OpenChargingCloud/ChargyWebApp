// Chromium may report the new innerWidth right after page.setViewportSize()
// while the document is still laid out for the previous viewport. Wait two
// animation frames for the reflow before checking for horizontal overflow, so
// the check measures the real mobile layout instead of the stale desktop one.
export async function fitsViewport(page){
    return page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>
        resolve(document.documentElement.scrollWidth<=innerWidth)))));
}
