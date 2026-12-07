// Demo data for examples-toolbar.html — a task list shared by every toolbar demo (each clones it).
export const tasks = [
    { id: 1, title: 'Design system architecture', priority: 'High', status: 'In Progress', assignee: 'Alice' },
    { id: 2, title: 'Implement user authentication', priority: 'High', status: 'Todo', assignee: 'Bob' },
    { id: 3, title: 'Create database schema', priority: 'Medium', status: 'Done', assignee: 'Carol' },
    { id: 4, title: 'Write API documentation', priority: 'Low', status: 'Todo', assignee: 'David' },
    { id: 5, title: 'Set up CI/CD pipeline', priority: 'Medium', status: 'In Progress', assignee: 'Eve' },
    { id: 6, title: 'Performance optimization', priority: 'Low', status: 'Todo', assignee: 'Frank' },
    { id: 7, title: 'Unit test coverage', priority: 'High', status: 'In Progress', assignee: 'Alice' },
    { id: 8, title: 'Code review process', priority: 'Medium', status: 'Done', assignee: 'Bob' },
    { id: 9, title: 'Security audit', priority: 'High', status: 'Todo', assignee: 'Carol' },
    { id: 10, title: 'Load testing', priority: 'Medium', status: 'Todo', assignee: 'David' },
    { id: 11, title: 'Mobile responsiveness', priority: 'High', status: 'In Progress', assignee: 'Eve' },
    { id: 12, title: 'Accessibility compliance', priority: 'Medium', status: 'Todo', assignee: 'Frank' },
    { id: 13, title: 'Error handling', priority: 'High', status: 'Done', assignee: 'Alice' },
    { id: 14, title: 'Logging implementation', priority: 'Low', status: 'Todo', assignee: 'Bob' },
    { id: 15, title: 'Cache optimization', priority: 'Medium', status: 'In Progress', assignee: 'Carol' },
    { id: 16, title: 'Database indexing', priority: 'High', status: 'Todo', assignee: 'David' },
    { id: 17, title: 'API rate limiting', priority: 'Medium', status: 'Done', assignee: 'Eve' },
    { id: 18, title: 'User notifications', priority: 'Low', status: 'Todo', assignee: 'Frank' },
    { id: 19, title: 'Data export feature', priority: 'Medium', status: 'In Progress', assignee: 'Alice' },
    { id: 20, title: 'Search functionality', priority: 'High', status: 'Todo', assignee: 'Bob' },
    { id: 21, title: 'File upload system', priority: 'Medium', status: 'Done', assignee: 'Carol' },
    { id: 22, title: 'Email integration', priority: 'Low', status: 'Todo', assignee: 'David' },
    { id: 23, title: 'Analytics dashboard', priority: 'High', status: 'In Progress', assignee: 'Eve' },
    { id: 24, title: 'Backup strategy', priority: 'Medium', status: 'Todo', assignee: 'Frank' },
    { id: 25, title: 'Disaster recovery plan', priority: 'High', status: 'Done', assignee: 'Alice' },
    { id: 26, title: 'Third-party integrations', priority: 'Low', status: 'Todo', assignee: 'Bob' },
]

export const taskColumns = [
    { field: 'id', title: 'ID', width: '60px', horizontalAlign: 'center' },
    { field: 'title', title: 'Task', isSortable: true },
    { field: 'priority', title: 'Priority', width: '100px', isSortable: true },
    { field: 'status', title: 'Status', width: '120px' },
    { field: 'assignee', title: 'Assignee', width: '100px' },
]

/** A fresh copy of the tasks, so each demo edits its own rows. */
export const getTasks = () => tasks.map(task => ({ ...task }))

/** The next free id among `rows`. */
export const getNextTaskId = (rows) => Math.max(0, ...rows.map(task => task.id)) + 1

/** Escapes row data for an HTML tooltip description. */
export const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (character) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

/** The log line for a row built-in (add / delete / duplicate / move-up / move-down), or null. */
export function getBuiltInActionLogLine({ action, row, rowIndex }) {
    switch (action) {
        case 'add': return { name: 'add', detail: `Added new task at row ${rowIndex + 2}`, variant: 'success' }
        case 'delete': return { name: 'delete', detail: `Deleted: ${row.title}`, variant: 'danger' }
        case 'duplicate': return { name: 'duplicate', detail: `Duplicated: ${row.title}`, variant: 'success' }
        case 'move-up': return { name: 'move-up', detail: `Moved "${row.title}" up`, variant: 'info' }
        case 'move-down': return { name: 'move-down', detail: `Moved "${row.title}" down`, variant: 'info' }
        default: return null
    }
}
