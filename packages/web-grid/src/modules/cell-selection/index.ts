// =============================================================================
// Cell Range Selection Module
// Excel-like cell range selection via click+drag or shift+click
// =============================================================================

import type { GridHost } from '../grid-context.js'
import { reconcileSelectedAria } from '../rendering/aria.js'
import type { CellRange, Column } from '../../types.js'
import { updateFocusVisual, focusCellElement } from '../navigation/index.js'
import { fieldAt, prepareRowReveal, completeCellReveal } from '../scroll/reveal.js'
import { GRID_ENGINE } from '../grid-context.js'

/** Minimum distance (px) mouse must move before drag starts */
const DRAG_THRESHOLD = 5

// Column convention: a range (and this module's drag state) spans VISUAL positions -
// indices into `engine.visualColumns` (reordered, hidden columns skipped). The DOM,
// focus and `lastClickedCell` use the column index (`data-col`, the index into
// `columns`). Convert at the edges: `toVisual(colIndex)` in, `cellAt(row, pos)` out.

/** Visual position of a column index (`data-col`); -1 when hidden. */
function toVisual<T>(ctx: GridHost<T>, colIndex: number): number {
	return ctx[GRID_ENGINE].visualIndexOfColumn(colIndex)
}

/** Column index (`data-col`) at a visual position. */
function toColumn<T>(ctx: GridHost<T>, pos: number): number | undefined {
	return ctx[GRID_ENGINE].visualColumns[pos]?.originalIndex
}

/** The cell element at (row, visual position). */
function cellAt<T>(ctx: GridHost<T>, row: number, pos: number): HTMLElement | null {
	const col = toColumn(ctx, pos)
	if (col === undefined) return null
	return ctx.shadow.querySelector(`[data-row="${row}"][data-col="${col}"]`) as HTMLElement | null
}

/**
 * State for tracking cell selection drag operation (column fields are visual positions)
 */
interface CellSelectionState {
	isPending: boolean      // Mouse is down but threshold not yet exceeded
	isDragging: boolean     // Actually dragging (threshold exceeded)
	startRowIndex: number
	startColIndex: number
	startX: number
	startY: number
	currentRowIndex: number
	currentColIndex: number
	rangeBorder: HTMLElement | null  // Border shown during drag and after
	// rAF throttle state for mousemove
	pendingMouseEvent: MouseEvent | null
	dragRafId: number | null
	/** Removes the document-level listeners of the running gesture. */
	detach: (() => void) | null
}

// Per-grid state, keyed by the grid's shadow root (executors get a Proxy of the host): two grids on a
// page keep their own gesture and range border
const selectionStates = new WeakMap<ShadowRoot, CellSelectionState>()

function stateOf<T>(ctx: GridHost<T>): CellSelectionState {
	let state = selectionStates.get(ctx.shadow)
	if (!state) {
		selectionStates.set(ctx.shadow, state = {
			isPending: false, isDragging: false, startRowIndex: -1, startColIndex: -1, startX: 0, startY: 0,
			currentRowIndex: -1, currentColIndex: -1, rangeBorder: null, pendingMouseEvent: null, dragRafId: null, detach: null
		})
	}
	return state
}

/**
 * Check if cell selection drag is in progress
 */
export function isCellSelecting<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isDragging ?? false
}

/**
 * Check if cell selection drag is pending (mouse down but not dragging yet)
 */
export function isCellSelectionPending<T>(ctx: GridHost<T>): boolean {
	return selectionStates.get(ctx.shadow)?.isPending ?? false
}

/**
 * Handle mousedown on a cell to start selection. `colIndex` is the cell's `data-col`.
 */
