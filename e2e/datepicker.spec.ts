import { test, expect, Page, gridLocator, cell, loadFixture } from './fixtures'

/**
 * E2E coverage for the date editor (test/datepicker.html).
 *
 * The picker renders in the grid's shadow root (next to the table, like the cell dropdown)
 * with the class prefix `wg-datepicker` (single hyphen, like the context menu).
 * The grid is in navigate mode, so F2 starts editing + opens the picker.
 *
 * Three date columns exercise dateFormat / outputFormat permutations:
 *   - iso (col 2): YYYY-MM-DD display, 'iso' string output
 *   - eu  (col 3): DD.MM.YYYY display, 'iso' string output
 *   - ts  (col 4): YYYY-MM-DD display, 'timestamp' number output
 *
 * All date columns are bounded 2026-06-01 .. 2026-06-30 so min/max behavior
 * is deterministic.
 */

const PAGE = 'datepicker'
const GRID = 'web-grid#grid'

const COL = { id: 0, name: 1, iso: 2, eu: 3, ts: 4 } as const

/**
 * The picker mounts in the grid's shadow root as <div class="wg-datepicker-container">
 * containing <div class="wg-datepicker">. The container itself has no size
 * (it's a position:fixed positioner), so we target the inner element for
 * visibility assertions.
 */
function picker(page: Page) {
	return page.locator('.wg-datepicker')
}

function day(page: Page, isoDate: string) {
	return picker(page).locator(`.wg-datepicker__day[data-date="${isoDate}"]`)
}

function commitLogRow(page: Page, n: number) {
	return page.locator('[data-testid="commit-log"] .row').nth(n)
}

async function gotoDp(page: Page) {
	await loadFixture(page, PAGE)
	await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
}

/**
 * Open the date picker on a given cell. F2 is the standard editing trigger in
 * navigate mode and reliably opens the picker for date columns.
 */
async function openPicker(page: Page, rowIndex: number, colIndex: number) {
	await cell(page, rowIndex, colIndex).click()
	await page.keyboard.press('F2')
	await expect(picker(page)).toBeVisible()
}

// =============================================================================
// Open / close
// =============================================================================

test.describe('open / close', () => {
	test('F2 on a date cell opens the picker positioned to the current value', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		// Alice's iso is 2026-06-15 → header shows June 2026, day 15 pre-selected.
		await expect(picker(page).locator('.wg-datepicker__month-year')).toHaveText(/June\s+2026/)
		await expect(picker(page).locator('.wg-datepicker__day--selected'))
			.toHaveAttribute('data-date', '2026-06-15')
	})

	test('month / weekday names follow the grid locale input', async ({ page }) => {
		await gotoDp(page)
		await page.locator(GRID).evaluate((el) => el.setAttribute('locale', 'de'))
		await openPicker(page, 0, COL.iso)
		await expect(picker(page).locator('.wg-datepicker__month-year')).toHaveText(/Juni\s+2026/)
	})

	test('Escape closes the picker without committing', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		await page.keyboard.press('Escape')

		// Picker is gone; cell text is unchanged.
		await expect(picker(page)).toHaveCount(0)
		await expect(cell(page, 0, COL.iso)).toContainText('2026-06-15')
	})

	test('clicking outside the picker closes it and saves the edit (unchanged value)', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		// Click far outside the picker (in the body header).
		await page.locator('h1').first().click()

		await expect(picker(page)).toHaveCount(0)
		await expect(cell(page, 0, COL.iso)).toContainText('2026-06-15')
	})

	test('empty cell opens the picker with no day pre-selected', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 3, COL.iso) // David's iso is null

		await expect(picker(page)).toBeVisible()
		await expect(picker(page).locator('.wg-datepicker__day--selected')).toHaveCount(0)
	})
})

test('the cell → datepicker gap is --base-dropdown-offset (4 by default, follows the host)', async ({ page }) => {
	await gotoDp(page)
	const gap = async () => {
		const field = (await cell(page, 0, COL.iso).locator('.wg__editor--date').boundingBox())!
		const panel = (await picker(page).boundingBox())!
		return Math.round(panel.y - (field.y + field.height))
	}
	await openPicker(page, 0, COL.iso)
	await expect.poll(gap).toBe(4)
	await page.keyboard.press('Escape')
	await expect(picker(page)).toBeHidden()

	await gridLocator(page).evaluate((el) => (el as HTMLElement).style.setProperty('--base-dropdown-offset', '12px'))
	await openPicker(page, 0, COL.iso)
	await expect.poll(gap).toBe(12)
})

// =============================================================================
// Selecting a day
// =============================================================================

