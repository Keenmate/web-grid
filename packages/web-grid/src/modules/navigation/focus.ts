// =============================================================================
// Navigation Focus Module
// Low-level focus management utilities
// =============================================================================

import type { FocusedCell } from '../../types.js'
import type { GridHost } from '../grid-context.js'
import { renderCell } from '../rendering/index.js'
import { removeDropdown } from '../dropdown/rendering.js'
import { removeFillHandle } from '../fill-handle/index.js'
import { isInGridMenu } from '../contextmenu/index.js'
import { revealElement, fieldAt, prepareRowReveal, completeCellReveal } from '../scroll/reveal.js'
import { deepActiveElement } from '@keenmate/web-components-core'
import { GRID_ENGINE } from '../grid-context.js'

/**
 * Focus a body cell (<td>) without scrolling. Rendered cells carry their roving tabindex
 * (`0` / `-1`); a cell without one (a surgical re-render of an odd cell) gets `tabindex="-1"`
 * here so it can take focus.
 */
export function focusCellTd(cell: HTMLElement): void {
	if (!cell.hasAttribute('tabindex')) cell.setAttribute('tabindex', '-1')
	cell.focus({ preventScroll: true })
}

/**
 * The grid is ONE tab stop (ARIA grid pattern, roving tabindex) in every editTrigger mode: the
 * active cell — the focused one, else the last focused (`engine.tabStopCell`) — has
 * `tabindex="0"`, every other body cell `-1`, so Tab enters the grid on it and the next Tab
 * leaves the grid. The renderers write the same rule into the markup; this re-applies it in the
 * live DOM after a focus move (`cell` = the newly focused one — a data cell or a lead widget
 * cell) or a body re-render. When the stop cell isn't rendered (a virtual window, rows
 * replaced) the first rendered data cell takes the stop, so there is always exactly one.
 */
export function reconcileTabStop<T>(ctx: GridHost<T>, cell?: HTMLElement | null): void {
	const tbody = ctx.shadow.querySelector('.wg__table > tbody') as HTMLElement | null
	if (!tbody) return
	let stop = cell && tbody.contains(cell) ? cell : null
	if (!stop) {
		const at = ctx[GRID_ENGINE].tabStopCell
		if (at) stop = tbody.querySelector(`td.wg__cell[data-row="${at.rowIndex}"][data-col="${at.colIndex}"]`) as HTMLElement | null
	}
	stop ??= tbody.querySelector('td.wg__cell[data-col]') as HTMLElement | null
	for (const other of tbody.querySelectorAll('td.wg__cell[tabindex="0"]')) {
		if (other !== stop) other.setAttribute('tabindex', '-1')
	}
	stop?.setAttribute('tabindex', '0')
}

/**
 * Focus the appropriate element within a cell.
 * In 'always' edit mode, focuses the editor input inside the cell.
 * Otherwise, focuses the cell element itself.
 */
function focusElementInCell(cell: HTMLElement, isAlwaysEditMode: boolean): void {
	if (isAlwaysEditMode) {
		// In 'always' mode, find and focus the editor input inside the cell
		// First try specific focusable inputs (combobox/autocomplete/date have wrapper divs)
		// Then fall back to .wg__editor (for text/number inputs where the input IS the .wg__editor)
		let editor = cell.querySelector(
			'.wg__combobox-input, .wg__autocomplete-input, .wg__date-input, .wg__select-trigger'
		) as HTMLElement
		if (!editor) {
			editor = cell.querySelector('.wg__editor') as HTMLElement
		}
		if (editor) {
			editor.focus({ preventScroll: true })
			// Select all text in text inputs for easier editing
			if (editor instanceof HTMLInputElement && editor.type === 'text') {
				editor.select()
			}
			return
		}
	}
	// Default: focus the cell itself
	focusCellTd(cell)
}

/**
 * Put focus back on a cell whose editor just closed (an option click, a dropdown closed by a
 * scroll or another overlay): the cell when it is still rendered — focused state + visual, never
 * scrolling — else the grid's container, so keyboard focus isn't lost to <body>.
 */
