import { test, expect, devices, Page, Locator, gridLocator, cell, header, clickMenuItem, dispatchContextMenu as dispatchContextMenuAt, loadFixture } from './fixtures'

/**
 * E2E coverage for the context menu module (test/contextmenu.html).
 *
 * Three grids:
 *   #grid        — cell context menu with dynamic labels, conditional
 *                  getIsVisibleCallback / getIsDisabledCallback / isDanger, a divider entry, shortcut keys,
 *                  beforeContextMenuOpenCallback callback.
 *   #gridOffset  — contextMenuXOffset / contextMenuYOffset configuration.
 *   #gridHeader  — header context menu with predefined items
 *                  (sort-asc / sort-desc / clear-sort), custom item with dynamic
 *                  text, beforeHeaderMenuOpenCallback callback.
 *
 * Both menus are core `openMenu()` (web-components-core `/menu`), rendered in
 * the grid's shadow root; page-level `.km-menu` locators pierce it.
 *
 * Seed (#grid) — see fixture for row→stock/active mapping. Key cases the spec
 * relies on:
 *   row 0 (Laptop, stock=15, active=true)  → Restock visible, Delete disabled
 *   row 1 (Mouse,  stock=120, active=true) → Restock HIDDEN,  Delete disabled
 *   row 3 (Desk,   stock=3,   active=false) → Restock visible, Delete ENABLED
 */

const PAGE = 'contextmenu'

const COL = { id: 0, name: 1, category: 2, price: 3, stock: 4, active: 5 } as const

/** Top-level menu only — `.km-menu` also matches the submenu element. */
function menuRoot(page: Page) {
	return page.locator('.km-menu:not(.km-menu--submenu)')
}

async function dispatchContextMenu(page: Page, locator: Locator) {
	await locator.scrollIntoViewIfNeeded()
	const box = await locator.boundingBox()
	if (!box) throw new Error('No bounding box for contextmenu target')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	await dispatchContextMenuAt(locator, x, y)
	return { x, y }
}

test.beforeEach(async ({ page }) => {
	await loadFixture(page, PAGE)
	await expect(gridLocator(page, 'grid').locator('tbody tr').first()).toBeVisible()
})

// =============================================================================
// Cell context menu — #grid
// =============================================================================

test.describe('cell context menu — #grid', () => {
	test('right-click opens the menu and beforeContextMenuOpenCallback logs the click target', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))

		await expect(menuRoot(page)).toBeVisible()
		await expect(page.locator('[data-testid="cell-menu-open-log"]'))
			.toContainText('open: name row=0 value=Laptop Pro')
	})

	test('dynamic label uses the right-clicked column title — "Copy \\"Product Name\\""', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toContainText('Copy "Product Name"')
	})

	test('dynamic label updates when right-clicking a different column — "Copy \\"Price\\""', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.price))
		await expect(menuRoot(page)).toContainText('Copy "Price"')
		// Sanity: NOT the Name column label.
		await expect(menuRoot(page)).not.toContainText('Copy "Product Name"')
	})

	test('"Convert to EUR" is visible only on the Price column', async ({ page }) => {
		// Name column (row 0) — hidden.
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).not.toContainText('Convert to EUR')

		// Close, then open on the Price column — visible.
		await page.keyboard.press('Escape')
		await expect(menuRoot(page)).toHaveCount(0)

		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.price))
		await expect(menuRoot(page)).toContainText('Convert to EUR')
	})

	test('"Restock" is visible only when row.stock < 20', async ({ page }) => {
		// Row 0 stock=15 → visible.
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toContainText('Restock (+10)')

		await page.keyboard.press('Escape')
		await expect(menuRoot(page)).toHaveCount(0)

		// Row 1 stock=120 → hidden.
		await dispatchContextMenu(page, cell(page, 'grid', 1, COL.name))
		await expect(menuRoot(page)).toBeVisible()
		await expect(menuRoot(page)).not.toContainText('Restock (+10)')
	})

	test('"Delete" carries the --danger class', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 3, COL.name))
		const del = menuRoot(page).locator('.km-menu__item', { hasText: 'Delete' })
		await expect(del).toHaveClass(/km-menu__item--danger/)
	})

	test('"Delete" is disabled for active rows and enabled for inactive ones', async ({ page }) => {
		// Row 0 active=true → disabled.
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page).locator('.km-menu__item', { hasText: 'Delete' }))
			.toHaveClass(/km-menu__item--disabled/)

		await page.keyboard.press('Escape')
		await expect(menuRoot(page)).toHaveCount(0)

		// Row 3 active=false → enabled (no --disabled modifier).
		await dispatchContextMenu(page, cell(page, 'grid', 3, COL.name))
		await expect(menuRoot(page).locator('.km-menu__item', { hasText: 'Delete' }))
			.not.toHaveClass(/km-menu__item--disabled/)
	})

	test('a divider entry before "Delete" renders a divider element above it', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		// The cell menu uses one divider — before the Delete item.
		await expect(menuRoot(page).locator('.km-menu__divider')).toHaveCount(1)
	})

	test('clicking an enabled item invokes its onClick handler', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await clickMenuItem(page, 'View Details')

		await expect(page.locator('[data-testid="cell-menu-log"]'))
			.toContainText('View: Laptop Pro')
	})

	test('clicking the dynamic "Copy" item logs the column value', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 2, COL.category))
		await clickMenuItem(page, 'Copy "Category"')

		await expect(page.locator('[data-testid="cell-menu-log"]'))
			.toContainText('Copied category=Furniture')
	})

	test('clicking a disabled item does NOT invoke its handler', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		// Row 0 is active → Delete is disabled. The click handler in the module
		// checks data-disabled and bails, so cell-menu-log should not change.
		await clickMenuItem(page, 'Delete')
		// Tiny wait to make sure any handler would have had a chance to run.
		await page.waitForTimeout(50)

		await expect(page.locator('[data-testid="cell-menu-log"]')).toHaveText('none')
	})

	test('"Restock" mutates the row data and the items update', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await clickMenuItem(page, 'Restock (+10)')

		await expect(page.locator('[data-testid="stock-1"]')).toHaveText('25')
		await expect(page.locator('[data-testid="cell-menu-log"]'))
			.toContainText('Restocked Laptop Pro → 25')
	})

	test('shortcut key (Y) on the Price column triggers "Convert to EUR"', async ({ page }) => {
		// "Convert to EUR" has shortcut: 'Y'. Open the menu on the Price cell
		// to populate context, then press Y — the document keydown handler in
		// the menu module matches the shortcut and fires the onClick.
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.price))
		await expect(menuRoot(page)).toBeVisible()

		await page.keyboard.press('y')

		await expect(page.locator('[data-testid="cell-menu-log"]'))
			.toContainText('EUR(Laptop Pro): 1195.08')
		// Menu closed by the shortcut handler.
		await expect(menuRoot(page)).toHaveCount(0)
	})

	test('Escape closes the menu without firing any item', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toBeVisible()

		await page.keyboard.press('Escape')
		await expect(menuRoot(page)).toHaveCount(0)
		await expect(page.locator('[data-testid="cell-menu-log"]')).toHaveText('none')
	})

	test('clicking outside the menu closes it', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toBeVisible()

		// Click on the page heading (well outside any grid).
		await page.locator('h1').click()

		await expect(menuRoot(page)).toHaveCount(0)
	})
})

