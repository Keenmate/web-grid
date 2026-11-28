import { test, expect, Page, Locator, gridLocator, cell, getRenderedColors, getContrastRatio, loadFixture, waitForAnimations } from './fixtures'

/**
 * E2E contrast suite for dark-mode rendering (test/dark-mode.html).
 *
 * Three grids stack on a dark page:
 *   #fullyThemed — full --base-* palette override
 *   #minimal     — overrides only --base-text-color-1 + --base-main-bg
 *   #zero        — no overrides; relies entirely on the light-dark() fallbacks
 *                  in variables.css resolving the dark branch off the page's
 *                  body { color-scheme: dark }.
 *
 * For each grid, we sample the rendered text color and the composited
 * background color of representative cells (default, hover, focus, selected,
 * editing) and assert that the WCAG contrast ratio is >= 3:1. The 3:1 threshold
 * is the WCAG AA bar for non-text UI elements; we use it here because grid
 * cells are dense UI rather than blocks of body copy, and we want a low rate of
 * false positives.
 */

const PAGE = 'dark-mode'
const GRID_IDS = ['fullyThemed', 'minimal', 'zero'] as const
type GridId = (typeof GRID_IDS)[number]

const MIN_CONTRAST = 3.0

/**
 * A cell's text against what is painted behind it — its own background and every ancestor's,
 * through the shadow root, over the canvas (devkit getRenderedColors).
 */
async function assertCellReadable(locator: Locator, label: string): Promise<void> {
	const { foreground, background } = await getRenderedColors(locator)
	const ratio = getContrastRatio(foreground, background)
	expect.soft(
		ratio,
		`${label}: text rgba(${foreground}) on bg rgba(${background}) — ratio ${ratio.toFixed(2)} below ${MIN_CONTRAST}`
	).toBeGreaterThanOrEqual(MIN_CONTRAST)
}

// =============================================================================
// Suite
// =============================================================================

test.beforeEach(async ({ page }) => {
	await loadFixture(page, PAGE)
	for (const id of GRID_IDS) {
		await expect(gridLocator(page, id).locator('tbody tr').first()).toBeVisible()
	}
})

for (const gridId of GRID_IDS) {
	test.describe(`#${gridId}`, () => {
		test('header text is readable against header background', async ({ page }) => {
			const header = gridLocator(page, gridId).locator('thead th').nth(1)
			await assertCellReadable(header, `${gridId} header[1]`)
		})

		test('body cell text is readable against cell/row background', async ({ page }) => {
			await assertCellReadable(cell(page, gridId, 0, 1), `${gridId} cell[0,1]`)
			await assertCellReadable(cell(page, gridId, 2, 2), `${gridId} cell[2,2]`)
			// Striped row (odd index) — verify the alt-row tint doesn't kill contrast.
			await assertCellReadable(cell(page, gridId, 1, 1), `${gridId} cell[1,1] striped`)
		})

		test('hover state stays readable', async ({ page }) => {
			const c = cell(page, gridId, 2, 1)
			// Dispatch real mouse events for hover. locator.hover() works on shadow DOM cells.
			await c.hover()
			// any hover transition in the grid has finished before the colours are read
			await waitForAnimations(gridLocator(page, gridId))
			await assertCellReadable(c, `${gridId} cell[2,1] hovered`)
		})

		test('focused cell stays readable', async ({ page }) => {
			const c = cell(page, gridId, 1, 2)
			await c.click()
			await expect(c).toHaveClass(/wg__cell--focused/)
			await assertCellReadable(c, `${gridId} cell[1,2] focused`)
		})

		test('selected row number stays readable', async ({ page }) => {
			// Click the row number cell to select the whole row.
			const rowNumber = gridLocator(page, gridId).locator('tbody tr').nth(3).locator('.wg__row-number')
			await rowNumber.click()
			// Row number when selected uses --wg-selection-row-number-bg / --wg-selection-row-number-color.
			await assertCellReadable(rowNumber, `${gridId} row[3] number selected`)
		})

		test('editing cell stays readable', async ({ page }) => {
			const c = cell(page, gridId, 0, 1)
			await c.dblclick()
			const editor = c.locator('input, textarea').first()
			await expect(editor).toBeVisible()
			// The editor's own text on its own background (or what shows through it).
			await assertCellReadable(editor, `${gridId} editor[0,1]`)
		})
	})
}
