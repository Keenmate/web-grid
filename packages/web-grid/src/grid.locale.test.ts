// =============================================================================
// The `locale` input (rulebook C-CA-38): BCP-47 locale for the numbers in labels
// (`{ctx.count}` items, page info, …) and the date picker's month / weekday names;
// unset = the page-wide `window.components.locale`, else the browser.
// =============================================================================

import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, mount, resetPageState, stubClipboard } from '@keenmate/web-components-core/testing'
import './index.js'
import { renderNumberEditor } from './modules/editing/renderers.js'
import { engineOf } from './modules/engine-registry.js'
import { GRID_ENGINE } from './modules/grid-context.js'

const items = Array.from({ length: 1234 }, (_, i) => ({ id: i, name: `Row ${i}` }))
const columns = [{ field: 'name', title: 'Name' }]

let el: any
afterEach(() => { cleanup(); resetPageState() })

const mountPaged = async (attrs: Record<string, string> = {}) =>
	(el = await mount('web-grid', { attrs: { 'enable-paging': true, ...attrs }, props: { columns, items } }))

const countText = () => el.shadowRoot.querySelector('.wg__pagination-count')?.textContent?.trim()

describe('web-grid locale input', () => {
	it('input row: attribute `locale`, nullable text, unset by default', async () => {
		await mountPaged()
		expect(el.locale).toBeNull()
		el.setAttribute('locale', 'cs')
		await el.whenSettled()
		expect(el.locale).toBe('cs')
	})

	it('locale="de" formats the numbers in labels (1234 → 1.234)', async () => {
		await mountPaged({ locale: 'de' })
		expect(countText()).toBe('Items: 1.234')
		expect(engineOf(el)!.labelText('errors.numberMax', { ctx: { value: 5000, min: null, max: 5000 } })).toBe('Must be at most 5.000')
	})

	it('a locale change re-renders the pager (update path)', async () => {
		await mountPaged({ locale: 'en' })
		expect(countText()).toBe('Items: 1,234')
		el.locale = 'de'
		await el.whenSettled()
		expect(countText()).toBe('Items: 1.234')
	})

	it('unset follows window.components.locale.locale; the instance wins', async () => {
		;(window as any).components.locale = { locale: 'de' }
		await mountPaged()
		expect(countText()).toBe('Items: 1.234')
		el.locale = 'en'
		await el.whenSettled()
		expect(countText()).toBe('Items: 1,234')
	})

	it("'auto' = unset (core resolveLocale)", async () => {
		;(window as any).components.locale = { locale: 'de' }
		await mountPaged({ locale: 'auto' })
		expect(countText()).toBe('Items: 1.234')
	})

	it('pager labels read the spot context ({ctx.*}); translateCallback gets it as params.ctx', async () => {
		const seen: any[] = []
		el = await mount('web-grid', {
			attrs: { 'enable-paging': true, 'page-size': '10' },
			props: {
				columns,
				items,
				labels: { 'labels.pageInfo': '{ctx.currentPage}/{ctx.totalPages} ({ctx.pageSize})' },
				translateCallback: ({ key, params }: any) => {
					if (key !== 'web-grid.labels.itemCount') return null
					seen.push(params.ctx)
					return `n=${params.ctx.count}`
				},
			},
		})
		expect(el.shadowRoot.querySelector('.wg__pagination-info')?.textContent?.replace(/\s+/g, ' ').trim()).toContain('1/124 (10)')
		expect(countText()).toBe('n=1234')
		expect(seen.at(-1)).toMatchObject({ currentPage: 1, totalPages: 124, totalItems: 1234, pageSize: 10, count: 1234 })
	})
})

// =============================================================================
// Number columns follow the locale, Excel-style (2026-11-21): display with the
// locale's separators + grouping (`decimalPlaces` digits), the editor opens with
// the locale decimal separator and no grouping, typed / pasted text parses with
// the locale, copy = the displayed text. The stored value stays a number.
// =============================================================================

