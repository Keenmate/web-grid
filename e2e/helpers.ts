/**
 * Shared e2e helpers (re-exported from ./fixtures). Only helpers used by
 * several specs live here; spec-specific helpers stay local.
 *
 * Grid-id convention: fixture pages with a single grid use `<web-grid id="grid">`,
 * so the grid id is optional everywhere — `cell(page, 0, 1)` targets `#grid`,
 * `cell(page, 'otherGrid', 0, 1)` a named grid.
 */
import { expect, getRecordedTimeline, clearRecordings } from '@keenmate/web-components-devkit/playwright'
import type { Locator, Page } from '@playwright/test'

// =============================================================================
// Locators
// =============================================================================

export function gridLocator(page: Page, id = 'grid'): Locator {
	return page.locator(`web-grid#${id}`)
}

/** Body cell by visual row index + column index (`.wg__cell[data-row][data-col]`). */
export function cell(page: Page, rowIndex: number, colIndex: number): Locator
export function cell(page: Page, gridId: string, rowIndex: number, colIndex: number): Locator
export function cell(page: Page, a: string | number, b: number, c?: number): Locator {
	const [id, row, col] = typeof a === 'string' ? [a, b, c as number] : ['grid', a, b]
	return gridLocator(page, id).locator(`.wg__cell[data-row="${row}"][data-col="${col}"]`)
}

/** Header cell by column field (`thead th.wg__header[data-field]`). */
export function header(page: Page, field: string): Locator
export function header(page: Page, gridId: string, field: string): Locator
export function header(page: Page, a: string, b?: string): Locator {
	const [id, field] = b === undefined ? ['grid', a] : [a, b]
	return gridLocator(page, id).locator(`thead th.wg__header[data-field="${field}"]`)
}

/** Event-log `<pre data-testid="<area>-log">` of a fixture page. */
export function logOf(page: Page, area: string): Locator {
	return page.getByTestId(`${area}-log`)
}

/** Lines of an event log (`type:detail` per line). */
export async function logLines(page: Page, area: string): Promise<string[]> {
	const txt = (await logOf(page, area).textContent()) ?? ''
	return txt.split('\n').filter(Boolean)
}

/** Wait until the grid has rendered at least one body row. */
export async function waitForRows(page: Page, gridId = 'grid'): Promise<void> {
	await expect(gridLocator(page, gridId).locator('tbody tr').first()).toBeVisible()
}

// =============================================================================
// Interactions
// =============================================================================

/**
 * Click a top-level context-menu item by (partial) label. The menu (core
 * `openMenu()`) lives in the grid's shadow root; the locator pierces it, and the
 * click is dispatched via JS — a menu flipped near the viewport edge can trip
 * Playwright's "outside of viewport" check.
 */
export async function clickMenuItem(page: Page, label: string): Promise<void> {
	const item = menuRoot(page).locator('.km-menu__item', { hasText: label }).first()
	await expect(item).toHaveCount(1)
	await item.evaluate((el: HTMLElement) => el.click())
}

/**
 * Hover a toolbar trigger (row/cell) so the floating row toolbar opens. The
 * toolbar listens for mouseenter (non-bubbling) + mousemove, which
 * `page.mouse.move` alone doesn't reliably deliver into shadow DOM.
 */
export async function openToolbarOn(page: Page, locator: Locator): Promise<void> {
	await locator.evaluate((el: Element) => el.scrollIntoView({ block: 'center' })) // core-adoption: allow — the test positions the page, not component code
	const box = await locator.boundingBox()
	if (!box) throw new Error('Could not get bounding box for toolbar trigger')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	const init = { cancelable: true, clientX: x, clientY: y, screenX: x, screenY: y, buttons: 0 }
	await locator.dispatchEvent('mouseenter', { ...init, bubbles: false })
	await locator.dispatchEvent('mousemove', { ...init, bubbles: true })
}

// =============================================================================
// Event log (fixtures that use test/event-log.js)
// =============================================================================

export type LoggedEvent = { type: string; via: 'event' | 'twin'; grid: string; detail: any }

const GRID_TARGET = /^<web-grid#(.+)>$/
const TWIN_CALL = /^(.+)\.on([A-Z]\w*)$/
const kebab = (pascal: string) => pascal.replace(/[A-Z]/g, (c, i) => (i ? '-' : '') + c.toLowerCase())

/**
 * Events and `on*` twin calls recorded by `installEventLog` (test/event-log.js), in the order they
 * happened, optionally of one type. Spec-side recorders (on the page) are left out.
 */
