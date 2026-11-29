import { test, expect, type Page, gridLocator, cell, openToolbarOn, loadFixture, expectUnchanged, waitForAnimations, getRecordedEvents } from './fixtures'

/**
 * Characterization of every way the floating row toolbar opens and closes
 * (test/toolbar-close.html), per `toolbarTrigger`: #gh hover (default), #gc click, #gb button.
 * Pins: toolbar open or gone, the row it is next to, the focused element, the `action` events.
 * Columns: 0 id (read-only) · 1 name (text) · 2 status (select) · 3 qty. Items: ping (custom, keeps
 * it open) · move-down · delete. Each test opens row 2's toolbar first.
 *
 * The toolbar is in the core overlay tree (WP3, `_agent-progress/grid-overlay-wp3-toolbar.md`); rows
 * marked `T<n>` changed with it: T1 a keyboard click (Enter on a page button) no longer closes it
 * (core: only a pointer click is outside) · T2 the connector line goes with the toolbar · T3 Escape
 * closes it (click / button: unless a cell edit is open; hover: only with focus in the toolbar),
 * focus back to the row's cell / trigger · T4 click / button: another overlay of the group opening
 * closes it, and it closes the group's other overlays (the grid's own cell dropdown too) · T5
 * `dismissAllOverlays()` closes it · T6 another grid leaving the page no longer closes it (per-grid state).
 */

const PAGE = 'toolbar-close'

type Mode = 'gh' | 'gc' | 'gb'
const MODES: Mode[] = ['gh', 'gc', 'gb']

type Snap = { toolbar: number; row: number | null; focus: string; actions: string[]; connector: number }

/** The state: toolbar count in the grid, the row it sits next to, focus, `action` events, connector. */
async function snap(page: Page, id: string): Promise<Snap> {
	return page.evaluate((id) => {
		const g = document.getElementById(id) as HTMLElement
		const root = g.shadowRoot as ShadowRoot
		let a: Element | null = document.activeElement
		while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement
		const host = a?.getRootNode() instanceof ShadowRoot ? ((a.getRootNode() as ShadowRoot).host as HTMLElement).id + ' ' : ''
		const td = a?.closest('td.wg__cell') as HTMLElement | null
		const btn = a?.closest('.wg__toolbar-btn') as HTMLElement | null
		const trigger = a?.closest('.wg__toolbar-trigger') as HTMLElement | null
		const focus = btn ? `${host}toolbar:${btn.dataset.id ?? btn.dataset.action}`
			: trigger ? `${host}trigger:${trigger.dataset.toolbarTrigger}`
			: td ? `${host}${td.dataset.row}:${td.dataset.col}`
			: a?.classList.contains('wg') ? `${host}grid`
			: `${a?.tagName.toLowerCase()}${a?.id ? '#' + a.id : ''}`
		const tb = root.querySelector('.wg__toolbar-container .wg__toolbar') as HTMLElement | null
		let row: number | null = null
		if (tb && tb.style.visibility === 'visible') {
			const top = tb.getBoundingClientRect().top
			let best = Infinity
			for (const tr of root.querySelectorAll<HTMLElement>('tr.wg__row')) {
				const d = Math.abs(tr.getBoundingClientRect().top - top)
				if (d < best) { best = d; row = Number(tr.dataset.rowIndex) }
			}
			if (best > 3) row = -1
		}
		type Logged = { name: string; currentTarget: string; detail: { action: string; id?: string; rowIndex?: number } }
		return {
			toolbar: root.querySelectorAll('.wg__toolbar-container').length,
			row,
			focus,
			actions: (((window as any).fixture.events as Logged[] | undefined) ?? [])
				.filter((e) => e.currentTarget === `<web-grid#${id}>` && e.name === 'action')
				.map((e) => `${e.detail.id ?? e.detail.action}:${e.detail.rowIndex}`),
			// the connector is a core layer outside the grid (modules/layers.ts)
			connector: [...document.querySelectorAll('.km-layer')].filter((l) => l.shadowRoot?.querySelector('.wg__connector svg')).length
		}
	}, id)
}

/**
 * The snapshot's `expected` keys reach `expected` and stay there: a "closes" waits for it, a "stays
 * open" holds it (expectUnchanged) — past a frame, the re-render and the hover toolbar's 150 ms hide timer.
 */