test.describe('selecting a day', () => {
	test('clicking a day commits the value as an ISO string and closes the picker', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		await day(page, '2026-06-22').click()

		await expect(picker(page)).toHaveCount(0)
		await expect(cell(page, 0, COL.iso)).toContainText('2026-06-22')
		// row-change should fire with a string value.
		await expect(commitLogRow(page, 0))
			.toContainText('row=0 field=iso value="2026-06-22" type=string')
	})

	test('outputFormat=\'timestamp\' commits a number', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.ts)

		await day(page, '2026-06-25').click()

		await expect(picker(page)).toHaveCount(0)
		// Formatted by the column's getDisplayValueCallback (toISOString slice).
		await expect(cell(page, 0, COL.ts)).toContainText('2026-06-25')
		// Commit log shows numeric value with type=number.
		await expect(commitLogRow(page, 0)).toContainText('field=ts')
		await expect(commitLogRow(page, 0)).toContainText('type=number')
	})

	test('dateFormat=\'DD.MM.YYYY\' renders the cell in EU layout', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.eu)

		await day(page, '2026-06-22').click()

		// Cell input/display uses the configured dateFormat → 22.06.2026.
		await expect(cell(page, 0, COL.eu)).toContainText('22.06.2026')
	})
})

// =============================================================================
// Keyboard navigation
// =============================================================================

test.describe('keyboard navigation', () => {
	test('arrow keys move the focused date (no commit until Enter)', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso) // selected = 2026-06-15

		// ArrowRight → 16
		await page.keyboard.press('ArrowRight')
		await expect(picker(page).locator('.wg-datepicker__day--focused'))
			.toHaveAttribute('data-date', '2026-06-16')

		// ArrowDown → +7 days → 23
		await page.keyboard.press('ArrowDown')
		await expect(picker(page).locator('.wg-datepicker__day--focused'))
			.toHaveAttribute('data-date', '2026-06-23')

		// Picker is still open; commit log is empty (no row-change yet).
		await expect(picker(page)).toBeVisible()
		await expect(page.locator('[data-testid="commit-log"] .row')).toHaveCount(0)
	})

	test('Enter commits the focused date and moves focus down a row', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		// Move focus to 18, then commit.
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('Enter')

		await expect(picker(page)).toHaveCount(0)
		await expect(cell(page, 0, COL.iso)).toContainText('2026-06-18')
	})
})

// =============================================================================
// Min / max constraints
// =============================================================================

test.describe('min / max constraints', () => {
	test('out-of-range days render as disabled', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		// May 31 is below minDate 2026-06-01 → renders in the leading "other month"
		// space with the disabled modifier.
		const may31 = day(page, '2026-05-31')
		await expect(may31).toHaveCount(1)
		await expect(may31).toHaveClass(/wg-datepicker__day--disabled/)
	})

	test('clicking a disabled day does not commit and leaves the picker open', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		// handleDayClick returns null for disabled days, so selectDate is not
		// invoked and row-change must not fire. The mousedown preventDefault
		// keeps focus on the input, so the picker stays open.
		await day(page, '2026-05-31').click({ force: true })
		await expect(page.locator('[data-testid="commit-log"] .row')).toHaveCount(0)
		await expect(picker(page)).toBeVisible()
	})

	test('arrow keys cannot move focus past minDate', async ({ page }) => {
		await gotoDp(page)
		// Start from row 2 (Carol, 2026-06-10) so we're already close to the min.
		await openPicker(page, 2, COL.iso)

		// Move left 9 times → would reach 2026-06-01, then 10 → would reach 2026-05-31
		// (which is disabled). Navigation should clamp at 2026-06-01.
		for (let i = 0; i < 15; i++) {
			await page.keyboard.press('ArrowLeft')
		}

		const focused = picker(page).locator('.wg-datepicker__day--focused')
		await expect(focused).toHaveAttribute('data-date', '2026-06-01')
	})
})

// =============================================================================
// Month navigation
// =============================================================================

test.describe('month navigation', () => {
	test('PageDown moves to the next month (clamped by maxDate)', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso) // viewing June 2026

		await page.keyboard.press('PageDown')

		// Header advances to July; all days will be disabled (above maxDate).
		await expect(picker(page).locator('.wg-datepicker__month-year')).toHaveText(/July\s+2026/)
	})

	// Clicking the picker's own chevrons / month-year button used to silently
	// close the picker — focus would shift to the button (the picker then lived in
	// document.body, outside the shadow root), the date input fired focusout,
	// handleTableFocusOut re-rendered the cell, and Floating UI's autoUpdate
	// detected the anchor disconnection. Fixed by having the picker
	// preventDefault on mousedown so focus stays on the anchor input.
	test('next-month chevron also advances the header', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		await picker(page).locator('.wg-datepicker__nav--next').click()

		await expect(picker(page).locator('.wg-datepicker__month-year')).toHaveText(/July\s+2026/)
	})

	test('month/year header opens the rolling selector', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		await picker(page).locator('.wg-datepicker__month-year').click()

		await expect(picker(page).locator('.wg-datepicker__rolling-selector'))
			.toHaveClass(/wg-datepicker__rolling-selector--visible/)
		await expect(picker(page).locator('.wg-datepicker__calendar'))
			.toHaveClass(/wg-datepicker__calendar--hidden/)
		await expect(picker(page).locator('[data-month="5"]')).toHaveCount(1)
		await expect(picker(page).locator('[data-year="2026"]')).toHaveCount(1)
	})

	test('the rolling lists center the selected year / month inside the list, the page does not scroll', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)
		const pageY = await page.evaluate(() => window.scrollY)
		await picker(page).locator('.wg-datepicker__month-year').click()
		const year = picker(page).locator('[data-year="2026"]')
		await expect(year).toBeVisible()
		const offset = await year.evaluate((el) => {
			const list = el.parentElement!.getBoundingClientRect()
			const item = el.getBoundingClientRect()
			return Math.abs((item.top + item.height / 2) - (list.top + list.height / 2))
		})
		expect(offset).toBeLessThan(20)
		expect(await page.evaluate(() => window.scrollY)).toBe(pageY)
	})
})