export function handleCellMouseDown<T>(ctx: GridHost<T>, rowIndex: number, colIndex: number, event: MouseEvent): void {
	// DON'T preventDefault() immediately - let the cell get focus first
	// We'll preventDefault() later if/when drag threshold is exceeded

	// Clear any existing selection before starting new one (unless extending with Shift)
	const isExtendingSelection = event.shiftKey && ctx[GRID_ENGINE].cellSelectionMode === 'shift'
	if (ctx[GRID_ENGINE].selectedCellRange && !isExtendingSelection) {
		ctx[GRID_ENGINE].clearCellSelection()
		removeRangeBorder(ctx)
	}

	const pos = toVisual(ctx, colIndex)
	if (pos < 0) return

	// Set up pending state
	const selectionState = stateOf(ctx)
	selectionState.detach?.()
	const onMove = (e: MouseEvent) => handleDocumentMouseMove(ctx, e)
	const onUp = (e: MouseEvent) => handleDocumentMouseUp(ctx, e)
	const onKey = (e: KeyboardEvent) => handleDocumentKeyDown(ctx, e)
	Object.assign(selectionState, {
		isPending: true,
		isDragging: false,
		startRowIndex: rowIndex,
		startColIndex: pos,
		startX: event.clientX,
		startY: event.clientY,
		currentRowIndex: rowIndex,
		currentColIndex: pos,
		detach: () => {
			document.removeEventListener('mousemove', onMove)
			document.removeEventListener('mouseup', onUp)
			document.removeEventListener('keydown', onKey)
		}
	})

	// Attach document-level listeners
	document.addEventListener('mousemove', onMove)
	document.addEventListener('mouseup', onUp)
	document.addEventListener('keydown', onKey)
}

/**
 * Handle Shift+Click to extend/create range to clicked cell. `colIndex` (and
 * `lastClickedCell.colIndex`) are `data-col` values.
 */
export function handleCellShiftClick<T>(ctx: GridHost<T>, rowIndex: number, colIndex: number): void {
	// Clear existing border before creating new range
	removeRangeBorder(ctx)

	// If there's a last clicked cell, create range from it to current cell
	if (ctx[GRID_ENGINE].lastClickedCell) {
		const { rowIndex: startRow, colIndex: startCol } = ctx[GRID_ENGINE].lastClickedCell
		const visualCols = ctx[GRID_ENGINE].visualColumns
		const startPos = toVisual(ctx, startCol)
		const endPos = toVisual(ctx, colIndex)
		const startColumn = visualCols[startPos]?.column
		const endColumn = visualCols[endPos]?.column

		if (startColumn && endColumn) {
			const range: CellRange = {
				startRowIndex: startRow,
				startColIndex: startPos,
				endRowIndex: rowIndex,
				endColIndex: endPos,
				startField: String(startColumn.field),
				endField: String(endColumn.field)
			}
			// Clear focused cell when creating selection (avoid visual conflict)
			ctx[GRID_ENGINE].clearFocusedCell()
			ctx[GRID_ENGINE].selectCellRange(range)
			createRangeBorder(ctx)

			// Focus the container so keyboard shortcuts work
			// Use double RAF for reliable focus after all callbacks
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
					container?.focus({ preventScroll: true })
				})
			})
		}
	} else {
		// First shift+click, just remember this cell
		ctx[GRID_ENGINE].lastClickedCell = { rowIndex, colIndex }
	}
}

/**
 * Handle mouse move during selection drag (rAF-throttled)
 * Mousemove fires faster than the screen refreshes, so we batch updates
 * to once per animation frame to avoid repeated forced reflows.
 */
function handleDocumentMouseMove<T>(ctx: GridHost<T>, e: MouseEvent): void {
	const selectionState = stateOf(ctx)

	// Threshold check is cheap (no DOM reads), do it immediately
	if (selectionState.isPending) {
		const dx = e.clientX - selectionState.startX
		const dy = e.clientY - selectionState.startY
		const distance = Math.sqrt(dx * dx + dy * dy)

		if (distance >= DRAG_THRESHOLD) {
			startActualDrag(ctx)
		}
		return
	}

	if (!selectionState.isDragging) return

	// Store latest event and schedule processing for next frame
	selectionState.pendingMouseEvent = e
	if (!selectionState.dragRafId) {
		selectionState.dragRafId = requestAnimationFrame(() => processDragUpdate(ctx))
	}
}

