// Demo data for examples-row-locking.html — ten employees; Carol (id 3) is locked by her own data.

/** A fresh copy per grid, so editing one doesn't change the others. */
export function getLockingEmployees() {
    return [
        { id: 1, name: 'Alice Johnson', department: 'Engineering', salary: 85000, status: 'Active' },
        { id: 2, name: 'Bob Smith', department: 'Marketing', salary: 72000, status: 'Active' },
        { id: 3, name: 'Carol Williams', department: 'HR', salary: 68000, status: 'Active', isLocked: true, lockInfo: { isLocked: true, lockedBy: 'System', reason: 'Under review' } },
        { id: 4, name: 'David Brown', department: 'Engineering', salary: 92000, status: 'Active' },
        { id: 5, name: 'Eve Davis', department: 'Finance', salary: 78000, status: 'Active' },
        { id: 6, name: 'Frank Miller', department: 'Engineering', salary: 88000, status: 'Inactive' },
        { id: 7, name: 'Grace Wilson', department: 'Marketing', salary: 71000, status: 'Active' },
        { id: 8, name: 'Henry Taylor', department: 'HR', salary: 65000, status: 'Active' },
        { id: 9, name: 'Ivy Anderson', department: 'Finance', salary: 82000, status: 'Active' },
        { id: 10, name: 'Jack Thomas', department: 'Engineering', salary: 95000, status: 'Active' },
    ]
}

export const lockingEmployeeColumns = [
    { field: 'id', title: 'ID', width: '60px', horizontalAlign: 'center', isEditable: false },
    { field: 'name', title: 'Name', isEditable: true, editor: 'text' },
    {
        field: 'department', title: 'Department', width: '120px', isEditable: true, editor: 'select',
        editorOptions: { options: ['Engineering', 'Marketing', 'HR', 'Finance'].map((name) => ({ value: name, label: name })) },
    },
    {
        field: 'salary', title: 'Salary', width: '100px', horizontalAlign: 'right', isEditable: true, editor: 'number',
        getDisplayValueCallback: ({ value }) => '$' + Number(value).toLocaleString(),
    },
    {
        field: 'status', title: 'Status', width: '100px', isEditable: true, editor: 'select',
        editorOptions: { options: [{ value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }] },
    },
]