// ---------------------------------------------------------------------------
// Theme: the picker lives in the grid's shadow root, so it takes the grid's scheme
// ---------------------------------------------------------------------------

test.describe('theme', () => {
	/** Relative luminance (0..1) of the picker's computed background. */
	async function pickerLuminance(page: Page): Promise<number> {
		return picker(page).evaluate((el) => {
			const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.map(Number)
			return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255
		})
	}

	test('mounts in the grid\'s shadow root', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)
		const inShadow = await page.locator(GRID).evaluate((grid) =>
			!!grid.shadowRoot!.querySelector('.wg-datepicker-container'))
		expect(inShadow).toBe(true)
	})

	test('a per-instance data-theme="dark" grid on a light page opens a dark picker', async ({ page }) => {
		await gotoDp(page)
		await page.evaluate(() => document.documentElement.style.colorScheme = 'light')
		await page.locator(GRID).evaluate((grid) => grid.setAttribute('data-theme', 'dark'))
		await openPicker(page, 0, COL.iso)
		expect(await pickerLuminance(page)).toBeLessThan(0.3)
	})

	test('a page signal reaches the picker (data-theme="dark" on <html>)', async ({ page }) => {
		await gotoDp(page)
		await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
		await openPicker(page, 0, COL.iso)
		expect(await pickerLuminance(page)).toBeLessThan(0.3)
	})

	test('a per-instance data-theme="light" grid on a dark page opens a light picker', async ({ page }) => {
		await gotoDp(page)
		await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
		await page.locator(GRID).evaluate((grid) => grid.setAttribute('data-theme', 'light'))
		await openPicker(page, 0, COL.iso)
		expect(await pickerLuminance(page)).toBeGreaterThan(0.7)
	})
})

// =============================================================================
// Labels + locale (week start)
// =============================================================================

test.describe('labels and week start', () => {
	test('default: named month buttons, "Today", the en-US week starts on Sunday', async ({ page }) => {
		await gotoDp(page)
		await openPicker(page, 0, COL.iso)

		await expect(picker(page).locator('.wg-datepicker__nav--prev')).toHaveAttribute('aria-label', 'Previous month')
		await expect(picker(page).locator('.wg-datepicker__nav--next')).toHaveAttribute('aria-label', 'Next month')
		await expect(picker(page).locator('.wg-datepicker__today-btn')).toHaveText('Today')
		// Playwright's default locale is en-US: Sunday first; June 2026 starts on a Monday → one leading day (May 31)
		await expect(picker(page).locator('.wg-datepicker__weekday').first()).toHaveText('Su')
		await expect(picker(page).locator('.wg-datepicker__day').first()).toHaveAttribute('data-date', '2026-05-31')
	})

	test('the grid labels name the buttons; locale "de" starts the week on Monday', async ({ page }) => {
		await gotoDp(page)
		await page.evaluate(() => {
			const grid = document.getElementById('grid') as any
			grid.locale = 'de'
			grid.labels = { 'buttons.today': 'Heute', 'ariaLabels.previousMonth': 'Vorheriger Monat', 'ariaLabels.nextMonth': 'Nächster Monat' }
		})
		await openPicker(page, 0, COL.iso)

		await expect(picker(page).locator('.wg-datepicker__nav--prev')).toHaveAttribute('aria-label', 'Vorheriger Monat')
		await expect(picker(page).locator('.wg-datepicker__nav--next')).toHaveAttribute('aria-label', 'Nächster Monat')
		await expect(picker(page).locator('.wg-datepicker__today-btn')).toHaveText('Heute')
		await expect(picker(page).locator('.wg-datepicker__weekday').first()).toHaveText('Mo')
		// Monday-first: June 1st 2026 (a Monday) is the first cell, no leading days
		await expect(picker(page).locator('.wg-datepicker__day').first()).toHaveAttribute('data-date', '2026-06-01')
		await expect(picker(page).locator('.wg-datepicker__weekday')).toHaveCount(7)
	})
})