/**
 * Process the batched drag update (runs once per animation frame)
 */
function processDragUpdate<T>(ctx: GridHost<T>): void {
	const selectionState = stateOf(ctx)
	selectionState.dragRafId = null
	const e = selectionState.pendingMouseEvent
	if (!e) return
	selectionState.pendingMouseEvent = null

	// Find which cell the mouse is over
	const cellInfo = findCellAtPoint(ctx, e.clientX, e.clientY)
	const pos = cellInfo ? toVisual(ctx, cellInfo.colIndex) : -1
	if (cellInfo && pos >= 0 && (cellInfo.rowIndex !== selectionState.currentRowIndex || pos !== selectionState.currentColIndex)) {
		selectionState.currentRowIndex = cellInfo.rowIndex
		selectionState.currentColIndex = pos

		// Read border positions BEFORE writing CSS classes (avoids forced reflow)
		const borderPositions = computeRangeBorderPositions(ctx)

		// Write phase: update cell classes and border element
		updateCellHighlighting(ctx)
		renderRangeBorder(ctx, borderPositions)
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
	container?.classList.add('wg--selecting-cells')

	// Clear focused cell and row so focus outlines disappear immediately when drag begins
	const oldFocus = ctx[GRID_ENGINE].focusedCell
	ctx[GRID_ENGINE].clearFocusedCell()
	updateFocusVisual(ctx, oldFocus, null)

	// Blur the DOM element — mousedown gave it :focus, whose box-shadow persists until blur
	const focused = ctx.shadow.querySelector('.wg__cell:focus') as HTMLElement
	focused?.blur()

	// Clear focused row visual (tracked separately from cell focus)
	const focusedRowIndex = ctx[GRID_ENGINE].focusedRowIndex
	if (focusedRowIndex !== null) {
		const row = ctx.shadow.querySelector(`tr[data-row-index="${focusedRowIndex}"]`)
		row?.classList.remove('wg__row--focused')
		ctx[GRID_ENGINE].clearRowFocus()
	}

	// Apply cell highlighting immediately
	updateCellHighlighting(ctx)

	// Create range border (shown during drag, not just after)
	createRangeBorderDuringDrag(ctx)
}

/**
 * Add/remove .wg__cell--in-range class to cells as range changes during drag
 */
function updateCellHighlighting<T>(ctx: GridHost<T>): void {
	const { startRowIndex, startColIndex, currentRowIndex, currentColIndex } = stateOf(ctx)

	// Calculate current range
	const minRow = Math.min(startRowIndex, currentRowIndex)
	const maxRow = Math.max(startRowIndex, currentRowIndex)
	const minCol = Math.min(startColIndex, currentColIndex)
	const maxCol = Math.max(startColIndex, currentColIndex)

	// Remove class from all cells first
	const allCells = ctx.shadow.querySelectorAll('.wg__cell--in-range')
	allCells.forEach(cell => cell.classList.remove('wg__cell--in-range'))

	// Add class to cells in current range (visual positions -> data-col)
	for (let row = minRow; row <= maxRow; row++) {
		for (let pos = minCol; pos <= maxCol; pos++) {
			const cell = cellAt(ctx, row, pos)
			if (cell) {
				cell.classList.add('wg__cell--in-range')
			}
		}
	}
	reconcileSelectedAria(ctx)
}

/**
 * Handle mouse up - apply selection and cleanup
 */
function handleDocumentMouseUp<T>(ctx: GridHost<T>, e: MouseEvent): void {
	const selectionState = stateOf(ctx)

	// If still pending (no drag) in shift mode, create range from last clicked cell
	if (selectionState.isPending) {
		const isShiftMode = e.shiftKey && ctx[GRID_ENGINE].cellSelectionMode === 'shift'
		
		const startCol = toColumn(ctx, selectionState.startColIndex) ?? -1
		if (isShiftMode && ctx[GRID_ENGINE].lastClickedCell) {
			// Shift+click without drag - create range from last clicked cell
			handleCellShiftClick(ctx, selectionState.startRowIndex, startCol)
		} else {
			// Regular click - just remember the clicked cell (data-col) for future shift+click
			ctx[GRID_ENGINE].lastClickedCell = {
				rowIndex: selectionState.startRowIndex,
				colIndex: startCol
			}
		}
		cleanup(ctx)
		return
	}

	// If not dragging, nothing to do
	if (!selectionState.isDragging) return

	// The release point is final: apply the last move now — a mouseup in the same frame as
	// the moves before it (a fast drag; WebKit batches them) left the range at a stale cell
	selectionState.pendingMouseEvent = e
	if (selectionState.dragRafId) cancelAnimationFrame(selectionState.dragRafId)
	processDragUpdate(ctx)

	// Check if user returned to starting cell (no actual selection made)
	const returnedToStart =
		selectionState.startRowIndex === selectionState.currentRowIndex &&
		selectionState.startColIndex === selectionState.currentColIndex

	if (returnedToStart) {
		// User canceled selection by returning to start - restore focus, clear highlighting
		const allCells = ctx.shadow.querySelectorAll('.wg__cell--in-range')
		allCells.forEach(cell => cell.classList.remove('wg__cell--in-range'))
		reconcileSelectedAria(ctx)
		removeRangeBorder(ctx)

		// Restore focus on the start cell (was cleared when drag began)
		restoreStartFocus(ctx)

		cleanup(ctx)
	} else {
		// Actual multi-cell selection made - apply it (this clears focus)
		selectDraggedRange(ctx)
		cleanup(ctx)

		// Focus the container so keyboard shortcuts work
		// Use double RAF for reliable focus after all callbacks
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				const container = ctx.shadow.querySelector('.wg') as HTMLElement | null
				container?.focus({ preventScroll: true })
			})
		})
	}
}

