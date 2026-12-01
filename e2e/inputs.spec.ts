import { test, expect, type Page, loadFixture, attachEventRecorder, getRecordedEvents } from './fixtures'

/**
 * Inputs go through core's property path (no grid-side proxies):
 *   - `preset` is a preset via core `getBatchValuesCallback` — it also sets the
 *     editing flags + cellSelectionMode in the same batch; inputs set explicitly
 *     in that batch win, whatever the order
 *   - property reads are synchronous; engine-derived getters / methods /
 *     `el.controller` flush pending writes, so derived state is current right
 *     after a write (the private engine is fed on the flush; specs read it through the
 *     test-only `window.fixture.wgEngineOf(el)` from test/engine-handle.js)
 *   - invalid property values are rejected (warned, previous value kept)
 *   - UI-driven input changes (page-size selector) update the element property
 *
 * Fixture: test/inputs.html (module only) — grids are created on the fly.
 */

const PAGE = 'inputs'

const ITEMS = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
const COLUMNS = [{ field: 'id', title: 'ID' }, { field: 'name', title: 'Name' }]

/** Create a fresh `<web-grid id="t">` from markup in a host div. */
async function mount(page: Page, attrs: string): Promise<void> {
	await page.evaluate(({ attrs, items, columns }) => {
		document.getElementById('t-host')?.remove()
		const host = document.createElement('div')
		host.id = 't-host'
		host.innerHTML = `<web-grid id="t" ${attrs}></web-grid>`
		const el = host.firstElementChild as any
		el.columns = columns
		el.items = items
		document.body.appendChild(host)
	}, { attrs, items: ITEMS, columns: COLUMNS })
}

const read = <R>(page: Page, fn: (el: any) => R) =>
	page.evaluate(`(${fn.toString()})(document.getElementById('t'))`) as Promise<R>

/** Record the mounted grid's input-rejected events, keeping `detail[key]` of each. */
async function recordRejections(page: Page, key: 'configKey' | 'value'): Promise<void> {
	const mapDetail = key === 'configKey' ? (detail: any) => detail.configKey : (detail: any) => detail.value
	await attachEventRecorder(page.locator('web-grid#t'), ['input-rejected'], { mapDetail })
}
const rejections = async (page: Page) => (await getRecordedEvents(page, 'input-rejected')).map((e) => e.detail)

test.beforeEach(async ({ page }) => {
	await loadFixture(page, PAGE)
	await page.waitForFunction(() => !!customElements.get('web-grid'))
})

test.describe('preset (core getBatchValuesCallback)', () => {
	test('markup: an explicit attribute wins over the preset, the rest of the preset applies', async ({ page }) => {
		await mount(page, 'preset="input-matrix" edit-trigger="click"')
		expect(await read(page, el => [el.editTrigger, el.isEditingEnabled, el.cellSelectionMode, el.openTrigger]))
			.toEqual(['click', true, 'shift', 'focus'])
		expect(await read(page, el => [(window as any).fixture.wgEngineOf(el).editTrigger, (window as any).fixture.wgEngineOf(el).cellSelectionMode])).toEqual(['click', 'shift'])
	})

	test('markup: the same result with the attributes in reverse order', async ({ page }) => {
		await mount(page, 'edit-trigger="click" preset="input-matrix"')
		expect(await read(page, el => [el.editTrigger, el.isEditingEnabled, el.cellSelectionMode]))
			.toEqual(['click', true, 'shift'])
		expect(await read(page, el => [(window as any).fixture.wgEngineOf(el).editTrigger, (window as any).fixture.wgEngineOf(el).cellSelectionMode])).toEqual(['click', 'shift'])
	})

	test('property: the preset is readable synchronously, on the element and the engine', async ({ page }) => {
		await mount(page, '')
		expect(await read(page, el => {
			el.preset = 'input-matrix'
			const sync = [el.editTrigger, el.cellSelectionMode]
			el.flush() // the engine (internal) is fed on the flush
			return [...sync, (window as any).fixture.wgEngineOf(el).editTrigger, (window as any).fixture.wgEngineOf(el).cellSelectionMode]
		})).toEqual(['always', 'shift', 'always', 'shift'])
	})

	test('property: an explicit write in the same tick wins, whatever the order', async ({ page }) => {
		await mount(page, '')
		expect(await read(page, el => {
			el.editTrigger = 'click'
			el.preset = 'excel'
			el.flush()
			return [el.editTrigger, (window as any).fixture.wgEngineOf(el).editTrigger, (window as any).fixture.wgEngineOf(el).isEditingEnabled]
		})).toEqual(['click', 'click', true])
	})

	test('across ticks the last write wins', async ({ page }) => {
		await mount(page, 'edit-trigger="click"')
		expect(await read(page, el => {
			el.preset = 'excel'
			el.flush()
			return [el.editTrigger, (window as any).fixture.wgEngineOf(el).editTrigger]
		})).toEqual(['navigate', 'navigate'])
	})
})

