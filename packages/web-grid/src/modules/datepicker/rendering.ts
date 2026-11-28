// =============================================================================
// Date Picker Rendering
// Calendar grid, header, rolling selector rendering
// =============================================================================

import { escapeHtml, renderIcon, scrollIntoContainer } from '@keenmate/web-components-core'
import { GRID_ICONS } from '../../icons.js'
import type { DatePickerLabels, DatePickerOptions, DatePickerState, LocaleStrings, FormatSpec } from './types.js'
import { DEFAULT_DATEPICKER_LABELS, DEFAULT_LOCALE_STRINGS } from './types.js'
import { toISODateString, isSameDay, isToday, getDaysInMonth, getFirstDayOfMonth, normalizeDate } from './formatting.js'

/**
 * Parse year range string to min/max values
 */
export function parseYearRange(range: string | undefined, currentYear: number): { min: number; max: number } {
	if (!range) {
		// Default: current year ± 10
		return { min: currentYear - 10, max: currentYear + 10 }
	}

	if (range.includes('-')) {
		const [minStr, maxStr] = range.split('-')
		return { min: parseInt(minStr, 10), max: parseInt(maxStr, 10) }
	}

	const year = parseInt(range, 10)
	return { min: year, max: year }
}

/**
 * Render the complete date picker structure
 */
export function renderDatePicker(
	state: DatePickerState,
	options: DatePickerOptions,
	localeStrings: LocaleStrings = DEFAULT_LOCALE_STRINGS
): string {
	const labels = datePickerLabels(options)
	const headerHtml = renderHeader(state, localeStrings, options.iconHost ?? null, labels)
	const rollingSelectorHtml = renderRollingSelector(state, options, localeStrings)
	const calendarHtml = renderCalendarGrid(state, options, localeStrings)
	const footerHtml = options.showTodayButton !== false ? renderFooter(labels) : ''

	return `
		<div class="wg-datepicker">
			<div class="wg-datepicker__header">
				${headerHtml}
			</div>
			<div class="wg-datepicker__rolling-selector${state.rollingSelectorOpen ? ' wg-datepicker__rolling-selector--visible' : ''}">
				${rollingSelectorHtml}
			</div>
			<div class="wg-datepicker__calendar${state.rollingSelectorOpen ? ' wg-datepicker__calendar--hidden' : ''}">
				${calendarHtml}
			</div>
			${footerHtml}
		</div>
	`
}

/** The picker's texts: the options' labels over the English fallbacks. */
export function datePickerLabels(options: DatePickerOptions): DatePickerLabels {
	return { ...DEFAULT_DATEPICKER_LABELS, ...options.labels }
}

/** The first day of the week (0 = Sunday … 6 = Saturday); anything else → Sunday. */
function weekStartOf(options: DatePickerOptions): number {
	const day = options.weekStartDay
	return typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6 ? day : 0
}

/**
 * Render the header with month/year display and navigation
 */
export function renderHeader(
	state: DatePickerState,
	localeStrings: LocaleStrings,
	iconHost: Element | null = null,
	labels: DatePickerLabels = DEFAULT_DATEPICKER_LABELS
): string {
	const monthName = localeStrings.monthNames[state.viewMonth]

	return `
		<button type="button" class="wg-datepicker__nav wg-datepicker__nav--prev" data-action="prev-month" aria-label="${escapeHtml(labels.previousMonth)}">
			${renderNavIcon('prev-month', iconHost)}
		</button>
		<button type="button" class="wg-datepicker__month-year" data-action="toggle-rolling">
			${monthName} ${state.viewYear}
		</button>
		<button type="button" class="wg-datepicker__nav wg-datepicker__nav--next" data-action="next-month" aria-label="${escapeHtml(labels.nextMonth)}">
			${renderNavIcon('next-month', iconHost)}
		</button>
	`
}

/**
 * Render the rolling month/year selector
 */