/** Put focus back on the drag's start cell (focus uses the column index, not the visual position). */
function restoreStartFocus<T>(ctx: GridHost<T>): void {
	const { startRowIndex, startColIndex } = stateOf(ctx)
	const col = toColumn(ctx, startColIndex)
	if (col === undefined) return
	ctx[GRID_ENGINE].setFocusedCell(startRowIndex, col)
	updateFocusVisual(ctx, null, { rowIndex: startRowIndex, colIndex: col })
	focusCellElement(ctx, startRowIndex, col)
}

/**
 * Handle keydown - Escape cancels selection operation
 */
function handleDocumentKeyDown<T>(ctx: GridHost<T>, e: KeyboardEvent): void {
	if (e.key === 'Escape') {
		e.preventDefault()
		const selectionState = stateOf(ctx)

		// If dragging, restore focus on the start cell (was cleared when drag began)
		if (selectionState.isDragging) {
			const allCells = ctx.shadow.querySelectorAll('.wg__cell--in-range')
			allCells.forEach(cell => cell.classList.remove('wg__cell--in-range'))
			reconcileSelectedAria(ctx)
			removeRangeBorder(ctx)

			restoreStartFocus(ctx)
		}

		cleanup(ctx)
	}
}

/**
 * Find which cell is at a given point using elementFromPoint (O(1) hit-test).
 * `colIndex` is the cell's `data-col`.
 */
function findCellAtPoint<T>(ctx: GridHost<T>, x: number, y: number): { rowIndex: number; colIndex: number } | null {
	const element = ctx.shadow.elementFromPoint(x, y) as HTMLElement
	if (!element) return null

	const cell = element.closest('.wg__cell[data-row][data-col]') as HTMLElement
	if (!cell) return null

	const rowIndex = parseInt(cell.dataset.row || '-1', 10)
	const colIndex = parseInt(cell.dataset.col || '-1', 10)
	if (rowIndex >= 0 && colIndex >= 0) {
		return { rowIndex, colIndex }
	}
	return null
}

/**
 * Select the dragged cell range on the grid
 */