test.describe('property path', () => {
	test('engine-derived state is current right after a write', async ({ page }) => {
		await mount(page, 'enable-paging page-size="10"')
		expect(await read(page, el => {
			el.pageSize = 25
			return [el.totalPages, el.displayItems.length]
		})).toEqual([4, 25])
	})

	test('an invalid value is rejected and the previous value kept', async ({ page }) => {
		await mount(page, 'enable-paging')
		const warnings: string[] = []
		page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()) })
		expect(await read(page, el => {
			el.pageSize = 34
			el.pageSize = null
			el.pageSize = 0
			el.preset = 'bogus'
			return [el.pageSize, el.totalPages, (window as any).fixture.wgEngineOf(el).pageSize, el.preset]
		})).toEqual([34, 3, 34, 'excel'])
		expect(warnings.filter(w => w.includes('rejected invalid value'))).toHaveLength(3)
	})

	test('the page-size selector updates the element property', async ({ page }) => {
		await mount(page, 'enable-paging page-size="10"')
		const select = page.locator('web-grid#t .wg__pagination-select')
		await select.selectOption('25')
		expect(await read(page, el => [el.pageSize, (window as any).fixture.wgEngineOf(el).pageSize, el.totalPages])).toEqual([25, 25, 4])
	})
})

// =============================================================================
// Table-driven: every input in GridElement.inputs (attribute → property →
// removal → default, and property writes). Samples are derived from the input's
// default / converter so new inputs are covered automatically.
// =============================================================================