async function expectSnap(page: Page, id: string, expected: Partial<Snap>): Promise<void> {
	const keys = Object.keys(expected) as (keyof Snap)[]
	const read = async () => {
		const s = await snap(page, id)
		return Object.fromEntries(keys.map((k) => [k, s[k]]))
	}
	await expect.poll(read).toEqual(expected)
	expect(await expectUnchanged(read)).toEqual(expected)
}

/** A cell dropdown done opening: shown, no transition running, and the frame after its open (the grid ignores scrolls until then). */
async function waitForDropdownOpen(page: Page, id: string): Promise<void> {
	const dropdown = gridLocator(page, id).locator('.wg__dropdown')
	await expect(dropdown).toBeVisible()
	await waitForAnimations(dropdown)
	await page.evaluate(() => new Promise(requestAnimationFrame))
}

const toolbar = (page: Page, id: string) => gridLocator(page, id).locator('.wg__toolbar-container .wg__toolbar')
const trigger = (page: Page, id: string, r: number) => gridLocator(page, id).locator(`.wg__toolbar-trigger[data-toolbar-trigger="${r}"]`)
const button = (page: Page, id: string, key: string) =>
	toolbar(page, id).locator(`.wg__toolbar-btn[data-id="${key}"], .wg__toolbar-btn[data-action="${key}"]`).first()

/** Open row `r`'s toolbar the way the mode does it. */
async function open(page: Page, id: Mode, r = 2): Promise<void> {
	if (id === 'gh') await openToolbarOn(page, cell(page, id, r, 1))
	else if (id === 'gc') await cell(page, id, r, 1).click()
	else await trigger(page, id, r).click()
	await expect(toolbar(page, id)).toHaveCSS('visibility', 'visible')
	await waitForAnimations(toolbar(page, id))
}

async function load(page: Page, id: Mode): Promise<void> {
	await loadFixture(page, PAGE)
	await expect(gridLocator(page, id).locator('tbody tr.wg__row').first()).toBeVisible()
	await gridLocator(page, id).evaluate((el) => el.scrollIntoView({ block: 'center' })) // core-adoption: allow — the test positions the page
	await open(page, id)
}

/** Hover a cell like `openToolbarOn()`, without scrolling it into view first (a scroll closes a cell dropdown). */
async function hoverNoScroll(page: Page, locator: ReturnType<typeof cell>): Promise<void> {
	const box = await locator.boundingBox()
	if (!box) throw new Error('no box')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	const init = { cancelable: true, clientX: x, clientY: y, screenX: x, screenY: y, buttons: 0 }
	await locator.dispatchEvent('mouseenter', { ...init, bubbles: false })
	await locator.dispatchEvent('mousemove', { ...init, bubbles: true })
}

/** Click a toolbar button with a real pointer (the hover toolbar stays: the pointer is over it). */
async function clickButton(page: Page, id: string, key: string): Promise<void> {
	await button(page, id, key).click()
}

// The focus a mode's opener leaves: hover moves nothing, a row click focuses the cell, a trigger click the trigger
const OPEN_FOCUS: Record<Mode, string> = { gh: 'body', gc: 'gc 2:1', gb: 'gb trigger:2' }