describe('web-grid number columns by locale', () => {
	const NBSP = ' '
	const numberColumns = [{ field: 'amount', title: 'Amount', editor: 'number', editorOptions: { decimalPlaces: 2 } }]

	async function mountNumbers(attrs: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
		el = await mount('web-grid', { attrs, props: { columns: [{ ...numberColumns[0], ...extra }], items: [{ id: 1, amount: 1234.5 }] } })
		return el
	}
	const cellText = () => el.shadowRoot.querySelector('td[data-field="amount"]')?.textContent?.trim()
	/** The draft-aware value (a commit lands in the row's draft, `el.items` stays untouched). */
	const amount = () => engineOf(el)!.getCellRawValue(engineOf(el)!.displayItems[0], 0, 'amount')
	const copyText = () => engineOf(el)!.clipboardCellText(engineOf(el)!.displayItems[0], 0, engineOf(el)!.columns[0])
	const editorText = async () => {
		const box = document.createElement('div')
		box.innerHTML = renderNumberEditor({ [GRID_ENGINE]: engineOf(el) } as any, 0, 'amount', el.items[0].amount, engineOf(el)!.columns[0])
		return (box.querySelector('input') as HTMLInputElement).value
	}

	it.each([
		['en-US', '1,234.50', '1234.50'],
		['de', '1.234,50', '1234,50'],
		['cs', `1${NBSP}234,50`, '1234,50'],
	])('%s: display %s, copy = display, editor opens with %s', async (locale, display, editor) => {
		await mountNumbers({ locale })
		expect(cellText()).toBe(display)
		expect(copyText()).toBe(display)
		expect(await editorText()).toBe(editor)
	})

	it.each([
		['en-US', '9,876.5'],
		['de', '9.876,5'],
		['cs', '9 876,5'],
	])('%s: typed text commits as a number (%s → 9876.5)', async (locale, typed) => {
		await mountNumbers({ locale })
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', typed)
		await el.whenSettled()
		expect(amount()).toBe(9876.5)
	})

	it('invalid text stays strict (12abc → invalid, kept as typed)', async () => {
		await mountNumbers({ locale: 'de' })
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', '12abc')
		await el.whenSettled()
		expect(engineOf(el)!.isCellInvalid(0, 'amount')).toBe(true)
		expect(el.items[0].amount).toBe(1234.5)
	})

	it('no decimalPlaces: the value as-is (no rounding to 3 digits)', async () => {
		await mountNumbers({ locale: 'de' }, { editorOptions: {} })
		el.items = [{ id: 1, amount: 1234.56789 }]
		await el.whenSettled()
		expect(cellText()).toBe('1.234,56789')
	})

	it('a locale change and a page-wide locale change re-render the cells', async () => {
		await mountNumbers()
		expect(cellText()).toBe('1,234.50')
		el.locale = 'de'
		await el.whenSettled()
		expect(cellText()).toBe('1.234,50')
		el.locale = null
		;(window as any).components.locale = { locale: 'cs' }
		await el.whenSettled()
		expect(cellText()).toBe(`1${NBSP}234,50`)
	})

	it('page-wide decimalSeparator / thousandsSeparator override the locale', async () => {
		;(window as any).components.locale = { decimalSeparator: ',', thousandsSeparator: "'" }
		await mountNumbers({ locale: 'en-US' })
		expect(cellText()).toBe("1'234,50")
		expect(await editorText()).toBe('1234,50')
	})

	it('getDisplayValueCallback still wins over the locale display', async () => {
		await mountNumbers({ locale: 'de' }, { getDisplayValueCallback: ({ value }: any) => `${value} EUR` })
		expect(cellText()).toBe('1234.5 EUR')
	})

	it("'1.5' typed in a de grid is an invalid number (never a silent 15)", async () => {
		await mountNumbers({ locale: 'de' })
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', '1.5')
		await el.whenSettled()
		expect(engineOf(el)!.isCellInvalid(0, 'amount')).toBe(true)
		expect(el.items[0].amount).toBe(1234.5)
	})

	it('parseNumberCallback: the element wins over the page-wide one; undefined = the next rule', async () => {
		const seen: any[] = []
		;(window as any).components.locale = { parseNumberCallback: () => 2 }
		await mountNumbers({ locale: 'de' })
		el.parseNumberCallback = (ctx: any) => { seen.push(ctx); return ctx.text === 'seven' ? 7 : undefined }
		await el.whenSettled()
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', 'seven')
		await el.whenSettled()
		expect(amount()).toBe(7)
		expect(seen[0]).toMatchObject({ text: 'seven', locale: 'de', decimalSeparator: ',' })
		// The element's callback answers undefined → the page-wide one decides
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', 'other')
		await el.whenSettled()
		expect(amount()).toBe(2)
		// Pasted text goes through the same chain
		expect(engineOf(el)!.numberParseOptions.source).toBe(el)
	})

	it('parseNumberCallback returning null marks the cell invalid', async () => {
		await mountNumbers({ locale: 'en-US' })
		el.parseNumberCallback = () => null
		await el.whenSettled()
		engineOf(el)!.startEdit(0, 'amount')
		await engineOf(el)!.commitEdit(0, 'amount', '5')
		await el.whenSettled()
		expect(engineOf(el)!.isCellInvalid(0, 'amount')).toBe(true)
	})

	it('copy = what the cell shows: getDisplayValueCallback text, single-cell and range copy', async () => {
		const clipboard = stubClipboard()
		await mountNumbers({ locale: 'de' }, { getDisplayValueCallback: ({ value }: any) => `${value} EUR` })
		expect(copyText()).toBe('1234.5 EUR')
		engineOf(el)!.selectCellRange({ startRowIndex: 0, startColIndex: 0, endRowIndex: 0, endColIndex: 0 })
		expect(await engineOf(el)!.copyCellSelectionToClipboard()).toBe(true)
		expect(clipboard.writes.at(-1)).toBe('1234.5 EUR')
	})

	it('getCopyValueCallback wins over the display text, in range copy too', async () => {
		const clipboard = stubClipboard()
		await mountNumbers({ locale: 'de' }, { getDisplayValueCallback: () => 'shown', getCopyValueCallback: ({ value }: any) => `raw:${value}` })
		expect(copyText()).toBe('raw:1234.5')
		engineOf(el)!.selectCellRange({ startRowIndex: 0, startColIndex: 0, endRowIndex: 0, endColIndex: 0 })
		await engineOf(el)!.copyCellSelectionToClipboard()
		expect(clipboard.writes.at(-1)).toBe('raw:1234.5')
	})
})