// =============================================================================
// Context menu offsets — #gridOffset
// =============================================================================

test.describe('context menu offsets — #gridOffset', () => {
	test('contextMenuXOffset / YOffset are reflected on the grid properties', async ({ page }) => {
		// The fixture sets contextMenuXOffset=40, contextMenuYOffset=24. Read
		// them back from the custom element — this verifies the setters land
		// without depending on Floating UI's final placement (which can flip
		// near the viewport edge and invalidate pixel-level checks).
		const values = await gridLocator(page, 'gridOffset').evaluate((el: any) => ({
			x: el.contextMenuXOffset,
			y: el.contextMenuYOffset
		}))
		expect(values).toEqual({ x: 40, y: 24 })
	})

	test('the offset grid still opens a context menu on right-click', async ({ page }) => {
		// Smoke-test that the offset wiring doesn't break menu rendering.
		// We don't assert pixel positions because Floating UI's shift() can
		// push the menu back toward the viewport edge, defeating any literal
		// "menu.x === click.x + offsetX" check across CI viewport sizes.
		await dispatchContextMenu(page, cell(page, 'gridOffset', 0, COL.name))
		await expect(menuRoot(page)).toBeVisible()
		await expect(menuRoot(page)).toContainText('Action A')
		await expect(menuRoot(page)).toContainText('Action B')
	})
})

// =============================================================================
// Header context menu — #gridHeader
// =============================================================================