for (const id of MODES) {
	test.describe(`toolbar close paths — #${id}`, () => {
		test('open: next to row 2', async ({ page }) => {
			await load(page, id)
			expect(await snap(page, id)).toEqual({ toolbar: 1, row: 2, focus: OPEN_FOCUS[id], actions: [], connector: 0 })
		})

		test('action ping: stays open, one action event', async ({ page }) => {
			await load(page, id)
			await clickButton(page, id, 'ping')
			await expectSnap(page, id, { toolbar: 1, row: 2, focus: EXPECT.pingFocus[id], actions: ['ping:2'], connector: 0 })
		})

		test('action delete: closes, the row is gone', async ({ page }) => {
			await load(page, id)
			await clickButton(page, id, 'delete')
			await expect(toolbar(page, id)).toHaveCount(0)
			const s = await snap(page, id)
			expect(s.actions).toEqual(['delete:2'])
			expect(await gridLocator(page, id).locator('tbody tr.wg__row').count()).toBe(7)
		})

		test('action move-down: stays open, connector drawn', async ({ page }) => {
			await load(page, id)
			await clickButton(page, id, 'move-down')
			await expectSnap(page, id, { toolbar: 1, row: 2, actions: ['move-down:2'], connector: 1 })
		})

		test('outside click on the page: closes, focus on the clicked button', async ({ page, browserName }) => {
			await load(page, id)
			// hover: after a move the toolbar no longer closes on mouseleave, so the click decides
			if (id === 'gh') {
				await clickButton(page, id, 'move-down')
				await expect.poll(async () => (await snap(page, id)).connector).toBe(1)
			}
			await page.locator('#outside').click()
			// Safari doesn't focus a button on a mouse click: there the focus just leaves the grid
			const focus = browserName === 'webkit' ? 'body' : 'button#outside'
			await expectSnap(page, id, { toolbar: 0, focus, connector: EXPECT.outsideConnector[id] })
			expect(await getRecordedEvents(page, { name: 'click', currentTarget: '#outside' })).toHaveLength(1)
		})

		test('keyboard click on a page button (Enter): pinned', async ({ page }) => {
			await load(page, id)
			await page.locator('#outside').focus()
			await page.keyboard.press('Enter')
			await expect.poll(async () => (await getRecordedEvents(page, { name: 'click', currentTarget: '#outside' })).length).toBe(1)
			await expectSnap(page, id, { toolbar: EXPECT.keyboardClick[id] })
		})

		test('click on another row', async ({ page }) => {
			await load(page, id)
			if (id === 'gh') await openToolbarOn(page, cell(page, id, 4, 1))
			else await cell(page, id, 4, 1).click()
			await expectSnap(page, id, EXPECT.otherRow[id])
		})

		test('click on the same row (cell / trigger) again', async ({ page }) => {
			await load(page, id)
			if (id === 'gb') await trigger(page, id, 2).click()
			else await cell(page, id, 2, 1).click()
			await expectSnap(page, id, EXPECT.sameRow[id])
		})

		test('click on a header (inside the grid, not a row)', async ({ page }) => {
			await load(page, id)
			await gridLocator(page, id).locator('thead th.wg__header[data-field="qty"]').click()
			await expectSnap(page, id, { toolbar: EXPECT.header[id] })
		})

		test('Escape with focus where the opener left it', async ({ page }) => {
			await load(page, id)
			await page.keyboard.press('Escape')
			await expectSnap(page, id, EXPECT.escape[id])
		})

		test('Escape with focus on a toolbar button (keyboard focus)', async ({ page }) => {
			await load(page, id)
			await button(page, id, 'ping').focus()
			// keyboard focus showed the button's tooltip: the first Escape only hides it (core rc26, WCAG 1.4.13)
			await page.keyboard.press('Escape')
			await expectSnap(page, id, { toolbar: 1, focus: `${id} toolbar:ping` })
			await page.keyboard.press('Escape')
			await expectSnap(page, id, EXPECT.escapeInToolbar[id])
		})

		test('page scroll: closes', async ({ page }) => {
			await load(page, id)
			await page.evaluate(() => window.scrollBy(0, 40))
			await expectSnap(page, id, { toolbar: 0 })
		})

		test('grid body scroll: stays open', async ({ page }) => {
			await load(page, id)
			await gridLocator(page, id).evaluate((g) => { (g.shadowRoot!.querySelector('.wg') as HTMLElement).scrollTop += 30 })
			await expectSnap(page, id, { toolbar: 1 })
		})

		test('items replaced (same rows, new objects): stays open', async ({ page }) => {
			await load(page, id)
			await gridLocator(page, id).evaluate((g) => { const el = g as unknown as { items: object[] }; el.items = el.items.map((r) => ({ ...r })) })
			await expectSnap(page, id, { toolbar: 1 })
		})

		test('its row removed through the API: pinned', async ({ page }) => {
			await load(page, id)
			await gridLocator(page, id).evaluate((g) => { const el = g as unknown as { items: { id: number }[] }; el.items = el.items.filter((r) => r.id !== 3) })
			await expectSnap(page, id, { toolbar: EXPECT.rowRemoved[id] })
		})

		test('another overlay opens (default group)', async ({ page }) => {
			await load(page, id)
			await page.evaluate(() => (window as any).fixture.pop.default.open())
			await expectSnap(page, id, { toolbar: EXPECT.otherOverlay[id] })
		})

		test('dismissAllOverlays()', async ({ page }) => {
			await load(page, id)
			await page.evaluate(() => document.dispatchEvent(new CustomEvent('km-overlay-activate', { detail: { source: 'x', group: Symbol.for('km-overlay-all-groups') } })))
			await expectSnap(page, id, { toolbar: EXPECT.dismissAll[id] })
		})

		test('the toolbar opening leaves a page overlay (default group)', async ({ page }) => {
			await loadFixture(page, PAGE)
			await expect(gridLocator(page, id).locator('tbody tr.wg__row').first()).toBeVisible()
			await gridLocator(page, id).evaluate((el) => el.scrollIntoView({ block: 'center' })) // core-adoption: allow — the test positions the page
			await page.evaluate(() => (window as any).fixture.pop.default.open())
			await open(page, id)
			expect(await page.evaluate(() => (window as any).fixture.pop.default.isOpen)).toBe(EXPECT.leavesPop[id])
		})

		test('isDisabled: closes', async ({ page }) => {
			await load(page, id)
			await gridLocator(page, id).evaluate((g) => { (g as unknown as { isDisabled: boolean }).isDisabled = true })
			await expectSnap(page, id, { toolbar: 0 })
		})
	})
}