test.describe('every input (table-driven)', () => {
	test('attribute → property, removal → default, property write → read-back', async ({ page }) => {
		await mount(page, '')
		const results = await page.evaluate(() => {
			const SPECIAL: Record<string, [string, unknown]> = {
				isPaginationShown: ['auto', 'auto'],
				paginationLayout: ['previous|next', 'previous|next'],
				paginationPosition: ['top-left', 'top-left'],
				scrollMaxHeight: ['300px', '300px'],
				columnMinWidth: ['50px', '50px'],
				summaryPosition: ['top-left', 'top-left'],
				cellToolbarOffset: ['0.5', 0.5],
				editButtonIcon: ['<b>E</b>', '<b>E</b>'],
				newRowIndicator: ['*', '*'],
				treeExpandedGlyph: ['-', '-'],
				treeCollapsedGlyph: ['+', '+'],
				labels: ['{"messages.noData":"Nic"}', { 'messages.noData': 'Nic' }],
				icons: ['{"delete":"fa-solid fa-trash"}', { delete: 'fa-solid fa-trash' }],
				customStyles: ['.wg { outline: 1px solid red; }', '.wg { outline: 1px solid red; }'],
				locale: ['de', 'de'],
				storageKey: ['inputs-spec', 'inputs-spec'],
				overlayGroup: ['grp', 'grp'],
				// true / false / "auto" (property null); default false — the opt-in value
				isVirtualScrollEnabled: ['auto', null],
				idMember: ['key', 'key'],
				pathMember: ['path', 'path'],
				levelMember: ['level', 'level'],
				parentPathMember: ['parent', 'parent'],
				treePathSeparator: ['/', '/'],
				expandLevel: ['2', 2],
				isRowEditable: ['false', false],
				toolbarBtnMinWidth: ['40px', '40px']
			}
			const sample = (d: any): [string, unknown] | null => {
				if (SPECIAL[d.configKey]) return SPECIAL[d.configKey]
				const values = d.converter.values as string[] | undefined
				if (values) {
					const v = values.find(x => x !== d.default)!
					return [v, v]
				}
				if (typeof d.default === 'boolean') return d.default ? ['false', false] : ['', true]
				if (typeof d.default === 'number') return [String(d.default + 3), d.default + 3]
				return null
			}
			const el = document.getElementById('t') as any
			const out: any[] = []
			// Property-only inputs (no attribute, e.g. renderLoadingCallback) are covered by their own specs
			for (const d of (customElements.get('web-grid') as any).inputs.filter((d: any) => d.attribute)) {
				const s = sample(d)
				if (!s) { out.push({ key: d.configKey, skipped: true }); continue }
				const [raw, parsed] = s
				el.setAttribute(d.attribute, raw)
				el.flush()
				const afterAttr = el[d.configKey]
				el.removeAttribute(d.attribute)
				el.flush()
				const afterRemove = el[d.configKey]
				el[d.configKey] = parsed
				el.flush()
				const afterProp = el[d.configKey]
				el[d.configKey] = d.default
				el.flush()
				out.push({ key: d.configKey, parsed, afterAttr, def: d.default, afterRemove, afterProp })
			}
			return out
		})
		expect(results.filter((r: any) => r.skipped)).toEqual([])
		for (const r of results) {
			expect.soft(r.afterAttr, `${r.key}: attribute → property`).toEqual(r.parsed)
			// nullable text inputs (default undefined) come back as null after removal —
			// both mean "unset", so compare them loosely
			expect.soft(r.afterRemove ?? undefined, `${r.key}: removal → default`).toEqual(r.def ?? undefined)
			expect.soft(r.afterProp, `${r.key}: property write → read-back`).toEqual(r.parsed)
		}
		expect(results.length).toBeGreaterThan(55)
	})

	test('enable-virtual-scroll: default false, "auto" → null, junk refused (previous value kept)', async ({ page }) => {
		await mount(page, '')
		await recordRejections(page, 'value')
		expect(await read(page, el => {
			const def = (customElements.get('web-grid') as any).inputs.find((d: any) => d.configKey === 'isVirtualScrollEnabled').default
			const out: unknown[] = [def, el.isVirtualScrollEnabled]
			el.setAttribute('enable-virtual-scroll', 'true'); el.flush(); out.push(el.isVirtualScrollEnabled)
			el.setAttribute('enable-virtual-scroll', 'auto'); el.flush(); out.push(el.isVirtualScrollEnabled)
			el.setAttribute('enable-virtual-scroll', 'maybe'); el.flush(); out.push(el.isVirtualScrollEnabled)
			el.isVirtualScrollEnabled = 'auto'; el.flush(); out.push(el.isVirtualScrollEnabled)
			el.removeAttribute('enable-virtual-scroll'); el.flush(); out.push(el.isVirtualScrollEnabled)
			return out
		})).toEqual([false, false, true, null, null, null, false])
		expect(await rejections(page)).toEqual(['maybe', 'auto'])
	})

	test('every enum input rejects an unknown attribute value (previous value kept)', async ({ page }) => {
		await mount(page, '')
		const results = await page.evaluate(() => {
			const el = document.getElementById('t') as any
			return (customElements.get('web-grid') as any).inputs
				.filter((d: any) => d.converter.values)
				.map((d: any) => {
					// the previous value, not the row default: removing `preset` (an earlier row)
					// re-applies the default preset's values (openTrigger 'typing', …)
					const before = el[d.configKey]
					el.setAttribute(d.attribute, 'definitely-not-valid')
					el.flush()
					const v = el[d.configKey]
					el.removeAttribute(d.attribute)
					el.flush()
					return { key: d.configKey, v, before }
				})
		})
		for (const r of results) expect.soft(r.v, `${r.key}: invalid attribute`).toEqual(r.before)
	})
})

test.describe('readonly / disabled (C5)', () => {
	test('readonly: nothing is editable, the grid stays focusable', async ({ page }) => {
		await mount(page, 'enable-editing')
		expect(await read(page, el => el.canEditCell(0, 'name'))).toBe(true)
		await page.evaluate(() => { (document.getElementById('t') as any).setAttribute('readonly', '') })
		expect(await read(page, el => [el.isReadonly, el.canEditCell(0, 'name')])).toEqual([true, false])
		const cell = page.locator('web-grid#t .wg__cell[data-row="0"][data-col="1"]')
		await cell.click()
		await expect(cell).toHaveClass(/wg__cell--focused/)
		await page.keyboard.press('F2')
		await expect(cell.locator('input')).toHaveCount(0)
		await page.evaluate(() => { (document.getElementById('t') as any).removeAttribute('readonly') })
		expect(await read(page, el => [el.isReadonly, el.canEditCell(0, 'name')])).toEqual([false, true])
	})

	test('disabled: the container is inert and dimmed; removing it restores interaction', async ({ page }) => {
		await mount(page, 'disabled')
		const container = page.locator('web-grid#t .wg')
		await expect(container).toHaveAttribute('inert', '')
		await expect(container).toHaveClass(/wg--disabled/)
		await page.evaluate(() => { (document.getElementById('t') as any).isDisabled = false })
		await expect(container).not.toHaveAttribute('inert', '')
		await expect(container).not.toHaveClass(/wg--disabled/)
	})
})

