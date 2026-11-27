// =============================================================================
// Table-level keydown router
// =============================================================================
// Top-of-chain dispatcher for every keydown that bubbles out to the <table>:
//
//  0. Shift+F10 / the ContextMenu key on a focused (not editing) cell open the
//     cell context menu below it, first item focused (core /menu keyboard).
//     Then widget cells (navigation/widget-cell.ts): keys on the lead row-action
//     cells and on controls inside cells (Tab cycles them, Escape → cell).
//  1. Tree expand / collapse via Ctrl/Cmd + ArrowLeft / ArrowRight.
//     Runs BEFORE the pipeline because the pipeline swallows plain arrow
//     keys for cell-focus navigation regardless of editTrigger, which would
//     also consume the modified arrow. Mirrors the chevron + dblclick paths.
//     After toggling, focus is restored to the row whose tree path stays
//     visible (same path for expand/same-row-collapse, ancestor for
//     ancestor-walk collapse).
//  2. User row / range shortcuts on a focused cell.
//  3. The action pipeline (`pipelineAdapter.tryHandleKeyDown`) — the ONE path
//     for every built-in cell / editor key (navigation, edit start / commit /
//     cancel, Delete, Ctrl+C, type-to-edit) in every editTrigger mode. When
//     it claims the event, we stop.
//  4. Datepicker passthrough — let navigation keys bubble to the picker's
//     own document-level handler so it can drive its calendar.
//  5. Residual editor keys — `handleEditorKeyDown` (select type-to-search).
//  6. Residual cell keys — `handleCellKeyDown` (Ctrl/Cmd+G, Enter on text
//     columns, Escape, Ctrl/Cmd+Delete).

import type { GridHost } from '../grid-context.js'
import { moveFocus, handleCellKeyDown } from '../navigation/index.js'
import { tryCellShortcuts } from '../navigation/cell-keydown.js'
import { handleEditorKeyDown } from '../editing/index.js'
import { openCellMenuFromKeyboard } from '../contextmenu/index.js'
import { handleWidgetCellKeyDown } from '../navigation/widget-cell.js'
import { GRID_ENGINE } from '../grid-context.js'
import { isImeEnter } from '@keenmate/web-components-core'

/**
 * Top-level keydown router on the table. Sits in front of the cell + editor
 * keydown handlers, and intercepts tree shortcuts + action pipeline + the
 * datepicker passthrough first.
 */
export function handleTableKeyDown<T>(ctx: GridHost<T>, e: Event): void {
	const target = e.target as HTMLElement
	const ke = e as KeyboardEvent

	// A key that belongs to an IME composition (the Enter / arrows confirming a candidate in a cell
	// editor) is the IME's: no commit, no navigation (C-CA-30, core isImeEnter)
	if (isImeEnter(ke)) return

	// Shift+F10 / the ContextMenu key → the focused cell's context menu
	if (
		(ke.key === 'ContextMenu' || (ke.key === 'F10' && ke.shiftKey && !ke.ctrlKey && !ke.metaKey && !ke.altKey)) &&
		target.closest('.wg__cell') && !target.matches('input, textarea, select, [contenteditable="true"]')
	) {
		if (openCellMenuFromKeyboard(ctx)) {
			e.preventDefault()
			e.stopPropagation()
		}
		return
	}

	// Widget cells / in-cell widgets (row actions, renderCellCallback controls): Enter / F2 into
	// the widgets, Tab cycles them, Escape back to the cell, arrows through the lead cells
	if (handleWidgetCellKeyDown(ctx, ke)) return

	// Tree shortcuts (Ctrl/Cmd + ArrowLeft/Right) run BEFORE pipelineAdapter
	// because the pipeline consumes plain arrow keys for cell-focus navigation
	// (regardless of editTrigger), which would swallow the modified arrow too.
	// Direct grid-method calls — same as chevron click and dblclick paths.
	if (
		ctx[GRID_ENGINE].isTreeMode &&
		ctx[GRID_ENGINE].focusedCell &&
		!ctx[GRID_ENGINE].editingCell &&
		(ke.ctrlKey || ke.metaKey) && !ke.shiftKey &&  // Ctrl+Shift+Arrow extends a cell range
		(ke.key === 'ArrowLeft' || ke.key === 'ArrowRight')
	) {
		const { rowIndex, colIndex } = ctx[GRID_ENGINE].focusedCell
		const item = ctx[GRID_ENGINE].displayItems[rowIndex]
		const info = item ? ctx[GRID_ENGINE].getRowTreeInfo(item) : null
		if (info) {
			e.preventDefault()
			e.stopPropagation()
			// Compute which path's row should hold focus AFTER the toggle. For
			// same-row expand/collapse it's `info.path` (the row itself stays
			// in displayItems at some index). For ancestor-walk collapse it's
			// the ancestor (the focused row is about to be hidden).
			let targetPath: string | null = null
			if (ke.key === 'ArrowRight') {
				if (info.hasChildren && !ctx[GRID_ENGINE].isPathExpanded(info.path)) {
					ctx[GRID_ENGINE].toggleRowExpanded(info.path)
					targetPath = info.path
				}
			} else {
				if (info.hasChildren && ctx[GRID_ENGINE].isPathExpanded(info.path)) {
					ctx[GRID_ENGINE].toggleRowExpanded(info.path)
					targetPath = info.path
				} else {
					const ancestor = ctx[GRID_ENGINE].findNearestExpandedAncestor(info.path)
					if (ancestor !== null) {
						ctx[GRID_ENGINE].toggleRowExpanded(ancestor)
						targetPath = ancestor
					}
				}
			}
			// Restore focus after the render. toggleRowExpanded queues a
			// microtask render; ours queues after it, so displayItems is fresh
			// and the new <td> exists when moveFocus tries to focus it.
			if (targetPath !== null) {
				const path = targetPath
				queueMicrotask(() => {
					const idx = ctx[GRID_ENGINE].displayItems
						.findIndex(it => ctx[GRID_ENGINE].getRowTreeInfo(it)?.path === path)
					if (idx >= 0) {
						moveFocus(ctx, idx, colIndex)
					}
				})
			}
			return
		}
	}

	// User shortcuts on a focused cell win over the pipeline's / grid's own keys
	if (target.matches('.wg__cell[data-col]') && !ctx[GRID_ENGINE].editingCell) {
		const rowIndex = parseInt(target.dataset.row || '0', 10)
		const colIndex = parseInt(target.dataset.col || '0', 10)
		if (tryCellShortcuts(ctx, e as KeyboardEvent, rowIndex, colIndex)) return
	}

	// Try action pipeline first (handles 'always' editTrigger mode)
	if (ctx.pipelineAdapter?.tryHandleKeyDown(e as KeyboardEvent)) {
		return
	}

	// If datepicker is open, let navigation keys bubble to datepicker's document handler
	if (ctx.datepicker) {
		const key = (e as KeyboardEvent).key
		const datepickerKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', 'Escape', 'Tab']
		if (datepickerKeys.includes(key)) {
			return
		}
	}

	if (target.matches('.wg__editor, .wg__combobox-input, .wg__autocomplete-input, .wg__date-input')) {
		handleEditorKeyDown(ctx, e as KeyboardEvent, target)
		return
	}
	if (target.matches('.wg__cell[data-col]')) {
		const rowIndex = parseInt(target.dataset.row || '0', 10)
		const colIndex = parseInt(target.dataset.col || '0', 10)
		handleCellKeyDown(ctx, e as KeyboardEvent, rowIndex, colIndex)
	}
}
