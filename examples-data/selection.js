// Demo data for examples-selection.html — 15 employees, editable columns. Each demo gets its own
// copy (createEmployees()), since the shortcuts delete rows and clear cells.
const names = ['Alice', 'Bob', 'Carol', 'David', 'Eve', 'Frank', 'Grace', 'Henry', 'Ivy', 'Jack', 'Kate', 'Leo', 'Mia', 'Noah', 'Olivia']
const departments = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance']

export const createEmployees = () => names.map((name, i) => ({
    id: 1000 + i,
    name,
    department: departments[i % 5],
    salary: 50000 + (i * 5000),
    hours: 20 + (i * 2),
    status: i % 3 === 0 ? 'Active' : 'Pending',
}))

export const employeeColumns = [
    { field: 'id', title: 'ID', width: '80px' },
    { field: 'name', title: 'Name', width: '120px', isEditable: true },
    { field: 'department', title: 'Department', width: '120px', isEditable: true },
    { field: 'salary', title: 'Salary', width: '100px', getDisplayValueCallback: ({ value }) => '$' + value?.toLocaleString(), isEditable: true, editor: 'number' },
    { field: 'hours', title: 'Hours', width: '80px', editor: 'number', isEditable: true },
    {
        field: 'status',
        title: 'Status',
        width: '120px',
        isEditable: true,
        editor: 'combobox',
        editorOptions: {
            options: [
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'pending', label: 'Pending' },
                { value: 'on-leave', label: 'On Leave' },
            ],
        },
    },
]