test.describe('readonly / disabled — native presence rule, reflected (core SPEC §6.4)', () => {
	test('readonly="false" / disabled="false" still count (presence); the properties reflect', async ({ page }) => {
		await mount(page, 'readonly="false" disabled="false"')
		expect(await read(page, el => [el.isReadonly, el.isDisabled])).toEqual([true, true])
		expect(await read(page, el => {
			el.isReadonly = false
			el.isDisabled = false
			return [el.hasAttribute('readonly'), el.hasAttribute('disabled')]
		})).toEqual([false, false])
		expect(await read(page, el => {
			el.isReadonly = true
			el.isDisabled = true
			return [el.getAttribute('readonly'), el.getAttribute('disabled')]
		})).toEqual(['', ''])
	})

	test('the read-only preset reflects readonly; excel removes it', async ({ page }) => {
		await mount(page, 'preset="read-only"')
		expect(await read(page, el => [el.isReadonly, el.hasAttribute('readonly')])).toEqual([true, true])
		expect(await read(page, el => { el.preset = 'excel'; el.flush(); return [el.isReadonly, el.hasAttribute('readonly')] }))
			.toEqual([false, false])
	})
})

test.describe('validated inputs (core rejection, previous value kept)', () => {
	test('pagination / summary positions and the pager layout accept only their parts', async ({ page }) => {
		await mount(page, 'enable-paging pagination-position="top-right | bottom-left" summary-position="bottom-right"')
		expect(await read(page, el => [el.paginationPosition, el.summaryPosition])).toEqual(['top-right|bottom-left', 'bottom-right'])
		await recordRejections(page, 'configKey')
		const kept = await read(page, el => {
			el.setAttribute('pagination-position', 'middle')
			el.paginationLayout = 'previous|bogus'
			el.summaryPosition = 'top-left|'
			el.flush()
			return [el.paginationPosition, el.paginationLayout, el.summaryPosition]
		})
		expect(await rejections(page)).toEqual(['paginationPosition', 'paginationLayout', 'summaryPosition'])
		expect(kept).toEqual(['top-right|bottom-left', 'page-size|previous|page-info|next', 'bottom-right'])
		expect(await read(page, el => { el.summaryPosition = null; el.paginationLayout = 'first|previous|page-info|next|last'; return [el.summaryPosition, el.paginationLayout] }))
			.toEqual([null, 'first|previous|page-info|next|last'])
	})

	test('CSS lengths: a number means pixels, an invalid length is refused', async ({ page }) => {
		await mount(page, 'scrollable column-min-width="80"')
		expect(await read(page, el => [el.columnMinWidth, (window as any).fixture.wgEngineOf(el).columnMinWidth])).toEqual(['80px', '80px'])
		await recordRejections(page, 'configKey')
		const r = await read(page, el => {
			el.scrollMaxHeight = 240
			el.columnMinWidth = 'wide'
			el.scrollMaxHeight = 'tall'
			el.flush()
			return [el.scrollMaxHeight, el.columnMinWidth]
		})
		expect(await rejections(page)).toEqual(['columnMinWidth', 'scrollMaxHeight'])
		expect(r).toEqual(['240px', '80px'])
		// the grid renders on the next microtask
		await expect.poll(() => read(page, el => el.shadowRoot.querySelector('.wg').style.getPropertyValue('--wg-scroll-max-height'))).toBe('240px')
	})

	test('cellToolbarOffset: a number or a CSS length; anything else is refused', async ({ page }) => {
		await mount(page, 'cell-toolbar-offset="2rem"')
		expect(await read(page, el => el.cellToolbarOffset)).toBe('2rem')
		expect(await read(page, el => {
			let rejected = 0
			el.addEventListener('input-rejected', () => { rejected++ })
			el.cellToolbarOffset = 'far'
			el.setAttribute('cell-toolbar-offset', 'nope')
			el.cellToolbarOffset = 0.5
			return [rejected, el.cellToolbarOffset]
		})).toEqual([2, 0.5])
	})

	test('show-pagination: a boolean or "auto" on the property path', async ({ page }) => {
		await mount(page, 'enable-paging show-pagination="auto"')
		expect(await read(page, el => {
			let rejected = 0
			el.addEventListener('input-rejected', () => { rejected++ })
			el.isPaginationShown = 'sometimes'
			const kept = el.isPaginationShown
			el.isPaginationShown = false
			return [rejected, kept, el.isPaginationShown]
		})).toEqual([1, 'auto', false])
	})
})