// Text sort through core getCollator (G33): the grid's `locale` (unset = page-wide → browser), numeric.
describe('web-grid text sort (core getCollator)', () => {
	const sortedNames = async (attrs: Record<string, string>, names: string[]) => {
		el = await mount('web-grid', { attrs, props: { columns, items: names.map((name, id) => ({ id, name })) } })
		const engine = engineOf(el)!
		engine.sort = [{ column: 'name', direction: 'asc' }]
		return (engine.sortedItems as Array<{ name: string }>).map(r => r.name)
	}

	it('Czech: "ch" sorts after "h"', async () => {
		expect(await sortedNames({ locale: 'cs-CZ' }, ['chata', 'hrad', 'auto'])).toEqual(['auto', 'hrad', 'chata'])
	})

	it('English: "ch" stays among the c words', async () => {
		expect(await sortedNames({ locale: 'en-US' }, ['chata', 'hrad', 'auto'])).toEqual(['auto', 'chata', 'hrad'])
	})

	it('numeric: "item 2" before "item 10"', async () => {
		expect(await sortedNames({ locale: 'en-US' }, ['item 10', 'item 2', 'item 1'])).toEqual(['item 1', 'item 2', 'item 10'])
	})

	it('unset locale follows the page-wide window.components.locale', async () => {
		;(window as any).components.locale = { locale: 'cs-CZ' }
		expect(await sortedNames({}, ['chata', 'hrad'])).toEqual(['hrad', 'chata'])
	})
})
