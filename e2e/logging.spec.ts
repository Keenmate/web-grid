import { test, expect, type Page, cell, header, onGrid, waitForRows, loadFixture, expectUnchanged } from './fixtures'

/**
 * Logging — core `/logging` bundle, default level `warn` (quiet while nothing is wrong); `window.components['web-grid'].logging`
 * (enableLogging / disableLogging / setLogLevel / setCategoryLevel /
 * getCategories) switches it at runtime.
 *
 * Fixture: test/logging.html — sortable, editable 2-row grid.
 */

const PAGE = 'logging'

/** Console lines carrying a GRID:* category prefix. */
function gridLogs(page: Page): string[] {
	const lines: string[] = []
	page.on('console', m => { if (/\[GRID:[A-Z]+\]/.test(m.text())) lines.push(m.text()) })
	return lines
}

const logging = (page: Page, fn: string, ...args: string[]) =>
	page.evaluate(({ fn, args }) => (window as any).components['web-grid'].logging[fn](...args), { fn, args })

/** Interactions that hit several categories: data (sort), interaction (focus / edit). */
async function interact(page: Page) {
	await header(page, 'name').locator('.wg__sort-indicator').click()
	await cell(page, 0, 1).click()
	await page.keyboard.press('ArrowDown')
	await onGrid(page, el => { el.items = [...el.items, { id: 3, name: 'Gamma' }] })
}

/** Wait until the console has gone quiet: `lines` stops growing. */
const settledLines = async (lines: string[]) => { await expectUnchanged(() => lines.length); return lines }

test.beforeEach(async ({ page }) => {
	await loadFixture(page, PAGE)
	await page.evaluate(() => localStorage.clear())  // core logging persists levels in localStorage (km-log:*)
	await page.reload()
	await waitForRows(page)
})

test('quiet by default (warn) — no GRID:* console output while interacting', async ({ page }) => {
	const lines = gridLogs(page)
	await interact(page)
	expect(await settledLines(lines)).toEqual([])
})

test('the registry exposes the logging API and its categories', async ({ page }) => {
	expect(await logging(page, 'getCategories')).toEqual(['INIT', 'DATA', 'UI', 'INTERACTION', 'PERF'])
})

test('enableLogging turns output on at runtime; disableLogging silences it again', async ({ page }) => {
	const lines = gridLogs(page)
	await logging(page, 'enableLogging')
	await interact(page)
	await expect.poll(() => lines.some(l => l.includes('[GRID:DATA]'))).toBe(true)
	await settledLines(lines)

	lines.length = 0
	await logging(page, 'disableLogging')
	await interact(page)
	expect(await settledLines(lines)).toEqual([])
})

test('setLogLevel("debug") turns every category on at runtime', async ({ page }) => {
	const lines = gridLogs(page)
	await logging(page, 'setLogLevel', 'debug')
	await interact(page)
	await expect.poll(() => lines.length).toBeGreaterThan(0)
})

test('setCategoryLevel enables a single category', async ({ page }) => {
	const lines = gridLogs(page)
	await logging(page, 'setCategoryLevel', 'DATA', 'debug')
	await interact(page)
	await expect.poll(() => lines.length).toBeGreaterThan(0)
	expect((await settledLines(lines)).every(l => l.includes('[GRID:DATA]'))).toBe(true)
})