// Mode-specific expectations.
const EXPECT = {
	// the toolbar button never keeps focus: the re-render after the action restores the focused cell, else <body>
	pingFocus: { gh: 'body', gc: 'gc 2:1', gb: 'body' } as Record<Mode, string>,
	// T2: the connector line goes with the toolbar (was left on screen)
	outsideConnector: { gh: 0, gc: 0, gb: 0 } as Record<Mode, number>,
	// T1: core takes only a pointer click as outside (was: closed)
	keyboardClick: { gh: 1, gc: 1, gb: 1 } as Record<Mode, number>,
	otherRow: { gh: { toolbar: 1, row: 4 }, gc: { toolbar: 1, row: 4 }, gb: { toolbar: 0, row: null } } as Record<Mode, { toolbar: number; row: number | null }>,
	sameRow: { gh: { toolbar: 1, row: 2 }, gc: { toolbar: 0, row: null }, gb: { toolbar: 0, row: null } } as Record<Mode, { toolbar: number; row: number | null }>,
	// a header press never ends in a click (the header re-renders under it): nothing decides it
	header: { gh: 1, gc: 1, gb: 1 } as Record<Mode, number>,
	// T3: click / button: Escape closes it, focus stays on / returns to the row (was: open, gc focus to <body>)
	escape: { gh: { toolbar: 1 }, gc: { toolbar: 0, focus: 'gc 2:1' }, gb: { toolbar: 0, focus: 'gb trigger:2' } } as Record<Mode, Partial<Snap>>,
	// T3: focus in the toolbar → Escape closes it; focus to the row's (first) cell / its trigger (was: open)
	escapeInToolbar: { gh: { toolbar: 0, focus: 'gh 2:0' }, gc: { toolbar: 0, focus: 'gc 2:1' }, gb: { toolbar: 0, focus: 'gb trigger:2' } } as Record<Mode, Partial<Snap>>,
	rowRemoved: { gh: 1, gc: 1, gb: 1 } as Record<Mode, number>,
	// T4: click / button are in the grid's group (hover: a group of its own)
	otherOverlay: { gh: 1, gc: 0, gb: 0 } as Record<Mode, number>,
	// T5
	dismissAll: { gh: 0, gc: 0, gb: 0 } as Record<Mode, number>,
	// T4
	leavesPop: { gh: true, gc: false, gb: false } as Record<Mode, boolean>
}

