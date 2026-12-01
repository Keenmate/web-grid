import { test, expect, gridLocator, cell, readClipboard, loadFixture, attachClipboardRecorder, expectUnchanged } from './fixtures'

/**
 * Core helpers the grid goes through (core-adoption pass, core 1.0.0-rc25): what the grid gets
 * from them that it didn't have before.
 *
 * The clipboard is an in-page stub (never the developer's real system clipboard).
 */

test.describe('copyText fallback (test/copy.html)', () => {
	test.beforeEach(async ({ page }) => {
		await attachClipboardRecorder(page)
		await loadFixture(page, 'copy')
		// The Clipboard API refuses; the recorder's execCommand('copy') fallback still records.
		await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')) })
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
	})

	test('a refused Clipboard API falls back to execCommand — Ctrl+C still copies', async ({ page }) => {
		await cell(page, 0, 1).click()
		await page.keyboard.press('Control+c')
		await expect.poll(() => readClipboard(page)).toBe('Apple')
	})

	// Core gap (reported for core rc25): copyText's textarea fallback puts focus back on
	// document.activeElement — the grid host — not on the focused cell inside its shadow root.
	test.fixme('after the fallback copy the focused cell keeps focus', async ({ page }) => {
		await cell(page, 0, 1).click()
		await page.keyboard.press('Control+c')
		await expect.poll(() => readClipboard(page)).toBe('Apple')
		await expect(cell(page, 0, 1)).toBeFocused()
	})
})

test.describe('page-wide locale (test/datepicker.html)', () => {
	test('the date editor names months in window.components.locale', async ({ page }) => {
		await loadFixture(page, 'datepicker')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		await page.evaluate(() => { (window as unknown as { components: { locale: unknown } }).components.locale = { locale: 'de-DE' } })
		await cell(page, 0, 2).click()
		await page.keyboard.press('F2')
		await expect(page.locator('.wg-datepicker')).toContainText('Juni')
	})
})

test.describe('autocomplete search through createAsyncRunner (test/dropdowns.html)', () => {
	test('only the latest answer is shown; the replaced request is aborted', async ({ page }) => {
		await loadFixture(page, 'dropdowns')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		// The first term answers late — when the test calls answerLate(), after the second one is
		// shown (it would win a naive race); the second answers at once.
		await page.evaluate(() => {
			const grid = document.querySelector('web-grid') as unknown as { columns: Array<Record<string, any>> }
			const w = (window as any).fixture as { aborted: string[]; answerLate: () => void }
			w.aborted = []
			grid.columns = grid.columns.map((c) => c.field !== 'assignee' ? c : {
				...c,
				editorOptions: {
					...c.editorOptions,
					debounceMs: 0,
					searchCallback: ({ term, signal }: { term: string; signal: AbortSignal }) => {
						signal.addEventListener('abort', () => w.aborted.push(term))
						const answer = [{ value: `${term}-result`, label: `${term}-result` }]
						if (term !== 'x') return Promise.resolve(answer)
						return new Promise((resolve) => { w.answerLate = () => resolve(answer) })
					}
				}
			})
		})
		await cell(page, 0, 4).click()
		await page.keyboard.press('F2')
		const input = cell(page, 0, 4).locator('.wg__autocomplete-input')
		await input.pressSequentially('xy', { delay: 50 })
		const options = gridLocator(page).locator('.wg__dropdown .wg__dropdown-option')
		await expect(options.filter({ hasText: 'xy-result' })).toBeVisible()
		await page.evaluate(() => (window as any).fixture.answerLate()) // the late 'x' answer arrives — and is dropped
		expect(await expectUnchanged(() => options.filter({ hasText: 'x-result' }).filter({ hasNotText: 'xy' }).count())).toBe(0)
		await expect(options.filter({ hasText: 'xy-result' })).toBeVisible()
		expect(await page.evaluate(() => (window as any).fixture.aborted)).toContain('x')
	})
})

test.describe('shortcuts through core /actions (test/shortcuts.html)', () => {
	test('Mod+… is Ctrl off Apple; the help shows core-formatted keys', async ({ page }) => {
		await loadFixture(page, 'shortcuts')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		await page.evaluate(() => {
			const grid = document.querySelector('web-grid') as unknown as { rowShortcuts: unknown[] }
			const w = (window as any).fixture as { hits: number[] }
			w.hits = []
			grid.rowShortcuts = [{ shortcut: 'Mod+Shift+Delete', id: 'x', text: 'Mod row', onClick: (ctx: { rowIndex: number }) => w.hits.push(ctx.rowIndex) }]
		})
		// Core's OS rule: navigator.platform first (Playwright WebKit on Windows is Win32, not a Mac despite its UA)
		const isApple = await page.evaluate(() => /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform))
		await expect(gridLocator(page).locator('.wg__shortcuts-help-key')).toHaveText(isApple ? '⇧⌘⌦' : 'Ctrl+Shift+Del')
		await cell(page, 1, 1).click()
		await page.keyboard.press(isApple ? 'Meta+Shift+Delete' : 'Control+Shift+Delete')
		await expect.poll(() => page.evaluate(() => (window as any).fixture.hits)).toEqual([1])
	})
})