test.describe('header context menu — #gridHeader', () => {
	test('right-clicking a header opens the menu with predefined sort items', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'name'))

		await expect(menuRoot(page)).toBeVisible()
		await expect(menuRoot(page)).toContainText('Sort Ascending')
		await expect(menuRoot(page)).toContainText('Sort Descending')
	})

	test('"Clear Sort" is hidden when the column is not sorted', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'name'))
		await expect(menuRoot(page)).not.toContainText('Clear Sort')
	})

	test('"Sort Ascending" sorts the grid, then "Clear Sort" becomes available', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'price'))
		await clickMenuItem(page, 'Sort Ascending')

		// First row in single-sort asc by price should be the cheapest (Desk Lamp, $45).
		await expect(cell(page, 'gridHeader', 0, COL.name)).toContainText('Desk Lamp')

		await dispatchContextMenu(page, header(page, 'gridHeader', 'price'))
		await expect(menuRoot(page)).toContainText('Clear Sort')

		await clickMenuItem(page, 'Clear Sort')
		// Original order: Laptop Pro first.
		await expect(cell(page, 'gridHeader', 0, COL.name)).toContainText('Laptop Pro')
	})

	test('custom item with dynamic label includes the column title', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'category'))
		await expect(menuRoot(page)).toContainText('Export "Category"')

		// Different header → different label.
		await page.keyboard.press('Escape')
		await dispatchContextMenu(page, header(page, 'gridHeader', 'price'))
		await expect(menuRoot(page)).toContainText('Export "Price"')
	})

	test('clicking the custom export item fires its onClick with the column field', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'category'))
		await clickMenuItem(page, 'Export "Category"')

		await expect(page.locator('[data-testid="header-export-log"]'))
			.toContainText('Exported category')
	})

	test('beforeHeaderMenuOpenCallback fires with the column field, index, and sort direction', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'stock'))

		const log = page.locator('[data-testid="header-menu-log"]')
		await expect(log).toContainText('open: stock')
		// stock is column index 4 (id, name, category, price, stock).
		await expect(log).toContainText('index=4')
		await expect(log).toContainText('sort=none')
	})

	test('a divider entry between built-in items and the custom export renders a divider', async ({ page }) => {
		await dispatchContextMenu(page, header(page, 'gridHeader', 'name'))
		// With name unsorted: Sort Asc, Sort Desc (Clear Sort hidden), divider, Export.
		await expect(menuRoot(page).locator('.km-menu__divider')).toHaveCount(1)
	})
})

// =============================================================================
// Menu title — the column title names the menu (aria-label; the phone sheet's header)
// =============================================================================

test.describe('menu title', () => {
	test('the cell menu and the header menu are named by the column title', async ({ page }) => {
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toHaveAttribute('aria-label', 'Product Name')
		await page.keyboard.press('Escape')
		await dispatchContextMenu(page, header(page, 'gridHeader', 'category'))
		await expect(menuRoot(page)).toHaveAttribute('aria-label', 'Category')
	})
})

// Chromium only (the e2e rule): a phone = the Pixel 7 descriptor (isMobile + hasTouch → coarse pointer)
const { defaultBrowserType: _ignored, ...PHONE } = devices['Pixel 7']

test.describe('phone: the cell menu is a bottom sheet', () => {
	test.use(PHONE)

	test('the sheet header shows the column title; the close button closes it', async ({ page }) => {
		const target = cell(page, 'grid', 0, COL.name)
		await target.scrollIntoViewIfNeeded()
		const box = (await target.boundingBox())!
		await dispatchContextMenuAt(target, box.x + box.width / 2, box.y + box.height / 2)
		const sheet = page.locator('.km-menu-sheet')
		await expect(sheet).toBeVisible()
		await expect(sheet.locator('.km-menu-sheet__title')).toHaveText('Product Name')
		await expect(sheet).toHaveAttribute('aria-label', 'Product Name')
		await sheet.locator('.km-menu-sheet__close').tap()
		await expect(sheet).toHaveCount(0)
	})
})

// =============================================================================
// Menu host inputs — menu-presentation / menu-side (core createMenuPresentationInputs()) + labels
// =============================================================================

test.describe('menu-presentation / menu-side', () => {
	test('menu-presentation="drawer" opens the cell menu as the side drawer; ariaLabels.closeSheet names its close button', async ({ page }) => {
		await page.evaluate(() => {
			const grid = document.getElementById('grid') as any
			grid.setAttribute('menu-presentation', 'drawer')
			grid.setAttribute('menu-side', 'end')
			grid.labels = { 'ariaLabels.closeSheet': 'Zavřít' }
		})
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		const sheet = page.locator('.km-menu-sheet')
		await expect(sheet).toHaveClass(/km-menu-sheet--drawer/)
		await expect(sheet.locator('.km-sheet-close')).toHaveAttribute('aria-label', 'Zavřít')
		await expect(sheet.locator('.km-sheet-close')).toHaveText('')
		await sheet.locator('.km-sheet-close').click()
		await expect(sheet).toHaveCount(0)
	})

	test('menu-presentation="floating" (property) keeps the floating menu; the default is auto', async ({ page }) => {
		const initial = await page.evaluate(() => {
			const grid = document.getElementById('grid') as any
			return { presentation: grid.menuPresentation, side: grid.menuSide }
		})
		expect(initial).toEqual({ presentation: 'auto', side: 'start' })
		await page.evaluate(() => { (document.getElementById('grid') as any).menuPresentation = 'floating' })
		await dispatchContextMenu(page, cell(page, 'grid', 0, COL.name))
		await expect(menuRoot(page)).toBeVisible()
		await expect(page.locator('.km-menu-sheet')).toHaveCount(0)
	})
})