export function returnFocusToCell<T>(ctx: GridHost<T>, rowIndex: number, colIndex: number): void {
	const cell = ctx.shadow.querySelector(
		`td[data-row="${rowIndex}"][data-col="${colIndex}"]`
	) as HTMLElement | null
	// Scrolled out of the grid's viewport counts as gone (a virtual grid recycles that row next)
	const scroller = ctx.shadow.querySelector('.wg') as HTMLElement | null
	const cellRect = cell?.getBoundingClientRect()
	const viewRect = scroller?.getBoundingClientRect()
	const isInView = !!cellRect && (!viewRect || (cellRect.bottom > viewRect.top && cellRect.top < viewRect.bottom))
	if (cell && isInView) {
		const oldFocus = ctx[GRID_ENGINE].focusedCell
		ctx[GRID_ENGINE].setFocusedCell(rowIndex, colIndex)
		updateFocusVisual(ctx, oldFocus, { rowIndex, colIndex })
		const column = ctx[GRID_ENGINE].columns[colIndex]
		const fresh = ctx.shadow.querySelector(
			`td[data-row="${rowIndex}"][data-col="${colIndex}"]`
		) as HTMLElement | null
		if (fresh) {
			focusElementInCell(fresh, (column?.editTrigger ?? ctx[GRID_ENGINE].editTrigger) === 'always')
			const active = ctx.shadow.activeElement
			if (active && fresh.contains(active)) return
		}
	}
	scroller?.focus({ preventScroll: true })
}

/**
 * Focus a cell element in the DOM
 * In virtual scroll mode, only scroll if cell is outside viewport (minimal scroll)
 */
export function focusCellElement<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	colIndex: number
): void {
	// Check if this cell uses 'always' editTrigger
	const column = ctx[GRID_ENGINE].columns[colIndex]
	const effectiveTrigger = column?.editTrigger ?? ctx[GRID_ENGINE].editTrigger
	const isAlwaysEditMode = effectiveTrigger === 'always'

	// Virtual scroll: render the target row's window and scroll to it first (synchronously —
	// the row may be outside the rendered window), then focus the cell
	if (ctx[GRID_ENGINE].shouldUseVirtualScroll()) {
		const target = { rowIndex, field: fieldAt(ctx, colIndex) }
		const state = prepareRowReveal(ctx, target, 'keyboard')
		const cell = ctx.shadow.querySelector(
			`td[data-row="${rowIndex}"][data-col="${colIndex}"]`
		) as HTMLElement | null
		if (!cell) return
		focusElementInCell(cell, isAlwaysEditMode)
		completeCellReveal(ctx, cell, target, 'keyboard', state)
		// Ensure cell isn't hidden behind frozen columns
		ensureCellNotBehindFrozen(ctx, cell, rowIndex)
		return
	}

	// Normal mode: focus the cell and scroll into view
	const cell = ctx.shadow.querySelector(
		`[data-row="${rowIndex}"][data-col="${colIndex}"]`
	) as HTMLElement
	if (!cell) return

	focusElementInCell(cell, isAlwaysEditMode)

	// Core container scroll (both axes, the grid's container only), gated by beforeScrollCallback
	if (!revealElement(ctx, cell, { rowIndex, field: fieldAt(ctx, colIndex) }, 'keyboard')) return

	// Then adjust for the sticky elements it doesn't account for
	// The sticky band is the header row, plus the filter row under it when shown
	const header = (ctx.shadow.querySelector('.wg__filter-row th') ?? ctx.shadow.querySelector('.wg__header')) as HTMLElement
	const scrollContainer = ctx.shadow.querySelector('.wg') as HTMLElement

	if (header && scrollContainer) {
		const cellRect = cell.getBoundingClientRect()

		// Check if cell is obscured by sticky header (vertical)
		const headerRect = header.getBoundingClientRect()
		if (cellRect.top < headerRect.bottom) {
			const scrollAmount = cellRect.top - headerRect.bottom - 4
			scrollContainer.scrollBy({ top: scrollAmount, behavior: 'instant' })
		}

		// Check if cell is obscured by frozen columns (horizontal)
		ensureCellNotBehindFrozen(ctx, cell, rowIndex)
	}
}