export async function eventsOf(page: Page, type?: string): Promise<LoggedEvent[]> {
	const logged: LoggedEvent[] = []
	for (const entry of await getRecordedTimeline(page)) {
		if (entry.kind === 'event') {
			const grid = entry.currentTarget.match(GRID_TARGET)?.[1]
			if (grid) logged.push({ type: entry.name, via: 'event', grid, detail: entry.detail })
		} else {
			const twin = entry.name.match(TWIN_CALL)
			if (twin) logged.push({ type: kebab(twin[2]), via: 'twin', grid: twin[1], detail: entry.args[0] })
		}
	}
	return type ? logged.filter((e) => e.type === type) : logged
}

/** Only the DOM-event copies (`via: 'event'`) of a type, optionally from one grid. */
export async function domEvents(page: Page, type: string, gridId?: string): Promise<any[]> {
	return (await eventsOf(page, type))
		.filter(e => e.via === 'event' && (!gridId || e.grid === gridId))
		.map(e => e.detail)
}

/** Reset the recorded events and calls (and the page's logs). */
export async function clearEvents(page: Page, _area?: string): Promise<void> {
	await clearRecordings(page)
}

/** Run `fn(grid)` in the page against `web-grid#<id>` and return its (serializable) result. */
export async function onGrid<R>(page: Page, fn: (el: any) => R, gridId = 'grid'): Promise<R> {
	return gridLocator(page, gridId).evaluate(fn as any) as Promise<R>
}

/** The inline editor (`input` / `textarea`) inside a cell. */
export function editorIn(target: Locator): Locator {
	return target.locator('input, textarea').first()
}

/**
 * Navigate-mode edit: click the cell, F2, replace the text, commit with `commitKey`
 * (Enter by default). Use only on text / number columns.
 */
export async function editCell(page: Page, target: Locator, value: string, commitKey = 'Enter'): Promise<void> {
	await target.click()
	await page.keyboard.press('F2')
	const ed = editorIn(target)
	await expect(ed).toBeVisible()
	await ed.fill(value)
	await page.keyboard.press(commitKey)
	await expect(ed).toHaveCount(0)
}

/**
 * Drag-select a cell range with mouse primitives — the cell-selection module
 * listens for mousemove / mouseup at document level, so page.mouse works without
 * shadow piercing. Intermediate steps keep the drag continuous.
 */
export async function dragSelect(page: Page, fromRow: number, fromCol: number, toRow: number, toCol: number, gridId = 'grid'): Promise<void> {
	const from = await cell(page, gridId, fromRow, fromCol).boundingBox()
	const to = await cell(page, gridId, toRow, toCol).boundingBox()
	if (!from || !to) throw new Error('Cell bounding box missing')
	const sx = from.x + from.width / 2
	const sy = from.y + from.height / 2
	const dx = to.x + to.width / 2
	const dy = to.y + to.height / 2
	await page.mouse.move(sx, sy)
	await page.mouse.down()
	await page.mouse.move((sx + dx) / 2, (sy + dy) / 2, { steps: 5 })
	await page.mouse.move(dx, dy, { steps: 5 })
	await page.mouse.up()
	// The grid moves focus into its shadow root after a double rAF — wait for it so
	// a following key press (Ctrl+C, Escape, range shortcut) reaches the grid.
	await expect.poll(() => gridLocator(page, gridId).evaluate(el => !!el.shadowRoot?.activeElement)).toBe(true)
}

/** Read the page's clipboard — copy.spec.ts installs an in-page stub (never the real system clipboard). */
export async function readClipboard(page: Page): Promise<string> {
	// Windows clipboards hand back CRLF line breaks — normalise to the grid's LF.
	return (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')
}

/** The top-level context menu (core `openMenu()`, in a grid's shadow root; `.km-menu` also matches submenus). */
export function menuRoot(page: Page): Locator {
	return page.locator('.km-menu:not(.km-menu--submenu)')
}

/**
 * Dispatch a real `contextmenu` MouseEvent at viewport point (x, y) on `target`. Playwright's
 * `locator.dispatchEvent('contextmenu', …)` builds a plain `Event` (it maps only the click / mouse*
 * types to `MouseEvent`), so `clientX` / `clientY` were `undefined` and a right-click menu opened
 * at a non-point.
 */
export async function dispatchContextMenu(target: Locator, x: number, y: number): Promise<void> {
	await target.evaluate((el, [cx, cy]) => {
		el.dispatchEvent(new MouseEvent('contextmenu', {
			bubbles: true, cancelable: true, composed: true, button: 2, buttons: 2,
			clientX: cx, clientY: cy, screenX: cx, screenY: cy, view: window
		}))
	}, [x, y] as const)
}

/**
 * Open a cell / header context menu: move the mouse there, then dispatch a full
 * `contextmenu` event (Playwright's right-click was flaky through shadow DOM).
 */
export async function openContextMenu(page: Page, target: Locator): Promise<void> {
	await target.scrollIntoViewIfNeeded()
	const box = await target.boundingBox()
	if (!box) throw new Error('No bounding box for contextmenu target')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	await dispatchContextMenu(target, x, y)
	await expect(menuRoot(page)).toBeVisible()
}
