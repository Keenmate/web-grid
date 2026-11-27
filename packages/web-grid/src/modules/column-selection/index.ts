// =============================================================================
// Column Selection Module
// Multi-column selection via column headers with drag support
// Only active when column reorder is disabled
// =============================================================================

import type { GridHost } from '../grid-context.js'
import { removeRangeBorder } from '../cell-selection/index.js'
import { cleanupEditState } from '../navigation/index.js'
import { GRID_ENGINE } from '../grid-context.js'

/** Minimum distance (px) mouse must move before drag starts */
const DRAG_THRESHOLD = 5

/**
 * State for tracking column selection drag operation
 */
interface ColumnSelectionState {
	isPending: boolean      // Mouse is down but threshold not yet exceeded
	isDragging: boolean     // Actually dragging (threshold exceeded)
	startColIndex: number
	startX: number
	startY: number
	currentColIndex: number
	/** Removes the document-level drag listeners of the running gesture. */
	detach: (() => void) | null
}

// Per-grid drag state, keyed by the grid's shadow root (the pipeline hands executors a Proxy of the
// host, so the host object is not a stable key); two grids on a page never share a gesture
const selectionStates = new WeakMap<ShadowRoot, ColumnSelectionState>()

function idleState(): ColumnSelectionState {
	return { isPending: false, isDragging: false, startColIndex: -1, startX: 0, startY: 0, currentColIndex: -1, detach: null }
}

function stateOf<T>(ctx: GridHost<T>): ColumnSelectionState {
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
 * Check if column selection drag is in progress
 */
export function isColumnSelecting<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isDragging ?? false
}

/**
 * Check if column selection drag is pending (mouse down but not dragging yet)
 */
export function isColumnSelectionPending<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isPending ?? false
}

/**
 * Handle mousedown on a column header (when reorder is disabled). `colIndex` and
 * this module's drag state are VISUAL positions (index into `visualColumns`).
 */
export function handleHeaderMouseDown<T>(ctx: GridHost<T>, colIndex: number, event: MouseEvent): void {
	event.preventDefault()
	event.stopPropagation()

	// Close any open dropdown/edit state before selecting columns
	cleanupEditState(ctx)

	// One selection-change notification per gesture (ends on mouseup, or below for Ctrl)
	ctx[GRID_ENGINE].startSelectionGesture()

	// Clear cell range selection when selecting columns
	if (ctx[GRID_ENGINE].selectedCellRange) {
		ctx[GRID_ENGINE].clearCellSelection()
		removeRangeBorder(ctx)
	}

	// Determine selection mode based on modifier keys
	if (event.ctrlKey || event.metaKey) {
		// Ctrl+Click: Toggle selection
		ctx[GRID_ENGINE].selectColumnAt(colIndex, 'toggle')
		ctx[GRID_ENGINE].completeSelectionGesture()
		focusContainerForShortcuts(ctx)
		return
	}

	// Normal or Shift click: Start potential drag selection
	const state = stateOf(ctx)
	state.detach?.()
	const onMove = (e: MouseEvent) => handleDocumentMouseMove(ctx, e)
	const onUp = () => handleDocumentMouseUp(ctx)
	Object.assign(state, {
		isPending: true,
		isDragging: false,
		startColIndex: colIndex,
		startX: event.clientX,
		startY: event.clientY,
		currentColIndex: colIndex,
		detach: () => {
			document.removeEventListener('mousemove', onMove)
			document.removeEventListener('mouseup', onUp)
		}
	})

	if (event.shiftKey) {
		// Shift+Click: Range selection from last selected, but also allow drag to extend
		ctx[GRID_ENGINE].selectColumnAt(colIndex, 'range')
	} else {
		// Plain click: Select single column (replace mode)
		ctx[GRID_ENGINE].selectColumnAt(colIndex, 'replace')
	}

	// Focus the container so keyboard shortcuts work
	focusContainerForShortcuts(ctx)

	// Attach document-level listeners for drag
	document.addEventListener('mousemove', onMove)
	document.addEventListener('mouseup', onUp)
}

/**
 * Handle mouse move during column selection drag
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

	// Find which column the mouse is over
	const colIndex = findColumnAtPoint(ctx, e.clientX)
	if (colIndex !== null && colIndex !== selectionState.currentColIndex) {
		selectionState.currentColIndex = colIndex
		// Update selection range
		ctx[GRID_ENGINE].selectColumnRangeAt(selectionState.startColIndex, colIndex)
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
	container?.classList.add('wg--selecting-columns')
}

/**
 * Handle mouse up - finalize column selection
 */
function handleDocumentMouseUp<T>(ctx: GridHost<T>): void {
	// The drag is over: notify the column selection once
	ctx[GRID_ENGINE].completeSelectionGesture()

	// Remove selecting class
	const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
	container?.classList.remove('wg--selecting-columns')

	// Focus the container so keyboard shortcuts work
	focusContainerForShortcuts(ctx)

	// Remove document listeners + reset this grid's state
	const state = stateOf(ctx)
	state.detach?.()
	Object.assign(state, idleState())
}

/**
 * Find which column is at a given X coordinate
 * Uses header cells for accurate position detection
 */
function findColumnAtPoint<T>(ctx: GridHost<T>, x: number): number | null {
	// Get all data column headers (exclude row number header, inline actions, actions column, filler)
	const headers = ctx.shadow.querySelectorAll(
		'.wg__header:not(.wg__row-number-header):not(.wg__inline-actions-header):not(.wg__actions-column):not(.wg__filler)'
	)

	const visualColumns = ctx[GRID_ENGINE].visualColumns

	for (const header of headers) {
		const rect = (header as HTMLElement).getBoundingClientRect()
		if (x >= rect.left && x <= rect.right) {
			const field = (header as HTMLElement).dataset.field
			if (field) {
				// Find visual column index by field
				const colIndex = visualColumns.findIndex(vc => String(vc.column.field) === field)
				if (colIndex >= 0) {
					return colIndex
				}
			}
		}
	}

	// If left or right of all columns, return first or last
	if (headers.length > 0) {
		const firstHeader = headers[0] as HTMLElement
		const lastHeader = headers[headers.length - 1] as HTMLElement
		const firstRect = firstHeader.getBoundingClientRect()
		const lastRect = lastHeader.getBoundingClientRect()

		if (x < firstRect.left) {
			const field = firstHeader.dataset.field
			if (field) {
				const colIndex = visualColumns.findIndex(vc => String(vc.column.field) === field)
				if (colIndex >= 0) return colIndex
			}
			return 0
		}
		if (x > lastRect.right) {
			const field = lastHeader.dataset.field
			if (field) {
				const colIndex = visualColumns.findIndex(vc => String(vc.column.field) === field)
				if (colIndex >= 0) return colIndex
			}
			return visualColumns.length - 1
		}
	}

	return null
}