test.describe('icons through core renderIcon (test/edit-modes.html)', () => {
	test('editButtonIcon: a built-in name is a masked glyph, markup is raw, anything else is text', async ({ page }) => {
		await loadFixture(page, 'edit-modes')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		const btn = cell(page, 0, 0).locator('.wg__edit-button')
		const set = (icon: string) => page.evaluate((i) => {
			const grid = document.querySelector('web-grid') as unknown as { editTrigger: string; editButtonIcon: string }
			grid.editTrigger = 'button'
			grid.editButtonIcon = i
		}, icon)
		await set('edit')
		await expect(btn.locator('.km-icon.wg__icon--edit')).toHaveCount(1)
		await set('<i class="my-icon"></i>')
		await expect(btn.locator('i.my-icon')).toHaveCount(1)
		await set('✎ <b>')
		await expect(btn).toHaveText('✎ <b>')
	})
})

test.describe('render callbacks through core renderSlotHtml (test/basic.html)', () => {
	test('renderCellCallback: a string is HTML, null = the built-in (escaped) text, false = empty, a node is serialized', async ({ page }) => {
		await loadFixture(page, 'basic')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		await page.evaluate(() => {
			const grid = document.querySelector('web-grid') as unknown as { columns: Array<Record<string, any>>; items: Array<Record<string, any>> }
			grid.items = grid.items.map((r, i) => i === 1 ? { ...r, name: '<i>raw</i>' } : r)
			grid.columns = grid.columns.map((c) => c.field !== 'name' ? c : {
				...c,
				renderCellCallback: ({ rowIndex, value }: { rowIndex: number; value: unknown }) => {
					if (rowIndex === 0) return `<b class="custom">${String(value).toUpperCase()}</b>`
					if (rowIndex === 1) return null
					if (rowIndex === 2) return false
					const el = document.createElement('em')
					el.className = 'from-node'
					el.textContent = String(value)
					return el
				}
			})
		})
		await expect(cell(page, 0, 1).locator('b.custom')).toHaveCount(1)
		await expect(cell(page, 1, 1)).toHaveText('<i>raw</i>') // the built-in display, escaped
		await expect(cell(page, 2, 1)).toHaveText('')
		await expect(cell(page, 3, 1).locator('em.from-node')).toHaveCount(1)
	})
})

test.describe('scroll kept across a DOM move (test/basic.html)', () => {
	test('a scrolled grid moved to another parent comes back at the same scroll position', async ({ page }) => {
		await loadFixture(page, 'basic')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		const result = await page.evaluate(async () => {
			const grid = document.querySelector('web-grid') as HTMLElement & { items: unknown[] }
			grid.style.maxHeight = '150px'
			grid.setAttribute('is-scrollable', '')
			grid.items = Array.from({ length: 80 }, (_, i) => ({ id: i, name: `Row ${i}`, email: '', salary: i, status: 'active' }))
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
			const scroller = grid.shadowRoot!.querySelector('.wg') as HTMLElement
			scroller.scrollTop = 400
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) // the scroll event and the virtual window it renders
			const before = scroller.scrollTop
			const box = document.createElement('div')
			document.body.append(box)
			box.append(grid)
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
			return { before, after: (grid.shadowRoot!.querySelector('.wg') as HTMLElement).scrollTop }
		})
		expect(result.before).toBeGreaterThan(0)
		expect(result.after).toBe(result.before)
	})
})

test.describe('dropdown ARIA through core createActiveDescendant (test/dropdowns.html)', () => {
	test('combobox + listbox: options are role=option, aria-activedescendant follows the highlight, closing collapses', async ({ page }) => {
		await loadFixture(page, 'dropdowns')
		await expect(gridLocator(page).locator('tbody tr').first()).toBeVisible()
		await cell(page, 0, 3).click() // product — combobox
		await page.keyboard.press('F2')
		const input = cell(page, 0, 3).locator('input')
		const listbox = gridLocator(page).locator('.wg__dropdown[role="listbox"]')
		await expect(listbox).toBeVisible()
		await expect(input).toHaveAttribute('role', 'combobox')
		await expect(input).toHaveAttribute('aria-expanded', 'true')
		const activeId = () => input.getAttribute('aria-activedescendant')
		const first = await activeId()
		expect(first).toBeTruthy()
		await expect(listbox.locator(`#${first}`)).toHaveClass(/wg__dropdown-option--highlighted/)
		await expect(listbox.locator('.wg__dropdown-option').first()).toHaveAttribute('role', 'option')
		await page.keyboard.press('ArrowDown')
		await expect.poll(activeId).not.toBe(first)
		await expect(listbox.locator(`#${await activeId()}`)).toHaveClass(/wg__dropdown-option--highlighted/)
		await page.keyboard.press('Escape')
		await expect(listbox).toHaveCount(0)
	})
})
