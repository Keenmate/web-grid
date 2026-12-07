// Demo data for examples-sorting-paging.html — 100 employees (SP01–SP03) and the layout chips of SP01.

const departments = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance', 'Legal', 'Operations']
const statuses = ['Active', 'Inactive', 'On Leave']
const locations = ['New York', 'Los Angeles', 'Chicago', 'Miami', 'Seattle', 'Boston', 'Denver']
const pad = (number) => String(number).padStart(2, '0')

export const employees = Array.from({ length: 100 }, (_, index) => {
    const id = index + 1
    return {
        id,
        name: `Employee ${id}`,
        department: departments[id % departments.length],
        salary: 50000 + Math.floor(Math.random() * 100000),
        status: statuses[id % statuses.length],
        location: locations[id % locations.length],
        startDate: `202${Math.floor(Math.random() * 4)}-${pad(Math.floor(Math.random() * 12) + 1)}-${pad(Math.floor(Math.random() * 28) + 1)}`,
    }
})

export const employeeColumns = [
    { field: 'id', title: 'ID', width: '60px', horizontalAlign: 'center' },
    { field: 'name', title: 'Name', width: '140px' },
    { field: 'department', title: 'Department', width: '120px' },
    { field: 'salary', title: 'Salary', width: '100px', horizontalAlign: 'right', getDisplayValueCallback: ({ value }) => `$${value.toLocaleString()}` },
    { field: 'status', title: 'Status', width: '100px' },
    { field: 'location', title: 'Location', width: '120px' },
    { field: 'startDate', title: 'Start Date', width: '110px' },
]

const PAGINATION_PARTS = ['first', 'previous', 'page-info', 'next', 'last', 'page-size']

/**
 * The SP01 layout chips: one per pager part, in the order of the text input's
 * `|`-separated value, the unused ones greyed out at the end. Click toggles a part,
 * drag reorders; either writes the input and fires input + change (its
 * data-kmwc-attribute sets the grid's pagination-layout). Typing re-draws the chips.
 */
export function attachLayoutChips(container, input) {
    const render = () => {
        const activeParts = input.value.split('|').map((part) => part.trim()).filter((part) => PAGINATION_PARTS.includes(part))
        const inactiveParts = PAGINATION_PARTS.filter((part) => !activeParts.includes(part))
        container.replaceChildren(
            ...activeParts.map((part) => createChip(part, true)),
            ...inactiveParts.map((part) => createChip(part, false)),
        )
    }
    const createChip = (part, isActive) => {
        const chip = document.createElement('span')
        chip.className = `pill ${isActive ? 'pill--info' : 'pill--muted'}`
        chip.dataset.part = part
        chip.dataset.isActive = String(isActive)
        chip.draggable = true
        chip.style.cursor = 'grab'
        chip.textContent = part
        return chip
    }
    const writeInput = () => {
        input.value = [...container.children].filter((chip) => chip.dataset.isActive === 'true').map((chip) => chip.dataset.part).join('|')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
    }

    container.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-part]')
        if (!chip) return
        chip.dataset.isActive = String(chip.dataset.isActive !== 'true')
        writeInput()
        render()
    })

    let draggedChip = null
    container.addEventListener('dragstart', (event) => { draggedChip = event.target.closest('[data-part]') })
    container.addEventListener('dragover', (event) => {
        if (!draggedChip) return
        event.preventDefault()
        const after = [...container.children]
            .filter((chip) => chip !== draggedChip)
            .find((chip) => { const box = chip.getBoundingClientRect(); return event.clientX < box.left + box.width / 2 })
        container.insertBefore(draggedChip, after ?? null)
    })
    container.addEventListener('drop', (event) => { event.preventDefault() })
    container.addEventListener('dragend', () => {
        if (!draggedChip) return
        draggedChip = null
        writeInput()
        render()
    })

    input.addEventListener('input', render)
    input.addEventListener('change', render)
    render()
}
