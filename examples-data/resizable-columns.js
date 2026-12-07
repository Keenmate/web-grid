// Demo data for examples-resizable-columns.html — employee tables to resize and reorder.
const firstNames = ['Alice', 'Bob', 'Carol', 'David', 'Eve', 'Frank', 'Grace', 'Henry']
const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones']
const departments = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance']
const roles = ['Manager', 'Senior', 'Junior', 'Lead', 'Director']
const locations = ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix']

const formatSalary = ({ value }) => '$' + value?.toLocaleString()

// 30 employees, 7 fields (RC01–RC04, RC08)
export const employees = Array.from({ length: 30 }, (_, i) => ({
    id: 1000 + i,
    name: firstNames[i % 8] + ' ' + lastNames[i % 5],
    email: `user${i}@example.com`,
    department: departments[i % 5],
    salary: 50000 + (i * 1000),
    status: i % 7 === 0 ? 'On Leave' : 'Active',
    phone: `555-${String(i).padStart(4, '0')}`,
}))

export const employeeColumns = [
    { field: 'id', title: 'ID', width: '80px' },
    { field: 'name', title: 'Name', width: '150px' },
    { field: 'email', title: 'Email', width: '200px' },
    { field: 'department', title: 'Department', width: '120px', minWidth: '40px' },
    { field: 'salary', title: 'Salary', width: '100px', getDisplayValueCallback: formatSalary },
    { field: 'status', title: 'Status', width: '100px' },
    { field: 'phone', title: 'Phone', width: '120px' },
]

// 50 employees, 12 fields — wide enough to scroll sideways (RC05, RC06)
export const wideEmployees = Array.from({ length: 50 }, (_, i) => ({
    id: 1000 + i,
    name: firstNames[i % 8] + ' ' + lastNames[i % 5],
    email: `user${i}@example.com`,
    department: departments[i % 5],
    role: roles[i % 5],
    location: locations[i % 5],
    salary: 50000 + (i * 1000),
    startDate: `202${i % 4}-0${(i % 9) + 1}-${10 + (i % 20)}`,
    status: i % 7 === 0 ? 'On Leave' : 'Active',
    phone: `555-${String(i).padStart(4, '0')}`,
    building: `Building ${String.fromCharCode(65 + (i % 5))}`,
    floor: (i % 10) + 1,
}))

// `count` employees for the virtual-scroll demo (RC07)
export const createEmployees = (count) => Array.from({ length: count }, (_, i) => ({
    id: 1000 + i,
    name: firstNames[i % 8] + ' ' + lastNames[i % 5],
    email: `user${i}@example.com`,
    department: departments[i % 5],
    role: roles[i % 5],
    location: locations[i % 5],
    salary: 50000 + (i * 100),
    status: i % 7 === 0 ? 'On Leave' : 'Active',
}))

export { formatSalary }
