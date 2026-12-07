// Demo data for examples-grid-modes.html — a small employee table with text, number, dropdown and checkbox cells.
const employees = [
    { id: 1, name: 'Alice Johnson', department: 'Engineering', salary: 95000, status: 'active', isRemote: true },
    { id: 2, name: 'Bob Smith', department: 'Marketing', salary: 72000, status: 'pending', isRemote: false },
    { id: 3, name: 'Charlie Brown', department: 'Sales', salary: 88000, status: 'active', isRemote: true },
    { id: 4, name: 'Diana Prince', department: 'Engineering', salary: 105000, status: 'active', isRemote: false },
    { id: 5, name: 'Eve Wilson', department: 'HR', salary: 68000, status: 'inactive', isRemote: true },
]

// A fresh copy of the rows for each grid (each one edits its own)
export const getEmployees = () => employees.map(e => ({ ...e }))

export const departmentOptions = [
    { value: 'Engineering', label: 'Engineering' },
    { value: 'Marketing', label: 'Marketing' },
    { value: 'Sales', label: 'Sales' },
    { value: 'HR', label: 'HR' },
    { value: 'Finance', label: 'Finance' },
]

export const statusOptions = [
    { value: 'active', label: 'Active' },
    { value: 'pending', label: 'Pending' },
    { value: 'inactive', label: 'Inactive' },
]

export const formatSalary = ({ value }) => (value ? '$' + value.toLocaleString() : '')

// One column per editor kind (GM01, GM05)
export const mixedColumns = [
    { field: 'id', title: 'ID', width: '60px', isEditable: false, horizontalAlign: 'center' },
    { field: 'name', title: 'Name', width: '140px', editor: 'text' },
    { field: 'department', title: 'Department', width: '140px', editor: 'combobox', editorOptions: { options: departmentOptions, valueMember: 'value', displayMember: 'label' } },
    { field: 'salary', title: 'Salary', width: '110px', editor: 'number', horizontalAlign: 'right', getDisplayValueCallback: formatSalary, editorOptions: { min: 0, step: 1000 } },
    { field: 'status', title: 'Status', width: '110px', editor: 'select', editorOptions: { options: statusOptions, valueMember: 'value', displayMember: 'label' } },
    { field: 'isRemote', title: 'Remote', width: '80px', editor: 'checkbox', horizontalAlign: 'center' },
]
