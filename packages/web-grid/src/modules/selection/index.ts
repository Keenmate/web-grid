// =============================================================================
// Row Selection Module
// Multi-row selection via row number cells with drag support
// =============================================================================

import type { GridHost } from '../grid-context.js'
import { removeRangeBorder } from '../cell-selection/index.js'
import { cleanupEditState } from '../navigation/index.js'
import { GRID_ENGINE } from '../grid-context.js'

/** Minimum distance (px) mouse must move before drag starts */
const DRAG_THRESHOLD = 5

/**
 * State for tracking row selection drag operation
 */
interface SelectionState {
	isPending: boolean      // Mouse is down but threshold not yet exceeded
	isDragging: boolean     // Actually dragging (threshold exceeded)
	startRowIndex: number
	startX: number
	startY: number
	currentRowIndex: number
	/** Removes the document-level drag listeners of the running gesture. */
	detach: (() => void) | null
}

// Per-grid drag state, keyed by the grid's shadow root (the pipeline hands executors a Proxy of the
// host, so the host object is not a stable key); two grids on a page never share a gesture
const selectionStates = new WeakMap<ShadowRoot, SelectionState>()

function idleState(): SelectionState {
	return { isPending: false, isDragging: false, startRowIndex: -1, startX: 0, startY: 0, currentRowIndex: -1, detach: null }
}

function stateOf<T>(ctx: GridHost<T>): SelectionState {
	let state = selectionStates.get(ctx.shadow)
	if (!state) selectionStates.set(ctx.shadow, state = idleState())
	return state
}

/**
 * Focus the .wg container so keyboard shortcuts (Escape, range shortcuts) work.
 *
 * Why both microtask and double-RAF: the microtask fires before any subsequent
 * dispatched event (relied on by Playwright tests + fast keyboard input). The
 * double-RAF is a safety net for the case where the browser overwrites focus
 * during the click sequence — by the second RAF the click sequence has fully
 * settled and the focus call is durable.
 */
function focusContainerForShortcuts<T>(ctx: GridHost<T>): void {
	queueMicrotask(() => {
		const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
		container?.focus({ preventScroll: true })
	})
	requestAnimationFrame(() => {
		requestAnimationFrame(() => {
			const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
			container?.focus({ preventScroll: true })
		})
	})
}

/**
 * Check if selection drag is in progress
 */
export function isSelecting<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isDragging ?? false
}

/**
 * Check if selection drag is pending (mouse down but not dragging yet)
 */
export function isSelectionPending<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isPending ?? false
}

/**
 * Handle mousedown on a row number cell
 */
export function handleRowNumberMouseDown<T>(ctx: GridHost<T>, rowIndex: number, event: MouseEvent): void {
	event.preventDefault()
	event.stopPropagation()

	// Close any open dropdown/edit state before selecting rows
	cleanupEditState(ctx)

	// One selection-change notification per gesture (ends on mouseup, or below for Ctrl / Shift)
	ctx[GRID_ENGINE].startSelectionGesture()

	// Clear cell range selection when selecting rows
	if (ctx[GRID_ENGINE].selectedCellRange) {
		ctx[GRID_ENGINE].clearCellSelection()
		removeRangeBorder(ctx)
	}

	// Clear focused cell when selecting rows
	if (ctx[GRID_ENGINE].focusedCell) {
		const { rowIndex: focusedRow, colIndex: focusedCol } = ctx[GRID_ENGINE].focusedCell
		const focusedCellEl = ctx.shadow.querySelector(
			`.wg__cell[data-row="${focusedRow}"][data-col="${focusedCol}"]`
		)
		focusedCellEl?.classList.remove('wg__cell--focused')
		ctx[GRID_ENGINE].clearFocusedCell()
	}

	// Determine selection mode based on modifier keys
	if (event.ctrlKey || event.metaKey) {
		// Ctrl+Click: Toggle selection
		ctx[GRID_ENGINE].selectRow(rowIndex, 'toggle')
		ctx[GRID_ENGINE].completeSelectionGesture()
		focusContainerForShortcuts(ctx)
		return
	}

	if (event.shiftKey) {
		// Shift+Click: Range selection from last selected
		ctx[GRID_ENGINE].selectRow(rowIndex, 'range')
		ctx[GRID_ENGINE].completeSelectionGesture()
		focusContainerForShortcuts(ctx)
		return
	}

	// Normal click: Start potential drag selection
	const state = stateOf(ctx)
	state.detach?.()
	const onMove = (e: MouseEvent) => handleDocumentMouseMove(ctx, e)
	const onUp = () => handleDocumentMouseUp(ctx)
	Object.assign(state, {
		isPending: true,
		isDragging: false,
		startRowIndex: rowIndex,
		startX: event.clientX,
		startY: event.clientY,
		currentRowIndex: rowIndex,
		detach: () => {
			document.removeEventListener('mousemove', onMove)
			document.removeEventListener('mouseup', onUp)
		}
	})

	// Select the row immediately (replace mode)
	ctx[GRID_ENGINE].selectRow(rowIndex, 'replace')

	// Focus the container so keyboard shortcuts work
	focusContainerForShortcuts(ctx)

	// Attach document-level listeners for drag
	document.addEventListener('mousemove', onMove)
	document.addEventListener('mouseup', onUp)
}

