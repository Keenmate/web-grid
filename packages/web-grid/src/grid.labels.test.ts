// =============================================================================
// The engine on its own (no element — GridLabelsResolver host-less): core
// createLabels(null, …, { tag: 'web-grid' }) — same chain and escaping as with the element.
// =============================================================================

import { describe, it, expect, afterEach } from 'vitest'
import { resetPageState } from '@keenmate/web-components-core/testing'
import { GridEngine } from './grid.js'

afterEach(() => resetPageState())

describe('GridEngine labels without a host', () => {
	it('instance labels → page-wide dictionary (web-grid.*) → English', () => {
		const r = new GridEngine()
		expect(r.labelText('menuItems.deleteRow')).toBe('Delete row')
		;(window as any).components.locale = { labels: { 'web-grid.menuItems.deleteRow': 'Smazat řádek' } }
		expect(r.labelText('menuItems.deleteRow')).toBe('Smazat řádek')
		r.labels = { 'menuItems.deleteRow': 'Pryč' }
		expect(r.labelText('menuItems.deleteRow')).toBe('Pryč')
	})

	it('html(): template markup kept, {ctx.*} params escaped; shouldEscapeLabels escapes all', () => {
		const r = new GridEngine()
		r.labels = { 'labels.pageInfo': '<b>{ctx.currentPage}</b>' }
		expect(r.labelHtml('labels.pageInfo', { ctx: { currentPage: '<i>2</i>' } })).toBe('<b>&lt;i&gt;2&lt;/i&gt;</b>')
		;(window as any).components.security = { shouldEscapeLabels: true }
		expect(r.labelHtml('labels.pageInfo', { ctx: { currentPage: 2 } })).toBe('&lt;b&gt;2&lt;/b&gt;')
	})

	it('ctx.labels (labelsView) passes core { fallback } through to text() / html()', () => {
		const r = new GridEngine()
		const view = r.labelsView as unknown as { text(k: string, p?: object, o?: object): string; html(k: string, p?: object, o?: object): string }
		// a key with no built-in entry: the fallback stands in for the default (was: the key itself)
		expect(view.text('commands.myThing', { ctx: { n: 3 } }, { fallback: 'Do {ctx.n}' })).toBe('Do 3')
		expect(view.html('commands.myThing', { ctx: { n: '<i>' } }, { fallback: '<b>{ctx.n}</b>' })).toBe('<b>&lt;i&gt;</b>')
		// instance labels still win over the fallback
		r.labels = { 'menuItems.deleteRow': 'Pryč' } as never
		expect(view.text('menuItems.deleteRow', undefined, { fallback: 'X' })).toBe('Pryč')
	})
})
