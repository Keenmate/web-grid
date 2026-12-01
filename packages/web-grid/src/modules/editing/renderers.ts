// =============================================================================
// Cell Editor Renderers
// Render HTML for each editor type
// =============================================================================

import { escapeHtml, renderIcon } from '@keenmate/web-components-core'
import { GRID_ICONS } from '../../icons.js'
import type { Column } from '../../types.js'
import type { GridHost } from '../grid-context.js'
import { getOptionDisplayValue, getOptionValue, withEmptyOption } from '../dropdown/index.js'
import { GRID_ENGINE } from '../grid-context.js'

/**
 * Render the appropriate editor for a cell. Every editor is `tabindex="-1"`: the grid is ONE
 * tab stop (roving tabindex on the cells) — the grid focuses an editor itself (arrows into an
 * `editTrigger: 'always'` cell, F2 / Enter / typing), and Tab in an editor is the grid's
 * (save + next editable cell), so an editor is never a tab stop of its own.
 */
export function renderCellEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	colIndex: number,
	column: Column<T>
): string {
	const field = String(column.field)
	const item = ctx[GRID_ENGINE].displayItems[rowIndex]
	const currentValue = ctx[GRID_ENGINE].getCellRawValue(item, rowIndex, field)
	const editor = column.editor || 'text'

	switch (editor) {
		case 'checkbox':
			return renderCheckboxEditor(ctx, rowIndex, field, currentValue, column)
		case 'number':
			return renderNumberEditor(ctx, rowIndex, field, currentValue, column)
		case 'date':
			return renderDateEditor(ctx, rowIndex, field, currentValue, column)
		case 'select':
			return renderSelectEditor(ctx, rowIndex, field, currentValue, column)
		case 'combobox':
			return renderComboboxEditor(ctx, rowIndex, field, currentValue, column)
		case 'autocomplete':
			return renderAutocompleteEditor(ctx, rowIndex, field, currentValue, column)
		case 'custom':
			return renderCustomEditor(ctx, rowIndex, field, currentValue, column)
		case 'text':
		default:
			return renderTextEditor(ctx, rowIndex, field, currentValue, column)
	}
}

/**
 * Get vertical alignment CSS class for editor positioning
 */
function getVerticalAlignClass<T>(column: Column<T>): string {
	const vAlign = column.verticalAlign || 'middle'
	return `wg__editor--valign-${vAlign}`
}

/**
 * Render text input editor
 */
export function renderTextEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery
	// If user typed a character to start editing, use that as initial value
	const strValue = initialQuery !== undefined ? initialQuery : (value != null ? String(value) : '')
	const vAlignClass = getVerticalAlignClass(column)

	return `
		<input tabindex="-1"
			type="text"
			class="wg__editor wg__editor--text ${vAlignClass}"
			value="${escapeHtml(strValue)}"
			data-row="${rowIndex}"
			data-field="${escapeHtml(String(field))}"
			${opts.maxLength ? `maxlength="${opts.maxLength}"` : ''}
			${opts.placeholder ? `placeholder="${escapeHtml(opts.placeholder)}"` : ''}
			${opts.pattern ? `pattern="${escapeHtml(opts.pattern)}"` : ''}
		/>
	`
}

/**
 * Render number input editor
 */
export function renderNumberEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery
	// If user typed a digit to start editing, use that as initial value; else the value in the
	// grid's locale without grouping (`1234,50` in `de` / `cs`) — parsed back the same way on commit
	const numValue = initialQuery !== undefined ? initialQuery : (value != null ? ctx[GRID_ENGINE].formatNumberValue(value, column, false) : '')
	const vAlignClass = getVerticalAlignClass(column)

	// type="text" keeps caret control; min / max / step mirror the editorOptions for
	// assistive tech and styling — the value itself is checked by engine.commitEdit
	// (modules/editing/value-parse.ts: strict locale parse, decimalPlaces rounds, min / max /
	// allowNegative reject).
	const min = opts.min ?? (opts.allowNegative === false ? 0 : undefined)
	const step = opts.step ?? (opts.decimalPlaces != null ? 10 ** -opts.decimalPlaces : undefined)
	return `
		<input tabindex="-1"
			type="text"
			inputmode="decimal"
			class="wg__editor wg__editor--number ${vAlignClass}"
			value="${escapeHtml(numValue)}"
			data-row="${rowIndex}"
			data-field="${escapeHtml(String(field))}"
			${min != null ? `min="${min}"` : ''}
			${opts.max != null ? `max="${opts.max}"` : ''}
			${step != null ? `step="${step}"` : ''}
		/>
	`
}