export function renderRollingSelector(
	state: DatePickerState,
	options: DatePickerOptions,
	localeStrings: LocaleStrings
): string {
	const yearRange = parseYearRange(options.rollingYearRange, new Date().getFullYear())

	// Render years
	let yearsHtml = ''
	for (let year = yearRange.min; year <= yearRange.max; year++) {
		const selected = year === state.viewYear ? ' wg-datepicker__rolling-item--selected' : ''
		yearsHtml += `<div class="wg-datepicker__rolling-item${selected}" data-year="${year}">${year}</div>`
	}

	// Render months
	let monthsHtml = ''
	for (let month = 0; month < 12; month++) {
		const selected = month === state.viewMonth ? ' wg-datepicker__rolling-item--selected' : ''
		monthsHtml += `<div class="wg-datepicker__rolling-item${selected}" data-month="${month}">${localeStrings.monthNamesShort[month]}</div>`
	}

	return `
		<div class="wg-datepicker__rolling-lists">
			<div class="wg-datepicker__rolling-list" data-list="months">
				${monthsHtml}
			</div>
			<div class="wg-datepicker__rolling-list" data-list="years">
				${yearsHtml}
			</div>
		</div>
	`
}

/**
 * Render the calendar grid (weekdays + days)
 */
export function renderCalendarGrid(
	state: DatePickerState,
	options: DatePickerOptions,
	localeStrings: LocaleStrings
): string {
	const weekdaysHtml = renderWeekdays(localeStrings, weekStartOf(options))
	const daysHtml = renderDays(state, options)

	return `
		<div class="wg-datepicker__weekdays">
			${weekdaysHtml}
		</div>
		<div class="wg-datepicker__days">
			${daysHtml}
		</div>
	`
}

/**
 * Render weekday headers
 */
export function renderWeekdays(localeStrings: LocaleStrings, weekStartDay = 0): string {
	const names = localeStrings.weekdayNamesShort  // Sunday-first
	return Array.from({ length: 7 }, (_, i) => names[(weekStartDay + i) % 7])
		.map(day => `<div class="wg-datepicker__weekday">${escapeHtml(day)}</div>`)
		.join('')
}

/**
 * Render the day cells for the current month view
 */
export function renderDays(
	state: DatePickerState,
	options: DatePickerOptions
): string {
	const { viewYear, viewMonth, selectedDate, focusedDate } = state
	const minDate = options.minDate ? normalizeDate(options.minDate) : null
	const maxDate = options.maxDate ? normalizeDate(options.maxDate) : null

	// Leading cells: how far the 1st sits from the week's first day
	const firstDayOfMonth = (getFirstDayOfMonth(viewYear, viewMonth) - weekStartOf(options) + 7) % 7
	const daysInMonth = getDaysInMonth(viewYear, viewMonth)
	const daysInPrevMonth = getDaysInMonth(viewYear, viewMonth - 1)

	// Previous month dates
	const prevMonthDate = new Date(viewYear, viewMonth - 1, 1)
	const prevYear = prevMonthDate.getFullYear()
	const prevMonth = prevMonthDate.getMonth()

	// Next month dates
	const nextMonthDate = new Date(viewYear, viewMonth + 1, 1)
	const nextYear = nextMonthDate.getFullYear()
	const nextMonth = nextMonthDate.getMonth()

	// Collect all days
	const days: Array<{
		date: Date
		day: number
		isOtherMonth: boolean
	}> = []

	// Previous month days (fill leading cells)
	for (let i = firstDayOfMonth - 1; i >= 0; i--) {
		const day = daysInPrevMonth - i
		days.push({
			date: new Date(prevYear, prevMonth, day),
			day,
			isOtherMonth: true
		})
	}

	// Current month days
	for (let day = 1; day <= daysInMonth; day++) {
		days.push({
			date: new Date(viewYear, viewMonth, day),
			day,
			isOtherMonth: false
		})
	}

	// Next month days (fill trailing cells to complete last row)
	const totalCells = Math.ceil((firstDayOfMonth + daysInMonth) / 7) * 7
	const remainingCells = totalCells - days.length
	for (let day = 1; day <= remainingCells; day++) {
		days.push({
			date: new Date(nextYear, nextMonth, day),
			day,
			isOtherMonth: true
		})
	}

	// Generate HTML
	let html = ''
	for (const dayData of days) {
		const classes = ['wg-datepicker__day']

		if (dayData.isOtherMonth) {
			classes.push('wg-datepicker__day--other-month')
		}

		// Check if disabled (outside min/max range)
		const isDisabled = isDateDisabled(dayData.date, minDate, maxDate)
		if (isDisabled) {
			classes.push('wg-datepicker__day--disabled')
		}

		// Today
		if (isToday(dayData.date)) {
			classes.push('wg-datepicker__day--today')
		}

		// Selected
		if (isSameDay(dayData.date, selectedDate)) {
			classes.push('wg-datepicker__day--selected')
		}

		// Focused (keyboard navigation)
		if (isSameDay(dayData.date, focusedDate)) {
			classes.push('wg-datepicker__day--focused')
		}

		const dateStr = toISODateString(dayData.date)
		html += `<div class="${classes.join(' ')}" data-date="${dateStr}">${dayData.day}</div>`
	}

	return html
}