test.describe('toolbar close paths — hover only (#gh)', () => {
	test('page scroll: stays closed under a still pointer, a real move reopens it (NOTES #37)', async ({ page }) => {
		await load(page, 'gh')
		await page.evaluate(() => window.scrollBy(0, 40))
		await expectSnap(page, 'gh', { toolbar: 0 })
		const box = await cell(page, 'gh', 3, 1).boundingBox()
		if (!box) throw new Error('no box')
		await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2, { steps: 2 })
		await expect(toolbar(page, 'gh')).toHaveCSS('visibility', 'visible')
	})

	test('the pointer leaves the grid: closes', async ({ page }) => {
		await load(page, 'gh')
		await page.mouse.move(5, 5)
		await expectSnap(page, 'gh', { toolbar: 0 })
	})

	test('after a move action the pointer leaving keeps it open', async ({ page }) => {
		await load(page, 'gh')
		await clickButton(page, 'gh', 'move-down')
		await page.mouse.move(5, 5)
		await expectSnap(page, 'gh', { toolbar: 1 })
	})

	test('a cell dropdown opened in the row leaves the toolbar open', async ({ page }) => {
		await load(page, 'gh')
		await cell(page, 'gh', 2, 2).click()
		await openToolbarOn(page, cell(page, 'gh', 2, 2))
		await page.keyboard.press('F2')
		await expect(gridLocator(page, 'gh').locator('.wg__dropdown')).toBeVisible()
		await expectSnap(page, 'gh', { toolbar: 1 })
	})

	test('hovering another row while a cell dropdown is open: the dropdown stays, the edit goes on', async ({ page }) => {
		await load(page, 'gh')
		await cell(page, 'gh', 2, 2).click()
		await page.keyboard.press('F2')
		await waitForDropdownOpen(page, 'gh')
		await hoverNoScroll(page, cell(page, 'gh', 5, 1))
		await expect.poll(async () => (await snap(page, 'gh')).row).toBe(5)
		// the dropdown and the edit stay through the hover
		const read = async () => [
			await gridLocator(page, 'gh').locator('.wg__dropdown').count(),
			await gridLocator(page, 'gh').locator('.wg__cell--editing').count(),
			(await snap(page, 'gh')).row
		]
		expect(await expectUnchanged(read)).toEqual([1, 1, 5])
	})
})

test.describe('toolbar close paths — click mode with an edit (#gc)', () => {
	test('F2 on a select cell of the toolbar row: the dropdown opens (T4: and closes the toolbar)', async ({ page }) => {
		await load(page, 'gc')
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('F2')
		await expect(gridLocator(page, 'gc').locator('.wg__dropdown')).toBeVisible()
		await expectSnap(page, 'gc', { toolbar: EXPECT_EDIT.dropdownOpens })
	})

	test('Escape in an open cell dropdown cancels the edit (the toolbar does not take the Escape)', async ({ page }) => {
		await load(page, 'gc')
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('F2')
		await waitForDropdownOpen(page, 'gc')
		await page.keyboard.press('Escape')
		await expect(gridLocator(page, 'gc').locator('.wg__dropdown')).toHaveCount(0)
		await expect(gridLocator(page, 'gc').locator('.wg__cell--editing')).toHaveCount(0)
		expect((await snap(page, 'gc')).focus).toBe('gc 2:2')
	})

	test('Escape in a text editor cancels the edit (the toolbar does not take the Escape)', async ({ page }) => {
		await load(page, 'gc')
		await page.keyboard.press('F2')
		await expect(gridLocator(page, 'gc').locator('.wg__cell--editing')).toHaveCount(1)
		await page.keyboard.type('X')
		await page.keyboard.press('Escape')
		await expect(gridLocator(page, 'gc').locator('.wg__cell--editing')).toHaveCount(0)
		await expect(cell(page, 'gc', 2, 1)).toHaveText('Row 3')
		await expect(toolbar(page, 'gc')).toHaveCount(1)
		// T3: the next Escape (no edit open) closes the toolbar; focus stays on the cell
		await page.keyboard.press('Escape')
		await expect(toolbar(page, 'gc')).toHaveCount(0)
		expect((await snap(page, 'gc')).focus).toBe('gc 2:1')
	})

	test('a row click elsewhere while a cell dropdown is open: the edit ends, the toolbar opens there', async ({ page }) => {
		await load(page, 'gc')
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('F2')
		await waitForDropdownOpen(page, 'gc')
		await cell(page, 'gc', 4, 0).click()
		await expect(gridLocator(page, 'gc').locator('.wg__dropdown')).toHaveCount(0)
		await expect(gridLocator(page, 'gc').locator('.wg__cell--editing')).toHaveCount(0)
		await expect(cell(page, 'gc', 2, 2)).toHaveText(/Open/)
		// the toolbar opens after the click's focus settles (a frame later): poll, don't sample once
		await expect.poll(async () => (await snap(page, 'gc')).row).toBe(4)
	})
})