test.describe('typed input properties (C-CA-16): no dead class accessors', () => {
	test('no input-table warning on construction; every input is an own accessor', async ({ page }) => {
		const warnings: string[] = []
		page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()) })
		await mount(page, '')
		const own = await read(page, el => (customElements.get('web-grid') as any).inputs
			.filter((d: any) => !Object.getOwnPropertyDescriptor(el, d.configKey)?.get).map((d: any) => d.configKey))
		expect(own).toEqual([])
		expect(warnings.filter(w => w.includes('invalid input table'))).toEqual([])
	})
})

test.describe('defer / release / ready (core)', () => {
	test('defer holds the first render until release(); then ready fires once', async ({ page }) => {
		await mount(page, 'defer')
		expect(await read(page, el => [el.isReady, !!el.shadowRoot.querySelector('.wg__table'), el.hasAttribute('ready')]))
			.toEqual([false, false, false])
		const result = await read(page, async el => {
			let readyCount = 0
			el.addEventListener('ready', () => { readyCount++ })
			el.items = el.items.slice(0, 5)
			el.release()
			// core announces ready on the microtask after the build
			const before = [readyCount, el.isReady]
			await el.whenReady()
			return [...before, readyCount, el.isReady, el.shadowRoot.querySelectorAll('tbody tr').length, el.hasAttribute('ready')]
		})
		expect(result).toEqual([0, false, 1, true, 5, true])
	})
})

test.describe('row identity / tree members + callbacks as input rows (rc25)', () => {
	test('attributes set the moved scalars; the property path reads back the same values', async ({ page }) => {
		await mount(page, 'id-member="key" path-member="path" tree-path-separator="/" expand-level="1" toolbar-btn-min-width="40" row-editable="false"')
		expect(await read(page, el => [el.idMember, el.pathMember, el.treePathSeparator, el.expandLevel, el.toolbarBtnMinWidth, el.isRowEditable]))
			.toEqual(['key', 'path', '/', 1, '40px', false])
		expect(await read(page, el => [(window as any).fixture.wgEngineOf(el).idMember, (window as any).fixture.wgEngineOf(el).pathMember, (window as any).fixture.wgEngineOf(el).treePathSeparator, (window as any).fixture.wgEngineOf(el).expandLevel, (window as any).fixture.wgEngineOf(el).toolbarBtnMinWidth, (window as any).fixture.wgEngineOf(el).isRowEditable]))
			.toEqual(['key', 'path', '/', 1, '40px', false])
		// property path unchanged: '' = none (read back null), null clears, defaults as before
		expect(await read(page, el => { el.idMember = ''; el.pathMember = ''; el.flush(); return [el.idMember, el.pathMember, (window as any).fixture.wgEngineOf(el).idMember] }))
			.toEqual([null, null, null])
		await mount(page, '')
		expect(await read(page, el => [el.idMember, el.pathMember, el.expandLevel, el.isRowEditable, el.getIdCallback]))
			.toEqual(['id', null, null, null, undefined])
	})

	test('an invalid value warns, fires input-rejected and keeps the previous value', async ({ page }) => {
		const warnings: string[] = []
		page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()) })
		await mount(page, 'expand-level="2"')
		await recordRejections(page, 'configKey')
		const r = await read(page, el => {
			el.setAttribute('expand-level', 'deep')
			el.expandLevel = -1
			el.toolbarBtnMinWidth = 'wide'
			el.beforeActionCallback = 'not a function'
			el.flush()
			return [el.expandLevel, (window as any).fixture.wgEngineOf(el).expandLevel, el.toolbarBtnMinWidth, el.beforeActionCallback]
		})
		expect(await rejections(page)).toEqual(['expandLevel', 'expandLevel', 'toolbarBtnMinWidth', 'beforeActionCallback'])
		expect(r).toEqual([2, 2, undefined, undefined])
		expect(warnings.some(w => w.includes('expandLevel') || w.includes('expand-level'))).toBe(true)
	})

	test('a callback set as a property still works and reads back', async ({ page }) => {
		await mount(page, '')
		expect(await read(page, el => {
			const fn = (ctx: any) => ctx.row.id === 1 ? 'is-first' : null
			el.getRowClassCallback = fn
			return el.getRowClassCallback === fn
		})).toBe(true)
		await expect.poll(() => read(page, el => el.shadowRoot.querySelector('tbody tr')?.classList.contains('is-first'))).toBe(true)
		expect(await read(page, el => { el.getRowClassCallback = null; return el.getRowClassCallback })).toBe(null)
		await expect.poll(() => read(page, el => el.shadowRoot.querySelector('tbody tr')?.classList.contains('is-first'))).toBe(false)
	})
})