/**
 * Handle mouse move during selection drag
 */
function handleDocumentMouseMove<T>(ctx: GridHost<T>, e: MouseEvent): void {
	const selectionState = stateOf(ctx)

	// If pending, check if threshold exceeded
	if (selectionState.isPending) {
		const dx = e.clientX - selectionState.startX
		const dy = e.clientY - selectionState.startY
		const distance = Math.sqrt(dx * dx + dy * dy)

		if (distance >= DRAG_THRESHOLD) {
			startActualDrag(ctx)
		}
		return
	}

	// If not actually dragging, nothing to do
	if (!selectionState.isDragging) return

	// Find which row the mouse is over
	const rowIndex = findRowAtPoint(ctx, e.clientY)
	if (rowIndex !== null && rowIndex !== selectionState.currentRowIndex) {
		selectionState.currentRowIndex = rowIndex
		// Update selection range
		ctx[GRID_ENGINE].selectRowRange(selectionState.startRowIndex, rowIndex)
	}
}

/**
 * Start the actual drag operation (after threshold exceeded)
 */
function startActualDrag<T>(ctx: GridHost<T>): void {
	const selectionState = stateOf(ctx)
	selectionState.isPending = false
	selectionState.isDragging = true

	// Add selecting class to container
	const container = ctx.shadow.querySelector('.wg')
	container?.classList.add('wg--selecting')
}

/**
 * Handle mouse up - finalize selection
 */
function handleDocumentMouseUp<T>(ctx: GridHost<T>): void {
	// The drag is over: notify the row selection once
	ctx[GRID_ENGINE].completeSelectionGesture()

	// Remove selecting class
	const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
	container?.classList.remove('wg--selecting')

	// Focus the container so keyboard shortcuts work
	focusContainerForShortcuts(ctx)

	// Remove document listeners + reset this grid's state
	const state = stateOf(ctx)
	state.detach?.()
	Object.assign(state, idleState())
}

/**
 * Find which row is at a given Y coordinate
 */
function findRowAtPoint<T>(ctx: GridHost<T>, y: number): number | null {
	const rows = ctx.shadow.querySelectorAll('.wg__row[data-row-index]')

	for (const row of rows) {
		const rect = (row as HTMLElement).getBoundingClientRect()
		if (y >= rect.top && y <= rect.bottom) {
			const rowIndex = parseInt((row as HTMLElement).dataset.rowIndex || '-1', 10)
			if (rowIndex >= 0) {
				return rowIndex
			}
		}
	}

	// If above or below all rows, return first or last
	if (rows.length > 0) {
		const firstRow = rows[0] as HTMLElement
		const lastRow = rows[rows.length - 1] as HTMLElement
		const firstRect = firstRow.getBoundingClientRect()
		const lastRect = lastRow.getBoundingClientRect()

		if (y < firstRect.top) {
			return parseInt(firstRow.dataset.rowIndex || '0', 10)
		}
		if (y > lastRect.bottom) {
			return parseInt(lastRow.dataset.rowIndex || '0', 10)
		}
	}

	return null
}

/**
 * Clear selection when clicking outside row numbers
 */
export function handleContainerClick<T>(ctx: GridHost<T>, event: MouseEvent): void {
	const target = event.target as HTMLElement

	// Don't clear if clicking on row number
	if (target.closest('.wg__row-number[data-row-number]')) {
		return
	}

	// Don't clear if clicking on other interactive elements
	if (target.closest('input, select, button, .wg__toolbar')) {
		return
	}

	// Clear selection
	ctx[GRID_ENGINE].clearRowSelection()
}

/**
 * Handle Escape key to clear selection
 */
export function handleEscapeKey<T>(ctx: GridHost<T>): boolean {
	if (ctx[GRID_ENGINE].selectedRowIndices.length > 0) {
		ctx[GRID_ENGINE].clearRowSelection()
		return true // Handled
	}
	return false // Not handled
}