test.describe('toolbar close paths — nested overlays (Escape topmost-first)', () => {
	for (const id of MODES) {
		test(`#${id}: a popover opened from a toolbar button is its child`, async ({ page }) => {
			await load(page, id)
			await button(page, id, 'ping').evaluate((b) => (window as any).fixture.openChild(b))
			await expect(page.locator('#child')).toBeVisible()
			// a click inside the child is inside the toolbar's subtree (hover: focus only — the pointer
			// travelling over other rows would re-open the hover toolbar there)
			if (id === 'gh') await page.locator('#child-btn').focus()
			else await page.locator('#child-btn').click()
			await expectSnap(page, id, { toolbar: 1 })
			await expect(page.locator('#child')).toBeVisible()
			// Escape: the child first (focus is in it) ...
			await page.keyboard.press('Escape')
			await expect(page.locator('#child')).toHaveCount(0)
			expect((await snap(page, id)).toolbar).toBe(1)
			// ... focus went back to its reference, the toolbar button → the next Escape closes the toolbar
			expect((await snap(page, id)).focus).toBe(`${id} toolbar:ping`)
			// the returned focus shows the button's tooltip: one Escape hides it (core rc26), the next closes the toolbar
			await page.keyboard.press('Escape')
			expect((await snap(page, id)).toolbar).toBe(1)
			await page.keyboard.press('Escape')
			expect((await snap(page, id)).toolbar).toBe(0)
		})
	}

	test('closing the toolbar closes its child (parent)', async ({ page }) => {
		await load(page, 'gc')
		await button(page, 'gc', 'ping').evaluate((b) => (window as any).fixture.openChild(b))
		await expect(page.locator('#child')).toBeVisible()
		await page.locator('#outside').click()
		await expect(page.locator('#child')).toHaveCount(0)
		expect((await snap(page, 'gc')).toolbar).toBe(0)
	})
})

const EXPECT_EDIT = { dropdownOpens: 0 }

test.describe('toolbar close paths — two grids', () => {
	test('a second grid opening its toolbar closes the first one (default group)', async ({ page }) => {
		await load(page, 'gc')
		await trigger(page, 'gb', 1).evaluate((b) => (b as HTMLElement).click()) // no scroll: a page scroll closes toolbars
		await expect(toolbar(page, 'gb')).toHaveCSS('visibility', 'visible')
		expect((await snap(page, 'gc')).toolbar).toBe(0)
	})

	test('another grid leaving the page: pinned', async ({ page }) => {
		await load(page, 'gc')
		await page.evaluate(() => document.getElementById('gh')!.remove())
		await expectSnap(page, 'gc', { toolbar: TWO_GRIDS.otherRemoved })
	})

	test('overlay-group: different groups keep both toolbars open; the group decides what closes it', async ({ page }) => {
		await loadFixture(page, PAGE)
		await expect(gridLocator(page, 'gc').locator('tbody tr.wg__row').first()).toBeVisible()
		await gridLocator(page, 'gc').evaluate((g) => { (g as unknown as { overlayGroup: string }).overlayGroup = 'a' })
		await gridLocator(page, 'gc').evaluate((el) => el.scrollIntoView({ block: 'center' })) // core-adoption: allow — the test positions the page
		await open(page, 'gc')
		await trigger(page, 'gb', 1).evaluate((b) => (b as HTMLElement).click()) // no scroll: a page scroll closes toolbars
		await expect(toolbar(page, 'gb')).toHaveCSS('visibility', 'visible')
		expect((await snap(page, 'gc')).toolbar).toBe(1)
		const pop = (key: string) => page.evaluate((key) => (window as any).fixture.pop[key].open(), key)
		await pop('default')
		await expectSnap(page, 'gc', { toolbar: 1 })
		expect((await snap(page, 'gb')).toolbar).toBe(0)
		await pop('a')
		await expectSnap(page, 'gc', { toolbar: 0 })
	})
})

// T6: per-grid toolbar state (was: any grid's disconnect closed the open toolbar)
const TWO_GRIDS = { otherRemoved: 1 }