function selectDraggedRange<T>(ctx: GridHost<T>): void {
	const { startRowIndex, startColIndex, currentRowIndex, currentColIndex } = stateOf(ctx)

	// Get the columns
	const visualCols = ctx[GRID_ENGINE].visualColumns
	const startColumn = visualCols[startColIndex]?.column
	const endColumn = visualCols[currentColIndex]?.column

	if (!startColumn || !endColumn) return

	// Create the range
	const range: CellRange = {
		startRowIndex,
		startColIndex,
		endRowIndex: currentRowIndex,
		endColIndex: currentColIndex,
		startField: String(startColumn.field),
		endField: String(endColumn.field)
	}

	// Clear focused cell when creating selection (avoid visual conflict)
	ctx[GRID_ENGINE].clearFocusedCell()

	// Apply to grid
	ctx[GRID_ENGINE].selectCellRange(range)

	// Create persistent border
	createRangeBorder(ctx)
}

/**
 * Border position data computed from DOM reads (before any writes)
 */
interface BorderPositions {
	container: HTMLElement
	left: number
	top: number
	width: number
	height: number
}

/**
 * Compute range border positions from current selectionState (READ-ONLY, no DOM writes).
 * Call this BEFORE updateCellHighlighting to avoid forced reflow.
 */
function computeRangeBorderPositions<T>(ctx: GridHost<T>): BorderPositions | null {
	const { startRowIndex, startColIndex, currentRowIndex, currentColIndex } = stateOf(ctx)
	const container = ctx.shadow.querySelector('.wg') as HTMLElement
	if (!container) return null

	const minRow = Math.min(startRowIndex, currentRowIndex)
	const maxRow = Math.max(startRowIndex, currentRowIndex)
	const minCol = Math.min(startColIndex, currentColIndex)
	const maxCol = Math.max(startColIndex, currentColIndex)

	const startCell = cellAt(ctx, minRow, minCol)
	const endCell = cellAt(ctx, maxRow, maxCol)

	if (!startCell || !endCell) return null

	const containerRect = container.getBoundingClientRect()
	const startRect = startCell.getBoundingClientRect()
	const endRect = endCell.getBoundingClientRect()
	const scrollLeft = container.scrollLeft
	const scrollTop = container.scrollTop

	return {
		container,
		left: startRect.left - containerRect.left + scrollLeft - container.clientLeft,
		top: startRect.top - containerRect.top + scrollTop - container.clientTop,
		width: endRect.right - startRect.left,
		height: endRect.bottom - startRect.top
	}
}

/**
 * Render pre-computed border positions into the DOM (WRITE-ONLY).
 * Reuses existing border element when possible to avoid DOM churn.
 */
function renderRangeBorder<T>(ctx: GridHost<T>, positions: BorderPositions | null): void {
	if (!positions) {
		removeRangeBorder(ctx)
		return
	}
	const selectionState = stateOf(ctx)

	// Reuse existing border element to avoid remove/create DOM churn
	let border = selectionState.rangeBorder
	if (!border) {
		border = document.createElement('div')
		border.className = 'wg__cell-range-border'
		positions.container.appendChild(border)
		selectionState.rangeBorder = border
	}

	border.style.left = `${positions.left}px`
	border.style.top = `${positions.top}px`
	border.style.width = `${positions.width}px`
	border.style.height = `${positions.height}px`
}

/**
 * Create range border during drag (combined read+write for initial creation)
 */
function createRangeBorderDuringDrag<T>(ctx: GridHost<T>): void {
	const positions = computeRangeBorderPositions(ctx)
	renderRangeBorder(ctx, positions)
}

/**
 * Create persistent range border (after selection complete)
 */
