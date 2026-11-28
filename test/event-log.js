/*
 * Shared event recording for e2e fixture pages — the devkit recorders (rulebook testing.md).
 *
 * installEventLog(grid, area, names) — for every event name, records the grid's DOM event
 * (attachEventRecorder → window.fixture.events) and wires the camelCase `on*` twin to a call
 * recorder named `<grid id>.<onX>` (createCallRecorder → window.fixture.calls); both print to
 * `<pre data-testid="<area>-log">` (created if missing). Specs read them through eventsOf() /
 * domEvents() (e2e/helpers.ts), in the order they happened, and reset them with clearEvents().
 *
 * Details are recorded as JSON-safe copies (toPlain: the non-enumerable `controller` / `element`
 * context keys are skipped). Identity — "the twin got the very object the event carries" — is a
 * fact at dispatch time: window.fixture.isTwinDetail(detail) answers it in a spec-side
 * recorder's mapDetail.
 */
import { attachEventRecorder, createCallRecorder, ensureFixtureHooks } from '@keenmate/web-components-devkit/fixtures'

const ALL_EVENTS = [
	'row-change', 'cell-edit-start', 'cell-edit-cancel', 'validation-error', 'focus-change', 'row-delete',
	'cell-selection-change', 'row-selection-change', 'column-selection-change', 'data-request', 'filter-change', 'column-resize', 'column-reorder',
	'row-expand', 'row-collapse', 'expanded-change', 'row-lock-change', 'cell-paste', 'action'
]

const camel = (name) => 'on' + name.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase())

/** Details the `on*` twins were called with, for window.fixture.isTwinDetail(). */
const twinDetails = new WeakSet()

ensureFixtureHooks().isTwinDetail = (detail) => twinDetails.has(detail)

/** JSON-safe deep copy: drops functions / DOM nodes / events, Sets → arrays, Dates → ISO strings, true cycles → undefined. */
function toPlain(v, ancestors = []) {
	if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v
	if (v instanceof Event || v instanceof Node) return undefined
	if (v instanceof Date) return v.toISOString()
	if (ancestors.includes(v) || ancestors.length > 12) return undefined
	const next = [...ancestors, v]
	if (v instanceof Set || Array.isArray(v)) return [...v].map((x) => toPlain(x, next))
	if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [k, toPlain(x, next)]))
	const out = {}
	for (const k of Object.keys(v)) {
		const x = toPlain(v[k], next)
		if (x !== undefined) out[k] = x
	}
	return out
}

export function installEventLog(grid, area, names = ALL_EVENTS) {
	const logTestId = `${area}-log`
	if (!document.querySelector(`[data-testid="${logTestId}"]`)) {
		const pre = document.createElement('pre')
		pre.dataset.testid = logTestId
		document.body.appendChild(pre)
	}
	attachEventRecorder(grid, names, {
		logTestId,
		mapDetail: (detail) => toPlain(detail),
		renderLogLine: (name, detail) => `${name}:${JSON.stringify(detail)}`
	})
	for (const name of names) {
		const record = createCallRecorder(`${grid.id}.${camel(name)}`, undefined, { logTestId, mapArgs: (detail) => [toPlain(detail)] })
		grid[camel(name)] = (detail) => {
			twinDetails.add(detail)
			record(detail)
		}
	}
}
