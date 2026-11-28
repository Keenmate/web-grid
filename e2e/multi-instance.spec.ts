import { test, expect, gridLocator, cell, loadFixture } from './fixtures'

/**
 * Two grids on one page (test/multi-instance.html): selection borders, the cell-range border and the
 * drag / fill state are per grid — one grid's selection never removes or orphans the other's.
 */

const PAGE = 'multi-instance'

async function gotoPage(page: import('@playwright/test').Page) {
	await loadFixture(page, PAGE)
	await expect(cell(page, 'a', 0, 1)).toBeVisible()
	await expect(cell(page, 'b', 0, 1)).toBeVisible()
}

function rowNumber(page: import('@playwright/test').Page, gridId: string, rowIndex: number) {
	return gridLocator(page, gridId).locator(`tr[data-row-index="${rowIndex}"] .wg__row-number`)
}

test('a cell range in grid B keeps grid A\'s range border; clearing A leaves B\'s', async ({ page }) => {
	await gotoPage(page)

	await cell(page, 'a', 0, 1).click()
	await page.keyboard.press('Shift+ArrowDown')
	await expect(gridLocator(page, 'a').locator('.wg__cell-range-border')).toHaveCount(1)

	// Keyboard focus into B (a click outside A would clear A's range — by design)
	await cell(page, 'b', 1, 1).focus()
	await page.keyboard.press('Shift+ArrowDown')
	await expect(gridLocator(page, 'b').locator('.wg__cell-range-border')).toHaveCount(1)
	await expect(gridLocator(page, 'a').locator('.wg__cell-range-border')).toHaveCount(1)

	await page.evaluate(() => (document.getElementById('a') as any).clearCellSelection())
	await expect(gridLocator(page, 'a').locator('.wg__cell-range-border')).toHaveCount(0)
	await expect(gridLocator(page, 'b').locator('.wg__cell-range-border')).toHaveCount(1)
})

test('row selection borders are per grid', async ({ page }) => {
	await gotoPage(page)

	await rowNumber(page, 'a', 0).click()
	await expect(gridLocator(page, 'a').locator('.wg__row-selection-border')).toHaveCount(1)

	await rowNumber(page, 'b', 2).click()
	await expect(gridLocator(page, 'b').locator('.wg__row-selection-border')).toHaveCount(1)
	await expect(gridLocator(page, 'a').locator('.wg__row-selection-border')).toHaveCount(1)
})