/**
 * If cell is behind frozen columns, scroll horizontally to reveal it
 */
export function ensureCellNotBehindFrozen<T>(
	ctx: GridHost<T>,
	cell: HTMLElement,
	rowIndex: number
): void {
	const scrollContainer = ctx.shadow.querySelector('.wg') as HTMLElement
	if (!scrollContainer) return

	const lastFrozenCell = ctx.shadow.querySelector(
		`tr[data-row-index="${rowIndex}"] .wg__cell--frozen-last`
	) as HTMLElement
	if (!lastFrozenCell) return

	const frozenRight = lastFrozenCell.getBoundingClientRect().right
	const cellRect = cell.getBoundingClientRect()
	if (cellRect.left < frozenRight) {
		scrollContainer.scrollBy({ left: cellRect.left - frozenRight, behavior: 'instant' })
	}
}

// Last focus visual update per grid, to debounce rapid changes during double-click
const lastFocusVisualUpdates = new WeakMap<ShadowRoot, number>()
const FOCUS_VISUAL_DEBOUNCE_MS = 100

/**
 * Update focus visual state surgically (without full re-render)
 * Uses centralized renderCell() to ensure all states are correct
 */
export function updateFocusVisual<T>(
	ctx: GridHost<T>,
	oldFocus: FocusedCell | null,
	newFocus: FocusedCell | null
): void {
	// Debounce rapid focus visual changes on SAME cell (happens during double-click)
	// Don't debounce when focus is actually moving to a different cell
	const isSameCell = oldFocus && newFocus &&
		oldFocus.rowIndex === newFocus.rowIndex &&
		oldFocus.colIndex === newFocus.colIndex
	const now = Date.now()
	if (isSameCell && now - (lastFocusVisualUpdates.get(ctx.shadow) ?? 0) < FOCUS_VISUAL_DEBOUNCE_MS) {
		return
	}
	lastFocusVisualUpdates.set(ctx.shadow, now)

	const editingCell = ctx[GRID_ENGINE].editingCell

	// Re-render old cell (will remove --focused class)
	// Skip re-render if this cell is currently being edited or in 'always' mode (don't disrupt editor)
	// For 'always' mode: renderCell triggers renderer side effects (overwrites ctx.dropdown.filterText
	// / ctx.dropdown.options) which leaks state to the next cell's dropdown open
	// But still remove focus CSS class
	if (oldFocus) {
		const isOldCellEditing = editingCell &&
			editingCell.rowIndex === oldFocus.rowIndex &&
			ctx[GRID_ENGINE].columns.findIndex(c => String(c.field) === editingCell.field) === oldFocus.colIndex
		const oldColumn = ctx[GRID_ENGINE].columns[oldFocus.colIndex]
		const oldTrigger = oldColumn?.editTrigger ?? ctx[GRID_ENGINE].editTrigger
		const isOldCellAlwaysMode = oldTrigger === 'always'

		if (!isOldCellEditing && !isOldCellAlwaysMode) {
			renderCell(ctx, oldFocus.rowIndex, oldFocus.colIndex)
		} else {
			// Old cell is being edited or in 'always' mode - just remove focus class
			// Editor will be cleaned up later by tryStartEdit when click fires
			const cell = ctx.shadow.querySelector(
				`td[data-row="${oldFocus.rowIndex}"][data-col="${oldFocus.colIndex}"]`
			) as HTMLElement
			if (cell) {
				cell.classList.remove('wg__cell--focused', 'wg__cell--always-edit-focused')
			}
		}
	}

	// Re-render new cell (will add --focused class)
	// Skip if this cell is currently being edited (don't disrupt editor)
	// Also skip for 'always' mode cells (editor always visible, don't disrupt it)
	// Also skip for 'click'/'dblclick' modes - re-rendering between mousedown and click
	// would remove the original target element, preventing the click event from firing
	if (newFocus) {
		const column = ctx[GRID_ENGINE].columns[newFocus.colIndex]
		const effectiveTrigger = column?.editTrigger ?? ctx[GRID_ENGINE].editTrigger
		const isAlwaysMode = effectiveTrigger === 'always'
		const isClickOrDblClickMode = effectiveTrigger === 'click' || effectiveTrigger === 'dblclick'

		const isNewCellEditing = editingCell &&
			editingCell.rowIndex === newFocus.rowIndex &&
			ctx[GRID_ENGINE].columns.findIndex(c => String(c.field) === editingCell.field) === newFocus.colIndex

		if (!isNewCellEditing && !isAlwaysMode && !isClickOrDblClickMode) {
			renderCell(ctx, newFocus.rowIndex, newFocus.colIndex)
		} else if (isAlwaysMode || isClickOrDblClickMode) {
			// Just update CSS classes, don't re-render content
			// For 'always' mode: would lose typed input
			// For 'click'/'dblclick': would prevent click event from firing
			const cell = ctx.shadow.querySelector(
				`td[data-row="${newFocus.rowIndex}"][data-col="${newFocus.colIndex}"]`
			) as HTMLElement
			if (cell) {
				cell.classList.add('wg__cell--focused')
				if (isAlwaysMode) {
					cell.classList.add('wg__cell--always-edit-focused')
				}
			}
		}
		// The tab stop follows the active cell (roving tabindex, navigate mode)
		reconcileTabStop(ctx)
	}
}

