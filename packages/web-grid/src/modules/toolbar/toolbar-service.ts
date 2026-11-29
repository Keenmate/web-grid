// =============================================================================
// ToolbarService — owns the floating-toolbar runtime state
// =============================================================================
// Extracted from GridElement so the Element layer no longer holds UI state.
// Tracks the hover hide-timeout, hover / move-in-progress flags, the last
// hovered cell, the JSON snapshot used to detect cell-specific toolbar item
// changes, and the document-level keydown handler the toolbar registers when
// open.

export type ToolbarHoveredCell = {
	rowIndex: number
	colIndex: number
	field: string
}

/** The unbind returned by core `bindShortcuts` for a document-level shortcut listener. */
export type ToolbarShortcutHandler = () => void

export class ToolbarService {
	private _hideTimeout: ReturnType<typeof setTimeout> | null = null
	private _isHovered = false
	private _isMoveInProgress = false
	private _hoveredCell: ToolbarHoveredCell | null = null
	private _currentCellItemsJson: string | null = null
	private _shortcutHandler: ToolbarShortcutHandler | null = null
	private _inlineShortcutHandler: ToolbarShortcutHandler | null = null
	private _lastPointer: { x: number, y: number } | null = null
	private _hoverHeldAt: { x: number, y: number } | null = null

	/** Pending hide-timeout handle, or null if no hide is scheduled. */
	get hideTimeout(): ReturnType<typeof setTimeout> | null { return this._hideTimeout }

	/** Replace the current hide-timeout with a new one. */
	setHideTimeout(handle: ReturnType<typeof setTimeout> | null): void {
		this._hideTimeout = handle
	}

	/** Cancel any pending hide-timeout. No-op when none is scheduled. */
	clearHideTimeout(): void {
		if (this._hideTimeout !== null) {
			clearTimeout(this._hideTimeout)
			this._hideTimeout = null
		}
	}

	/** True while the user's pointer is over the toolbar (suppresses hide). */
	get isHovered(): boolean { return this._isHovered }
	setIsHovered(value: boolean): void { this._isHovered = value }

	/** True while the toolbar is mid-reposition (suppresses hide). */
	get isMoveInProgress(): boolean { return this._isMoveInProgress }
	setIsMoveInProgress(value: boolean): void { this._isMoveInProgress = value }

	/** The last cell the pointer hovered, used to decide whether to refresh the toolbar. */
	get hoveredCell(): ToolbarHoveredCell | null { return this._hoveredCell }
	setHoveredCell(cell: ToolbarHoveredCell | null): void { this._hoveredCell = cell }

	/** JSON snapshot of the current cell-specific toolbar items, used for diff/equality checks. */
	get currentCellItemsJson(): string | null { return this._currentCellItemsJson }
	setCurrentCellItemsJson(json: string | null): void { this._currentCellItemsJson = json }

	/** Unbinds the document shortcut listener installed while the floating toolbar is open. */
	get shortcutHandler(): ToolbarShortcutHandler | null { return this._shortcutHandler }
	setShortcutHandler(handler: ToolbarShortcutHandler | null): void { this._shortcutHandler = handler }

	/** Unbinds the document shortcut listener for inline-mode shortcuts (hover-driven). */
	get inlineShortcutHandler(): ToolbarShortcutHandler | null { return this._inlineShortcutHandler }
	setInlineShortcutHandler(handler: ToolbarShortcutHandler | null): void { this._inlineShortcutHandler = handler }

	/** Remember where the pointer was last seen over the rows (viewport coordinates). */
	notePointer(x: number, y: number): void { this._lastPointer = { x, y } }

	/**
	 * Hold hover-opening until the pointer really moves. Called when a page scroll closes the toolbar:
	 * Firefox / WebKit then send mouse events for the row that slid under a still pointer, which would
	 * reopen it there. No-op when the pointer position is unknown.
	 */
	holdHoverUntilMove(): void { this._hoverHeldAt = this._lastPointer }

	/** True while a scroll-close holds hover-opening (see `holdHoverUntilMove`). */
	get hasHoverHold(): boolean { return this._hoverHeldAt !== null }

	/**
	 * Whether hover-opening is held for a mouse event at (x, y). The first event at another position
	 * (more than 1 px away — engines round clientX / clientY differently) releases the hold (returns false).
	 */
	isHoverHeld(x: number, y: number): boolean {
		const held = this._hoverHeldAt
		if (!held) return false
		if (Math.abs(held.x - x) <= 1 && Math.abs(held.y - y) <= 1) return true
		this._hoverHeldAt = null
		return false
	}

	/**
	 * Reset hover / move-in-progress flags, clear the hovered-cell cache, drop the
	 * cell-items JSON snapshot, and cancel any pending hide-timeout. The shortcut
	 * unbind is left in place — the caller is responsible for calling it and then
	 * `setShortcutHandler(null)`.
	 */
	reset(): void {
		this.clearHideTimeout()
		this._isHovered = false
		this._isMoveInProgress = false
		this._hoveredCell = null
		this._currentCellItemsJson = null
	}
}
