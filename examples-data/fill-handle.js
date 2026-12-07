// Demo data for examples-fill-handle.html — ten employees with a column per editor type (FH01, FH02).

// Small modal star picker for the "Rating (custom)" column.
// Demonstrates the renderEditorCallback signature: one context object
// with { value, row, rowIndex, field, commit, cancel }.
function openStarPicker(context) {
    const current = Number(context.value) || 0

    const overlay = document.createElement('div')
    overlay.style.cssText = `
        position: fixed; inset: 0; background: var(--kmwc-overlay-bg);
        display: flex; align-items: center; justify-content: center; z-index: 9999;
    `

    const dialog = document.createElement('div')
    dialog.className = 'card'
    dialog.style.cssText = `
        margin: 0; min-width: 260px;
        box-shadow: 0 20px 40px var(--kmwc-shadow-color);
    `
    const heading = document.createElement('h3')
    heading.textContent = 'Rate this row'
    const starsElement = document.createElement('div')
    starsElement.style.cssText = 'display: flex; gap: 4px; font-size: 2rem; cursor: pointer; user-select: none;'
    const actions = document.createElement('div')
    actions.className = 'controls mt-1'
    const cancelButton = document.createElement('button')
    cancelButton.type = 'button'
    cancelButton.className = 'btn-secondary push-end'
    cancelButton.textContent = 'Cancel'
    actions.appendChild(cancelButton)
    dialog.append(heading, starsElement, actions)

    const paint = (count) => {
        starsElement.replaceChildren()
        for (let i = 1; i <= 5; i++) {
            const star = document.createElement('span')
            star.textContent = i <= count ? '★' : '☆'
            star.style.color = i <= count ? 'var(--kmwc-warning-color)' : 'var(--kmwc-border-color-strong)'
            star.addEventListener('mouseenter', () => paint(i))
            star.addEventListener('click', () => {
                close()
                context.commit(i)
            })
            starsElement.appendChild(star)
        }
    }
    starsElement.addEventListener('mouseleave', () => paint(current))
    paint(current)

    const close = () => {
        document.removeEventListener('keydown', handleKeydown)
        overlay.remove()
    }
    const cancel = () => {
        close()
        context.cancel()
    }
    const handleKeydown = (event) => {
        if (event.key === 'Escape') { event.preventDefault(); cancel() }
    }
    cancelButton.addEventListener('click', cancel)
    overlay.addEventListener('click', (event) => { if (event.target === overlay) cancel() })
    document.addEventListener('keydown', handleKeydown)

    overlay.appendChild(dialog)
    document.body.appendChild(overlay)
}

const departmentOptions = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance'].map((name) => ({ value: name, label: name }))

const statusOptions = [
    { value: 'Active', label: 'Active' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Inactive', label: 'Inactive' },
]

const priorityOptions = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'critical', label: 'Critical' },
]

/** A fresh copy per grid, so filling one doesn't change the other. */
export function getFillEmployees() {
    return Array.from({ length: 10 }, (_, i) => ({
        id: 1000 + i,
        name: ['Alice', 'Bob', 'Carol', 'David', 'Eve', 'Frank', 'Grace', 'Henry', 'Ivy', 'Jack'][i],
        salary: 50000 + (i * 5000),
        startDate: `2024-0${(i % 9) + 1}-${10 + i}`,
        department: departmentOptions[i % 5].value,
        status: i % 3 === 0 ? 'Active' : 'Pending',
        priority: priorityOptions[i % 4].value,
        rating: (i % 5) + 1,
    }))
}

// A column per editor type: the fill handle copies into each of them
export const fillEmployeeColumns = [
    { field: 'id', title: 'ID', width: '70px', isEditable: false },
    { field: 'name', title: 'Name (text)', width: '120px', editor: 'text' },
    { field: 'salary', title: 'Salary (number)', width: '110px', editor: 'number', getDisplayValueCallback: ({ value }) => '$' + value?.toLocaleString() },
    { field: 'startDate', title: 'Start Date', width: '120px', editor: 'date' },
    { field: 'department', title: 'Dept (select)', width: '120px', editor: 'select', editorOptions: { options: departmentOptions } },
    { field: 'status', title: 'Status (combobox)', width: '130px', editor: 'combobox', editorOptions: { options: statusOptions } },
    {
        field: 'priority',
        title: 'Priority (autocomplete)',
        width: '140px',
        editor: 'autocomplete',
        editorOptions: {
            options: priorityOptions,
            searchCallback: async ({ term }) => {
                await new Promise((resolve) => setTimeout(resolve, 100)) // simulate an async search
                return priorityOptions.filter((option) => option.label.toLowerCase().includes(term.toLowerCase()))
            },
        },
    },
    {
        field: 'rating',
        title: 'Rating (custom)',
        width: '120px',
        editor: 'custom',
        getDisplayValueCallback: ({ value }) => '★'.repeat(value || 0) + '☆'.repeat(5 - (value || 0)),
        renderEditorCallback: (context) => openStarPicker(context),
    },
]
