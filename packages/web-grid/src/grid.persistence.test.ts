// =============================================================================
// Persisted UI state (core createStateStore(), SPEC §12.17 / rulebook C-CA-17):
// storage-key + persist-column-widths / persist-column-order, the default
// localStorage store `km-state:web-grid:<key>`, the load / save callbacks
// (whole state), orphan pruning and the "wait for columns" load.
// =============================================================================

import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, mount, nextTask, resetPageState } from '@keenmate/web-components-core/testing'
import './index.js'
import { engineOf } from './modules/engine-registry.js'

const columns = () => [
	{ field: 'name', title: 'Name' },
	{ field: 'qty', title: 'Qty' }
]

let el: any
afterEach(() => { cleanup(); resetPageState() })

describe('web-grid persisted column state', () => {
	it('input rows: storage-key / persist-column-widths / persist-column-order', async () => {
		el = await mount('web-grid', { attrs: { 'storage-key': 'g1', 'persist-column-widths': '', 'persist-column-order': '' }, props: { columns: columns() } })
		await nextTask()
		expect(el.storageKey).toBe('g1')
		expect(el.shouldPersistColumnWidths).toBe(true)
		expect(el.shouldPersistColumnOrder).toBe(true)
		expect('gridName' in el).toBe(false)
	})

	it('setColumnWidths saves to localStorage km-state:web-grid:<key>; a new grid loads it', async () => {
		el = await mount('web-grid', { attrs: { 'storage-key': 'g2', 'persist-column-widths': '' }, props: { columns: columns() } })
		await nextTask()
		engineOf(el)!.setColumnWidths([{ field: 'name', width: '210px' }])
		await nextTask()
		const saved = JSON.parse(localStorage.getItem('km-state:web-grid:g2')!)
		expect(saved.columnWidths).toContainEqual({ field: 'name', width: '210px' })
		el.remove()
		el = await mount('web-grid', { attrs: { 'storage-key': 'g2', 'persist-column-widths': '' }, props: { columns: columns() } })
		await nextTask()
		expect(engineOf(el)!._columnWidths.get('name')).toBe('210px')
	})

	it('no storage-key: nothing is stored', async () => {
		el = await mount('web-grid', { attrs: { 'persist-column-widths': '' }, props: { columns: columns() } })
		await nextTask()
		engineOf(el)!.setColumnWidths([{ field: 'name', width: '210px' }])
		await nextTask()
		expect(localStorage.length).toBe(0)
	})

	it('callbacks replace localStorage: load gets { key }, save gets { key, state } = the WHOLE state', async () => {
		const loads: any[] = []
		const saves: any[] = []
		el = await mount('web-grid', { attrs: { 'storage-key': 'cb', 'persist-column-widths': '' }, props: {
			columns: columns(),
			loadStateCallback: (ctx: any) => { loads.push(ctx); return { columnWidths: [{ field: 'qty', width: '90px' }], columnOrder: [{ field: 'name', order: 1 }] } },
			saveStateCallback: (ctx: any) => { saves.push(ctx) },
		} })
		await nextTask()
		expect(loads[0].key).toBe('cb')
		expect(loads[0].element).toBe(el)
		expect(engineOf(el)!._columnWidths.get('qty')).toBe('90px')
		engineOf(el)!.setColumnWidths([{ field: 'name', width: '120px' }])
		await nextTask()
		const last = saves.at(-1)
		expect(last.key).toBe('cb')
		expect(last.state.columnOrder).toEqual([{ field: 'name', order: 1 }])  // kept: the whole state
		expect(last.state.columnWidths).toContainEqual({ field: 'name', width: '120px' })
		expect(localStorage.length).toBe(0)
	})

	it('orphaned entries are pruned and saved back; the load waits for columns', async () => {
		localStorage.setItem('km-state:web-grid:orph', JSON.stringify({ columnWidths: [{ field: 'name', width: '150px' }, { field: 'gone', width: '50px' }] }))
		el = await mount('web-grid', { attrs: { 'storage-key': 'orph', 'persist-column-widths': '' } })
		await nextTask()
		await nextTask()
		// no columns yet: nothing pruned
		expect(JSON.parse(localStorage.getItem('km-state:web-grid:orph')!).columnWidths).toHaveLength(2)
		el.columns = columns()
		await nextTask()
		expect(engineOf(el)!._columnWidths.get('name')).toBe('150px')
		expect(JSON.parse(localStorage.getItem('km-state:web-grid:orph')!).columnWidths).toEqual([{ field: 'name', width: '150px' }])
	})
})