/**
 * Render date input editor with custom datepicker
 */
export function renderDateEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery

	// Convert value to display format
	const dateValue = toDateInputValue(value)
	// If user typed a character to start editing, use that as initial value
	const displayValue = initialQuery !== undefined ? initialQuery : formatDateForDisplay(value, opts.dateFormat)

	return `
		<div class="wg__editor wg__editor--date" data-row="${rowIndex}" data-field="${escapeHtml(String(field))}">
			<input tabindex="-1"
				type="text"
				class="wg__date-input"
				value="${escapeHtml(displayValue)}"
				data-row="${rowIndex}"
				data-field="${escapeHtml(String(field))}"
				data-date-value="${dateValue}"
				data-output-format="${opts.outputFormat || 'iso'}"
				data-date-format="${opts.dateFormat || 'YYYY-MM-DD'}"
				${opts.minDate ? `data-min-date="${toDateInputValue(opts.minDate)}"` : ''}
				${opts.maxDate ? `data-max-date="${toDateInputValue(opts.maxDate)}"` : ''}
				placeholder="${escapeHtml(opts.dateFormat || 'YYYY-MM-DD')}"
			/>
			<button type="button" class="wg__date-trigger" tabindex="-1">
				${renderIcon('calendar', { prefix: 'wg', host: ctx.shadow.host, defaults: GRID_ICONS })}
			</button>
		</div>
	`
}

/**
 * Format date value for display in the input
 */
function formatDateForDisplay(value: unknown, format?: string): string {
	if (!value) return ''

	let date: Date | null = null

	if (value instanceof Date) {
		date = value
	} else if (typeof value === 'number') {
		date = new Date(value)
	} else if (typeof value === 'string') {
		date = new Date(value)
	}

	if (!date || isNaN(date.getTime())) return ''

	// Format according to specified format or default to YYYY-MM-DD
	const fmt = format || 'YYYY-MM-DD'
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')

	return fmt
		.replace('YYYY', String(year))
		.replace('YY', String(year).slice(-2))
		.replace('MM', month)
		.replace('DD', day)
}

/**
 * Convert various date formats to YYYY-MM-DD string for date input
 */
