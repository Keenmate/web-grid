import { test, expect, type Page, gridLocator, cell, onGrid, waitForRows, loadFixture, expectUnchanged } from './fixtures'

/**
 * `openTrigger` / `open-trigger` = focus | typing | manual (grid-wide + column override) on
 * dropdown cells — the same name and values as web-multiselect / web-daterangepicker.
 *
 * Fixture: test/open-trigger.html — `#grid`: navigate mode, open-trigger="typing";
 * cols 0=name (text), 1=status (select), 2=city (combobox), 3=owner (select, column
 * openTrigger: 'focus'). `#always`: the same columns (no column override), always mode.
 */

const PAGE = 'open-trigger'
const dropdown = (page: Page, id = 'grid') => gridLocator(page, id).locator('.wg__dropdown')
const options = (page: Page, id = 'grid') => dropdown(page, id).locator('.wg__dropdown-option')
const comboInput = (page: Page, r: number) => cell(page, r, 2).locator('.wg__combobox-input')
const setTrigger = (page: Page, value: string, id = 'grid') =>
	gridLocator(page, id).evaluate((el, v) => { el.setAttribute('open-trigger', v); (el as any).flush() }, value)

test.beforeEach(async ({ page }) => {
	await loadFixture(page, PAGE)
	await waitForRows(page)
	await waitForRows(page, 'always')
})

test.describe('grid-wide', () => {
	test("'focus' (default): focusing a select cell opens its list", async ({ page }) => {
		await onGrid(page, el => el.removeAttribute('open-trigger'))
		expect(await onGrid(page, el => el.openTrigger)).toBe('focus')
		await cell(page, 0, 1).click()
		await expect(dropdown(page)).toBeVisible()
		await expect(options(page)).toHaveText(['To do', 'Doing', 'Done'])
	})

	test("'typing': focus doesn't open, typing opens the list filtered", async ({ page }) => {
		await cell(page, 0, 1).click()
		await expect(cell(page, 0, 1)).toBeFocused()
		expect(await expectUnchanged(() => dropdown(page).count())).toBe(0)
		await page.keyboard.press('d')
		await expect(dropdown(page)).toBeVisible()
	})

	test("'typing': typing in a combobox cell opens its list filtered", async ({ page }) => {
		await cell(page, 0, 2).click()
		expect(await expectUnchanged(() => dropdown(page).count())).toBe(0)
		await page.keyboard.type('pr')
		await expect(dropdown(page)).toBeVisible()
		await expect(options(page)).toHaveText(['Prague'])
	})

	test("'manual': neither focus nor typing opens a select; Alt+↓ does", async ({ page }) => {
		await setTrigger(page, 'manual')
		await cell(page, 0, 1).click()
		await page.keyboard.press('d')
		expect(await expectUnchanged(() => dropdown(page).count())).toBe(0)
		await page.keyboard.press('Alt+ArrowDown')
		await expect(dropdown(page)).toBeVisible()
		await expect(options(page)).toHaveText(['To do', 'Doing', 'Done'])
	})

	test("'manual': typed text stays in the combobox input; Alt+↓ opens the list filtered by it", async ({ page }) => {
		await setTrigger(page, 'manual')
		await cell(page, 0, 2).click()
		await page.keyboard.type('pr')
		await expect(comboInput(page, 0)).toHaveValue('pr')
		expect(await expectUnchanged(() => dropdown(page).count())).toBe(0)
		await page.keyboard.press('Alt+ArrowDown')
		await expect(dropdown(page)).toBeVisible()
		await expect(options(page)).toHaveText(['Prague'])
	})

	test("'manual': F2 and a double-click still open the list", async ({ page }) => {
		await setTrigger(page, 'manual')
		await cell(page, 0, 1).click()
		await page.keyboard.press('F2')
		await expect(dropdown(page)).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(dropdown(page)).toHaveCount(0)
		await cell(page, 1, 1).dblclick()
		await expect(dropdown(page)).toBeVisible()
	})

	test('an invalid value is rejected (previous kept)', async ({ page }) => {
		await setTrigger(page, 'hover')
		expect(await onGrid(page, el => el.openTrigger)).toBe('typing')
	})
})

test.describe('column override', () => {
	test("a column's openTrigger 'focus' wins over the grid's 'manual'", async ({ page }) => {
		await setTrigger(page, 'manual')
		await cell(page, 0, 3).click()
		await expect(dropdown(page)).toBeVisible()
		await expect(options(page)).toHaveText(['Ann', 'Bob'])
	})

	test("a column's openTrigger 'manual' wins over the grid's 'focus'", async ({ page }) => {
		await setTrigger(page, 'focus')
		await onGrid(page, el => { el.columns = el.columns.map((c: any) => c.field === 'status' ? { ...c, openTrigger: 'manual' } : c) })
		await cell(page, 0, 1).click()
		await page.keyboard.press('d')
		expect(await expectUnchanged(() => dropdown(page).count())).toBe(0)
		await cell(page, 1, 3).click()
		await expect(dropdown(page)).toBeVisible()
	})
})

test.describe("always mode (edit-trigger='always')", () => {
	test("'focus': clicking a select cell opens its list", async ({ page }) => {
		await cell(page, 'always', 0, 1).click()
		await expect(dropdown(page, 'always')).toBeVisible()
	})

	test("'typing': a click doesn't open, typing in the combobox does", async ({ page }) => {
		await setTrigger(page, 'typing', 'always')
		await cell(page, 'always', 0, 2).click()
		expect(await expectUnchanged(() => dropdown(page, 'always').count())).toBe(0)
		await page.keyboard.press('Control+A')
		await page.keyboard.type('pa')
		await expect(dropdown(page, 'always')).toBeVisible()
		await expect(options(page, 'always')).toHaveText(['Paris'])
	})

	test("'manual': typing in the combobox doesn't open; Alt+↓ opens filtered", async ({ page }) => {
		await setTrigger(page, 'manual', 'always')
		await cell(page, 'always', 0, 2).click()
		await page.keyboard.press('Control+A')
		await page.keyboard.type('be')
		expect(await expectUnchanged(() => dropdown(page, 'always').count())).toBe(0)
		await page.keyboard.press('Alt+ArrowDown')
		await expect(dropdown(page, 'always')).toBeVisible()
		await expect(options(page, 'always')).toHaveText(['Berlin'])
	})
})