/**
 * Check if a date is outside the min/max range
 */
function isDateDisabled(date: Date, minDate: Date | null, maxDate: Date | null): boolean {
	if (minDate && date < minDate) return true
	if (maxDate && date > maxDate) return true
	return false
}

/**
 * Render the footer with Today button
 */
export function renderFooter(labels: DatePickerLabels = DEFAULT_DATEPICKER_LABELS): string {
	// `today` is content markup (the grid's labelHtml: params escaped, `<b>` renders)
	return `
		<div class="wg-datepicker__footer">
			<button type="button" class="wg-datepicker__today-btn" data-action="today">
				${labels.today}
			</button>
		</div>
	`
}

/**
 * Re-render just the days portion (for month navigation)
 */
export function updateDaysHtml(
	container: HTMLElement,
	state: DatePickerState,
	options: DatePickerOptions
): void {
	const daysContainer = container.querySelector('.wg-datepicker__days')
	if (daysContainer) {
		daysContainer.innerHTML = renderDays(state, options)
	}
}

/** A month-navigation icon by name (the grid's icon maps / hooks first, then GRID_ICONS). */
export function renderNavIcon(name: 'prev-month' | 'next-month', iconHost: Element | null): string {
	return renderIcon(name, { prefix: 'wg', host: iconHost, defaults: GRID_ICONS })
}

/** Redraw the open picker's nav icons in place (the grid's `iconsChanged()`). */
export function repaintNavIcons(container: HTMLElement, iconHost: Element | null): void {
	const prev = container.querySelector('.wg-datepicker__nav--prev')
	const next = container.querySelector('.wg-datepicker__nav--next')
	if (prev) prev.innerHTML = renderNavIcon('prev-month', iconHost)
	if (next) next.innerHTML = renderNavIcon('next-month', iconHost)
}

/**
 * Update header month/year display
 */
export function updateHeaderHtml(
	container: HTMLElement,
	state: DatePickerState,
	localeStrings: LocaleStrings
): void {
	const monthYearBtn = container.querySelector('.wg-datepicker__month-year')
	if (monthYearBtn) {
		const monthName = localeStrings.monthNames[state.viewMonth]
		monthYearBtn.textContent = `${monthName} ${state.viewYear}`
	}
}

/**
 * Toggle rolling selector visibility
 */
export function toggleRollingSelector(
	container: HTMLElement,
	visible: boolean
): void {
	const selector = container.querySelector('.wg-datepicker__rolling-selector')
	const calendar = container.querySelector('.wg-datepicker__calendar')

	if (selector) {
		selector.classList.toggle('wg-datepicker__rolling-selector--visible', visible)
	}
	if (calendar) {
		calendar.classList.toggle('wg-datepicker__calendar--hidden', visible)
	}
}

/**
 * Update rolling selector selection state
 */
export function updateRollingSelectorSelection(
	container: HTMLElement,
	state: DatePickerState
): void {
	// Update year selection
	const yearItems = container.querySelectorAll('[data-year]')
	yearItems.forEach(item => {
		const year = parseInt((item as HTMLElement).dataset.year || '0', 10)
		item.classList.toggle('wg-datepicker__rolling-item--selected', year === state.viewYear)
	})

	// Update month selection
	const monthItems = container.querySelectorAll('[data-month]')
	monthItems.forEach(item => {
		const month = parseInt((item as HTMLElement).dataset.month || '0', 10)
		item.classList.toggle('wg-datepicker__rolling-item--selected', month === state.viewMonth)
	})
}

/**
 * Scroll the rolling year / month lists so the selected items sit in the middle — inside each list only
 * (core scrollIntoContainer, 'instant': the lists just opened — 'auto' would follow the list's CSS smooth scroll), never the page.
 */
export function scrollRollingSelectorToSelection(container: HTMLElement): void {
	for (const selected of container.querySelectorAll<HTMLElement>('[data-year].wg-datepicker__rolling-item--selected, [data-month].wg-datepicker__rolling-item--selected')) {
		const list = selected.parentElement
		if (list) scrollIntoContainer(selected, { block: 'center', container: list, behavior: 'instant' })
	}
}