function toDateInputValue(value: unknown): string {
	if (!value) return ''

	let date: Date | null = null

	if (value instanceof Date) {
		date = value
	} else if (typeof value === 'number') {
		// Timestamp
		date = new Date(value)
	} else if (typeof value === 'string') {
		// ISO string or other date string
		date = new Date(value)
	}

	if (!date || isNaN(date.getTime())) return ''

	// Format as YYYY-MM-DD
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${year}-${month}-${day}`
}

/**
 * Render checkbox editor
 */
export function renderCheckboxEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	// If explicit trueValue is set, use strict comparison; otherwise use truthiness
	const isChecked = opts.trueValue !== undefined
		? value === opts.trueValue
		: Boolean(value)

	return `
		<input tabindex="-1"
			type="checkbox"
			class="wg__editor wg__editor--checkbox"
			${isChecked ? 'checked' : ''}
			data-row="${rowIndex}"
			data-field="${escapeHtml(String(field))}"
			data-true-value="${escapeHtml(JSON.stringify(opts.trueValue ?? true))}"
			data-false-value="${escapeHtml(JSON.stringify(opts.falseValue ?? false))}"
		/>
	`
}

/**
 * Render select dropdown editor (custom trigger like v3, not native select)
 */
export function renderSelectEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const displayValue = getOptionDisplayValue(value, opts.options || [], opts)
	const options = withEmptyOption(opts.options || [], opts, opts.labels?.['labels.emptyOption'] ?? ctx[GRID_ENGINE].labels['labels.emptyOption'])
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery

	// Initialize dropdown options for select
	ctx.dropdown.setOptions(options)
	// Store initial query for filtering when dropdown opens
	ctx.dropdown.setFilterText(initialQuery || '')
	ctx.dropdown.setHighlightedIndex(options.findIndex(opt => getOptionValue(opt, opts) === value))
	if (ctx.dropdown.highlightedIndex < 0 && options.length > 0) {
		ctx.dropdown.setHighlightedIndex(0)
	}

	return `
		<div
			class="wg__editor wg__editor--select wg__select-trigger"
			tabindex="-1"
			role="combobox"
			aria-haspopup="listbox"
			data-row="${rowIndex}"
			data-field="${escapeHtml(String(field))}"
			data-value="${escapeHtml(String(value ?? ''))}"
		>
			<span class="wg__select-value">${escapeHtml(displayValue)}</span>
			<span class="wg__select-toggle">▼</span>
		</div>
	`
}

/**
 * Render combobox editor (filterable dropdown)
 */
export function renderComboboxEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const displayValue = getOptionDisplayValue(value, opts.options || [], opts)
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery
	const options = initialQuery ? (opts.options || []) : withEmptyOption(opts.options || [], opts, opts.labels?.['labels.emptyOption'] ?? ctx[GRID_ENGINE].labels['labels.emptyOption'])

	// If user typed a character to start editing, use that as initial value
	const inputValue = initialQuery !== undefined ? initialQuery : displayValue

	// Initialize dropdown options
	ctx.dropdown.setOptions(options)
	ctx.dropdown.setFilterText(inputValue)
	ctx.dropdown.setHighlightedIndex(options.length > 0 ? 0 : -1)

	return `
		<div class="wg__editor wg__editor--combobox" data-row="${rowIndex}" data-field="${escapeHtml(String(field))}">
			<input tabindex="-1"
				type="text"
				class="wg__combobox-input"
				value="${escapeHtml(inputValue)}"
				data-row="${rowIndex}"
				data-field="${escapeHtml(String(field))}"
			/>
			<span class="wg__combobox-toggle">▼</span>
		</div>
	`
}

/**
 * Render autocomplete editor (async search dropdown)
 */
export function renderAutocompleteEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	const opts = column.editorOptions || {}
	const displayValue = getOptionDisplayValue(value, opts.initialOptions || opts.options || [], opts)
	const initialQuery = ctx[GRID_ENGINE].editingCell?.initialSearchQuery
	const initialOptions = initialQuery ? (opts.initialOptions || opts.options || []) : withEmptyOption(opts.initialOptions || opts.options || [], opts, opts.labels?.['labels.emptyOption'] ?? ctx[GRID_ENGINE].labels['labels.emptyOption'])

	// If user typed a character to start editing, use that as initial value
	const inputValue = initialQuery !== undefined ? initialQuery : displayValue

	// Initialize dropdown options
	ctx.dropdown.setOptions(initialOptions)
	ctx.dropdown.setFilterText(inputValue)
	ctx.dropdown.setHighlightedIndex(initialOptions.length > 0 ? 0 : -1)

	return `
		<div class="wg__editor wg__editor--autocomplete" data-row="${rowIndex}" data-field="${escapeHtml(String(field))}">
			<input tabindex="-1"
				type="text"
				class="wg__autocomplete-input"
				value="${escapeHtml(inputValue)}"
				placeholder="${escapeHtml(opts.placeholder || '')}"
				data-row="${rowIndex}"
				data-field="${escapeHtml(String(field))}"
			/>
			<span class="wg__combobox-toggle">▼</span>
			<span class="wg__loading-indicator" hidden></span>
		</div>
	`
}

/**
 * Render custom editor placeholder
 * The actual editing UI is provided by renderEditorCallback
 */
export function renderCustomEditor<T>(
	ctx: GridHost<T>,
	rowIndex: number,
	field: string,
	value: unknown,
	column: Column<T>
): string {
	// Format the display value
	const row = ctx[GRID_ENGINE].displayItems[rowIndex]
	const displayValue = column.getDisplayValueCallback && row !== undefined
		? column.getDisplayValueCallback(Object.assign(ctx[GRID_ENGINE].cellCtx(row, rowIndex, column), { value }))
		: (value != null ? String(value) : '')

	return `
		<div
			class="wg__editor wg__editor--custom"
			tabindex="-1"
			data-row="${rowIndex}"
			data-field="${escapeHtml(String(field))}"
		>
			<span class="wg__custom-value">${escapeHtml(displayValue)}</span>
		</div>
	`
}