export function createRangeBorder<T>(ctx: GridHost<T>): void {
	// Remove existing border
	removeRangeBorder(ctx)

	const range = ctx[GRID_ENGINE].selectedCellRange
	if (!range) return

	const container = ctx.shadow.querySelector('.wg') as HTMLElement
	if (!container) return

	const { startRowIndex, endRowIndex, startColIndex, endColIndex } = range
	const minRow = Math.min(startRowIndex, endRowIndex)
	const maxRow = Math.max(startRowIndex, endRowIndex)
	const minCol = Math.min(startColIndex, endColIndex)
	const maxCol = Math.max(startColIndex, endColIndex)

	// Find the bounding cells (visual positions -> data-col)
	const startCell = cellAt(ctx, minRow, minCol)
	const endCell = cellAt(ctx, maxRow, maxCol)

	if (!startCell || !endCell) return

	const containerRect = container.getBoundingClientRect()
	const startRect = startCell.getBoundingClientRect()
	const endRect = endCell.getBoundingClientRect()

	// Account for scroll and container border
	// getBoundingClientRect measures from border edge, but position:absolute is from padding edge
	const scrollLeft = container.scrollLeft
	const scrollTop = container.scrollTop

	const left = startRect.left - containerRect.left + scrollLeft - container.clientLeft
	const top = startRect.top - containerRect.top + scrollTop - container.clientTop
	const width = endRect.right - startRect.left
	const height = endRect.bottom - startRect.top

	// Create border
	const border = document.createElement('div')
	border.className = 'wg__cell-range-border'
	border.style.left = `${left}px`
	border.style.top = `${top}px`
	border.style.width = `${width}px`
	border.style.height = `${height}px`
	container.appendChild(border)

	stateOf(ctx).rangeBorder = border
}

/**
 * Update range border position (e.g., on scroll)
 */
export function updateRangeBorder<T>(ctx: GridHost<T>): void {
	const selectionState = stateOf(ctx)
	if (!selectionState.rangeBorder) return
	// Remove and recreate (simpler than recalculating)
	removeRangeBorder(ctx)
	
	// If dragging, use drag state; otherwise use saved range
	if (selectionState.isDragging) {
		createRangeBorderDuringDrag(ctx)
	} else {
		createRangeBorder(ctx)
	}
}

/**
 * Remove the persistent range border
 */
export function removeRangeBorder<T>(ctx: GridHost<T>): void {
	const selectionState = stateOf(ctx)
	if (selectionState.rangeBorder) {
		selectionState.rangeBorder.remove()
		selectionState.rangeBorder = null
	}
}

/**
 * Cleanup after selection operation
 */
function cleanup<T>(ctx: GridHost<T>): void {
	// Remove cell highlighting classes (keep for final selection)
	// Classes will remain on cells for the final selected range
	
	// Remove selecting class
	const container = ctx.shadow.querySelector('.wg')
	container?.classList.remove('wg--selecting-cells')

	// Cancel pending rAF
	const selectionState = stateOf(ctx)
	if (selectionState.dragRafId) {
		cancelAnimationFrame(selectionState.dragRafId)
	}

	// Remove document listeners
	selectionState.detach?.()

	// Reset state (keep border for final selection)
	Object.assign(selectionState, {
		isPending: false,
		isDragging: false,
		startRowIndex: -1,
		startColIndex: -1,
		startX: 0,
		startY: 0,
		currentRowIndex: -1,
		currentColIndex: -1,
		pendingMouseEvent: null,
		dragRafId: null,
		detach: null
	})
}

// =============================================================================
// Range extension from the focused cell (Shift+Arrow / Shift+Home/End /
// Ctrl+Shift+Arrow, and Shift+click in 'click' mode)
// =============================================================================
// The focused cell is the anchor: it keeps focus, the other corner moves.
// Arguments / focus use `data-col` values; the stored range uses visual
// positions (like the drag path); moves step through the visual column order.

/**
 * Select the range from the focused cell (anchor) to (rowIndex, colIndex).
 * Target == anchor → the range is cleared. Returns false when there is nothing
 * to anchor on (no focused cell) or cell selection is disabled.
 */