/**
 * Surgically remove the editing visual (blue border) from current editing cell.
 * Call this BEFORE cancelEdit() to ensure the DOM class is removed immediately.
 * NOTE: This just removes the class - full cell restoration happens via renderCell()
 * after cancelEdit() clears the state.
 */
export function clearEditingVisual<T>(ctx: GridHost<T>): void {
	const editingCell = ctx[GRID_ENGINE].editingCell
	if (editingCell) {
		const colIndex = ctx[GRID_ENGINE].columns.findIndex(c => String(c.field) === editingCell.field)
		const cell = ctx.shadow.querySelector(
			`[data-row="${editingCell.rowIndex}"][data-col="${colIndex}"]`
		) as HTMLElement
		if (cell) {
			cell.classList.remove('wg__cell--editing')
		}
	}
}

/**
 * Fully restore an editing cell to display mode.
 * Must be called AFTER cancelEdit() so the cell renders in display mode.
 */
export function restoreEditingCellToDisplayMode<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	colIndex: number
): void {
	renderCell(ctx, rowIndex, colIndex)
}

/**
 * Handle cell focus event
 */
export function handleCellFocus<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	colIndex: number
): void {
	const oldFocus = ctx[GRID_ENGINE].focusedCell
	const newFocus = { rowIndex, colIndex }

	// Skip if already focused on this cell
	if (oldFocus?.rowIndex === rowIndex && oldFocus?.colIndex === colIndex) {
		return
	}

	ctx[GRID_ENGINE].setFocusedCell(rowIndex, colIndex)  // Just updates state (no re-render)
	updateFocusVisual(ctx, oldFocus, newFocus)     // Updates DOM directly
}

/**
 * Helper to move focus to a new cell with surgical DOM updates
 */
export function moveFocus<T>(
	ctx: GridHost<T>,
	newRowIndex: number,
	newColIndex: number
): void {
	const oldFocus = ctx[GRID_ENGINE].focusedCell
	const newFocus = { rowIndex: newRowIndex, colIndex: newColIndex }

	ctx[GRID_ENGINE].setFocusedCell(newRowIndex, newColIndex)
	updateFocusVisual(ctx, oldFocus, newFocus)
	focusCellElement(ctx, newRowIndex, newColIndex)
}

/**
 * Try to start editing a cell (checks if editable first)
 * Uses centralized renderCell() for surgical DOM update
 */
