// Demo helpers for examples-localization.html: the small city grid every chapter uses, the
// pager read-out, and the page-wide window.components.locale that LO02, LO03 and LO05 compose.

const cities = ['Praha', 'Brno', 'Ostrava', 'Plzeň', 'Liberec', 'Olomouc']

/** `count` rows of { id, city, orders }. */
export const createRows = (count) => Array.from({ length: count }, (_, index) => ({ id: index + 1, city: cities[index % cities.length], orders: (index * 37) % 500 }))

export const getSimpleColumns = () => [
    { field: 'id', title: '#', width: '70px', horizontalAlign: 'right' },
    { field: 'city', title: 'City' },
    { field: 'orders', title: 'Orders', width: '110px', horizontalAlign: 'right' },
]

/** The city grid: columns, `count` rows, page sizes 5 / 10 / 25. */
export function setupGrid(grid, count) {
    grid.columns = getSimpleColumns()
    grid.items = createRows(count)
    grid.pageSizes = [5, 10, 25]
}

/** Run `callback` after the grid re-rendered (two frames). */
export const later = (callback) => requestAnimationFrame(() => requestAnimationFrame(callback))

/** Run `callback` once web-grid is defined and has rendered — a read-out's first fill. */
export function whenRendered(callback) {
    customElements.whenDefined('web-grid').then(() => later(callback))
}

/** The pager's visible texts, read from the shadow root. */
export function readPagerText(grid) {
    const info = grid.shadowRoot.querySelector('.wg__pagination-info')
    const perPage = grid.shadowRoot.querySelector('.wg__pagination-pagesize')
    return [
        `pager info  ${info ? info.textContent.replace(/\s+/g, ' ').trim() : '(none)'}`,
        perPage ? `page size   ${[...perPage.childNodes].filter((node) => node.nodeName !== 'SELECT').map((node) => node.textContent).join(' ').replace(/\s+/g, ' ').trim()}` : null,
    ].filter(Boolean).join('\n')
}

// ── window.components.locale, composed from LO02 (labels), LO03 (translateCallback), LO05 (locale)
const pageLocaleParts = {}
const pageLocaleReadouts = []

/**
 * Merge one demo's part into window.components.locale — `{ labels }`, `{ translateCallback }` or
 * `{ locale }`; `undefined` drops it, nothing left = null. Every page-locale read-out re-reads.
 */
export function updatePageLocale(part) {
    Object.assign(pageLocaleParts, part)
    const pageLocale = Object.fromEntries(Object.entries(pageLocaleParts).filter(([, value]) => value !== undefined))
    const hasParts = Object.keys(pageLocale).length > 0
    window.components.locale = hasParts ? pageLocale : null
    const shown = hasParts
        ? `{ ${[
            pageLocale.locale ? `locale: '${pageLocale.locale}'` : null,
            pageLocale.labels ? 'labels: cs' : null,
            pageLocale.translateCallback ? 'translateCallback' : null,
        ].filter(Boolean).join(', ')} }`
        : 'null'
    for (const element of document.querySelectorAll('[data-page-locale]')) element.textContent = shown
    later(() => pageLocaleReadouts.forEach((readout) => readout()))
}

/** A read-out that re-reads whenever the page locale changes (and once at first render). */
export function attachPageLocaleReadout(readout) {
    pageLocaleReadouts.push(readout)
    whenRendered(readout)
}
