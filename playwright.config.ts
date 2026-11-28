import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright'

/**
 * Playwright config for end-to-end tests.
 *
 * Specs live in e2e/ and target dedicated fixture pages under test/*.html (never the
 * example pages). baseURL, the `npm run dev` web server and the projects (chromium,
 * firefox ≤ 2 workers, webkit — all at 1440×1024, so context menus near the bottom of a
 * grid fit without flipping) come from the devkit preset and package.json#kmwc.ports.dev.
 *
 * Platform limits are skipped per spec with the reason (clipboard-read only in Chromium,
 * no isMobile in Firefox). WebKit on Windows can hang a combined run at teardown — run it
 * on its own (`--project=webkit`).
 *
 *   npm run test:e2e:install   # one-time: download chromium, firefox and webkit
 *   npm run test:e2e           # headless run (chromium)
 *   npm run test:e2e:all       # chromium + firefox + webkit
 *   npm run test:e2e:ui        # Playwright Test UI (debugging)
 *   npm run test:e2e:headed    # watch the browser do its thing
 */
export default definePlaywrightConfig()