export function tryStartEdit<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	colIndex: number,
	options?: { initialSearchQuery?: string; cursorPosition?: number }
): void {
	const column = ctx[GRID_ENGINE].columns[colIndex]
	if (!column) return

	const field = String(column.field)

	// Check if cell can be edited (column editability + row locking)
	if (!ctx[GRID_ENGINE].canEditCell(rowIndex, field)) {
		return
	}

	// Remove any open dropdown before transitioning to new cell
	if (ctx.dropdown.isOpen) {
		removeDropdown(ctx)
	}

	// Clear old editing cell if editing a different cell
	// Must check editingCell, not focusedCell, because focusedCell is already updated
	// by the focusCell action that runs before startEdit
	const oldEditing = ctx[GRID_ENGINE].editingCell
	if (oldEditing) {
		const oldColIndex = ctx[GRID_ENGINE].columns.findIndex(c => String(c.field) === oldEditing.field)
		if (oldEditing.rowIndex !== rowIndex || oldColIndex !== colIndex) {
			// Set transition flag to prevent blur handlers from clearing focus
			ctx.isTransitioningCells = true
			// Cancel old edit FIRST so renderCell shows display mode
			// (editingCell must be null before re-rendering, otherwise the cell
			// will still render with the editing visual)
			ctx[GRID_ENGINE].cancelEdit()
			// Now re-render - will show display mode since editingCell is null
			renderCell(ctx, oldEditing.rowIndex, oldColIndex)
		}
	}

	// Update state (no longer triggers requestUpdate)
	ctx[GRID_ENGINE].startEdit(rowIndex, field, options)

	// Re-render the cell in edit mode with focus
	renderCell(ctx, rowIndex, colIndex, {
		focusEditor: true,
		cursorPosition: options?.cursorPosition,
		initialSearchQuery: options?.initialSearchQuery
	})

	// Clear transition flag after rendering completes
	if (ctx.isTransitioningCells) {
		requestAnimationFrame(() => {
			ctx.isTransitioningCells = false
		})
	}
}

/**
 * Calculate cursor position from a click event using binary search (v3 pattern)
 */
export function getCursorPositionFromClick(
	event: MouseEvent,
	cell: HTMLElement
): number | null {
	// Find the text span inside the cell
	// Check multiple selectors: regular text, dropdown display value, date display value
	const textSpan = cell.querySelector('.wg__cell-text, .wg__select-value, .wg__date-value') as HTMLElement
	if (!textSpan) return null

	const text = textSpan.textContent || ''
	if (!text.length) return 0

	const clickX = event.clientX
	const spanRect = textSpan.getBoundingClientRect()

	// If click is before the text, position at start
	if (clickX <= spanRect.left) return 0
	// If click is after the text, position at end
	if (clickX >= spanRect.right) return text.length

	// Find text node
	const textNode = textSpan.firstChild
	if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return null

	// Binary search for the character position
	const range = document.createRange()
	let low = 0
	let high = text.length

	try {
		while (low < high) {
			const mid = Math.floor((low + high) / 2)
			range.setStart(textNode, 0)
			range.setEnd(textNode, mid)
			const rect = range.getBoundingClientRect()

			if (rect.right < clickX) {
				low = mid + 1
			} else {
				high = mid
			}
		}

		// Fine-tune: check if click is closer to before or after this character
		if (low > 0 && low < text.length) {
			range.setStart(textNode, low - 1)
			range.setEnd(textNode, low)
			const charRect = range.getBoundingClientRect()
			const charMidpoint = charRect.left + charRect.width / 2
			if (clickX < charMidpoint) {
				low--
			}
		}
	} catch {
		return text.length
	}

	return low
}

/**
 * Centralized cleanup of edit/dropdown/focus state.
 * Call this from any focus-changing path that bypasses the action pipeline
 * (e.g. column selection, row selection) to ensure consistent cleanup.
 */
export function cleanupEditState<T>(ctx: GridHost<T>): void {
	if (ctx.dropdown.isOpen) {
		removeDropdown(ctx)
	}
	if (ctx[GRID_ENGINE].editingCell) {
		const editingCell = ctx[GRID_ENGINE].editingCell
		const colIndex = ctx[GRID_ENGINE].columns.findIndex(c => String(c.field) === editingCell.field)
		clearEditingVisual(ctx)
		ctx[GRID_ENGINE].cancelEdit()
		if (colIndex >= 0) {
			renderCell(ctx, editingCell.rowIndex, colIndex)
		}
	}
	if (ctx[GRID_ENGINE].focusedCell) {
		const oldFocus = ctx[GRID_ENGINE].focusedCell
		ctx[GRID_ENGINE].clearFocusedCell()
		updateFocusVisual(ctx, oldFocus, null)
		removeFillHandle(ctx)
	}
}