export function extendCellRangeTo<T>(ctx: GridHost<T>, rowIndex: number, colIndex: number): boolean {
	const engine = ctx[GRID_ENGINE]
	if (engine.cellSelectionMode === 'none') return false
	const anchor = engine.focusedCell
	if (!anchor) return false
	const visualCols = engine.visualColumns
	const startPos = engine.visualIndexOfColumn(anchor.colIndex)
	const endPos = engine.visualIndexOfColumn(colIndex)
	const startColumn = visualCols[startPos]?.column
	const endColumn = visualCols[endPos]?.column
	if (!startColumn || !endColumn) return false

	if (rowIndex === anchor.rowIndex && colIndex === anchor.colIndex) {
		if (engine.selectedCellRange) {
			engine.clearCellSelection()
			removeRangeBorder(ctx)
		}
		return true
	}
	// Row / column selections give way to the cell range (selectCellRange clears rows)
	if (engine.selectedColumns.length > 0) engine.clearColumnSelection()
	engine.selectCellRange({
		startRowIndex: anchor.rowIndex,
		startColIndex: startPos,
		endRowIndex: rowIndex,
		endColIndex: endPos,
		startField: String(startColumn.field),
		endField: String(endColumn.field)
	})
	// Border now (the cells are in the DOM); the render re-positions it
	createRangeBorder(ctx)
	return true
}

/** Keys that move the range's free corner (with Shift). */
export function isRangeExtensionKey(e: KeyboardEvent): boolean {
	return e.shiftKey && !e.altKey &&
		['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
}

/**
 * Shift+Arrow grows / shrinks the range by one cell, Ctrl(Cmd)+Shift+Arrow goes
 * to the data edge, Shift+Home / End to the row start / end. Returns true when
 * handled (the caller prevents the default).
 */
export function extendCellRangeByKey<T>(ctx: GridHost<T>, e: KeyboardEvent): boolean {
	const engine = ctx[GRID_ENGINE]
	const anchor = engine.focusedCell
	if (!anchor || engine.cellSelectionMode === 'none') return false

	// The free corner: the current range's end when it is anchored here, else the anchor
	const range = engine.selectedCellRange
	const anchorPos = engine.visualIndexOfColumn(anchor.colIndex)
	if (anchorPos < 0) return false
	const isAnchoredHere = !!range && range.startRowIndex === anchor.rowIndex && range.startColIndex === anchorPos
	let row = isAnchoredHere ? range!.endRowIndex : anchor.rowIndex

	// Range columns are visual positions; `order` maps them back to data-col
	const order = engine.visualColumns.map(v => v.originalIndex)
	let pos = isAnchoredHere ? range!.endColIndex : anchorPos
	if (pos < 0 || pos >= order.length) return false
	const lastPos = order.length - 1

	// Data rows only (the new empty row is not part of a range)
	const count = engine.displayItems.length
	let minRow = 0
	let maxRow = count - 1
	if (maxRow >= 0 && engine.isEmptyRowIndex(maxRow)) maxRow--
	if (count > 0 && engine.isEmptyRowIndex(0)) minRow = 1
	if (maxRow < minRow) return false

	const isToEdge = e.ctrlKey || e.metaKey
	switch (e.key) {
		case 'ArrowUp': row = isToEdge ? minRow : Math.max(minRow, row - 1); break
		case 'ArrowDown': row = isToEdge ? maxRow : Math.min(maxRow, row + 1); break
		case 'ArrowLeft': pos = isToEdge ? 0 : Math.max(0, pos - 1); break
		case 'ArrowRight': pos = isToEdge ? lastPos : Math.min(lastPos, pos + 1); break
		case 'Home': pos = 0; break
		case 'End': pos = lastPos; break
		default: return false
	}
	const col = order[pos]
	if (!extendCellRangeTo(ctx, row, col)) return false

	// Keep the moving corner in view (the anchor keeps focus). Virtual scroll: the corner's row
	// is rendered + scrolled to now (it may be past the window); the cell reveal (horizontal)
	// follows the range render.
	const target = { rowIndex: row, field: fieldAt(ctx, col) }
	const state = prepareRowReveal(ctx, target, 'keyboard')
	requestAnimationFrame(() => {
		const cell = ctx.shadow.querySelector(`td.wg__cell[data-row="${row}"][data-col="${col}"]`) as HTMLElement | null
		if (cell) completeCellReveal(ctx, cell, target, 'keyboard', state)
	})
	return true
}