/**
 * Handle focus leaving the table
 * Defers cleanup to allow focus transitions to complete
 */
export function handleTableFocusOut<T>(ctx: GridHost<T>, e: FocusEvent): void {
	// Skip if we're transitioning between cells (editor removal triggers blur)
	if (ctx.isTransitioningCells) {
		return
	}

	const relatedTarget = e.relatedTarget as HTMLElement
	const table = ctx.shadow.querySelector('.wg__table')

	// If relatedTarget is in the table, focus is staying - no action needed
	if (relatedTarget && table?.contains(relatedTarget)) {
		return
	}

	// If focus is moving into one of our popovers (the document.body-hosted
	// date picker, or the cell / header menu in the shadow root but outside the
	// table), treat it as staying inside the component — otherwise the cleanup below would re-render the cell,
	// detach the popover's anchor, and Floating UI's autoUpdate would silently
	// close the popover.
	if (relatedTarget && isInsideOwnedPopover(ctx, relatedTarget)) {
		return
	}

	// Defer the check to allow focus to stabilize after cell.focus() calls
	requestAnimationFrame(() => {
		// Re-check transitioning flag (may have changed)
		if (ctx.isTransitioningCells) {
			return
		}

		// Check if focus is still within the component
		const activeElement = ctx.shadow.activeElement as HTMLElement
		const activeIsInTable = activeElement && table?.contains(activeElement)

		// If activeElement is still in the table, don't clear focus
		if (activeIsInTable) {
			return
		}

		// Check if the web component (shadow host) still has focus
		const host = ctx.shadow.host as HTMLElement
		if (isFocusInGrid(ctx)) {
			return
		}

		// Same check as the synchronous one above, but using the post-rAF
		// activeElement — covers cases where the focus shift happens between
		// the focusout event and the next frame. Core deepActiveElement: a popover
		// portaled into another shadow root (findOverlayContainer) is seen from
		// the document as that root's host, not the focused element in the popover.
		if (isInsideOwnedPopover(ctx, deepActiveElement())) {
			return
		}

		// Focus truly left the component - clear focus state
		const oldFocus = ctx[GRID_ENGINE].focusedCell
		ctx[GRID_ENGINE].clearFocusedCell()
		updateFocusVisual(ctx, oldFocus, null)
		// Only remove fill handle if this grid owns it (prevents one grid from removing another's)
		removeFillHandle(ctx)
	})
}

/**
 * Does this grid hold the focus — the host itself, its light DOM, or anything in its own
 * shadow tree (at any depth: a custom editor's own shadow root included)?
 * Not `document.activeElement`: inside another component's shadow root that is the OUTER
 * host, never this grid. Own shadow tree = `ctx.shadow.activeElement` (non-null exactly when
 * the focus is somewhere below this shadow root, whatever root the grid itself sits in);
 * host / light DOM = core `deepActiveElement()` (the real focused element across roots).
 */
export function isFocusInGrid<T>(ctx: GridHost<T>): boolean {
	if (ctx.shadow.activeElement) return true
	const deep = deepActiveElement()
	if (!deep) return false
	const host = ctx.shadow.host
	return deep === host || host.contains(deep)
}

/**
 * Returns true if `node` is inside one of this grid's popovers: the
 * datepicker, or the cell / header menu (core openMenu(),
 * in the shadow root but outside the table).
 */
function isInsideOwnedPopover<T>(ctx: GridHost<T>, node: Node | null): boolean {
	if (!node) return false
	const dpEl = ctx.datepicker?.getElement() ?? null
	if (dpEl && dpEl.contains(node)) return true
	// The cell dropdown (its phone sheet takes the focus)
	if ((node instanceof Element ? node : node.parentElement)?.closest('.wg__dropdown') && ctx.shadow.contains(node)) return true
	if (isInGridMenu(ctx, node)) return true
	return false
}
