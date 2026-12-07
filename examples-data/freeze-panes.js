// Demo data for examples-freeze-panes.html — a wide employee table (14 columns) to scroll sideways.
const firstNames = ['Alice', 'Bob', 'Carol', 'David', 'Eve', 'Frank', 'Grace', 'Henry']
const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones']
const departments = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance']
const roles = ['Manager', 'Senior', 'Junior', 'Lead', 'Director']
const locations = ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix']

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
    extension: String(1000 + i),
    building: `Building ${String.fromCharCode(65 + (i % 5))}`,
    floor: (i % 10) + 1,
    desk: `${String.fromCharCode(65 + (i % 26))}${i % 100}`,
}))

// Explicit widths — important for frozen columns
export const wideEmployeeColumns = [
    { field: 'id', title: 'ID', width: '80px' },
    { field: 'name', title: 'Name', width: '150px' },
    { field: 'email', title: 'Email', width: '200px' },
    { field: 'department', title: 'Department', width: '120px' },
    { field: 'role', title: 'Role', width: '100px' },
    { field: 'location', title: 'Location', width: '120px' },
    { field: 'salary', title: 'Salary', width: '100px', getDisplayValueCallback: ({ value }) => '$' + value?.toLocaleString() },
    { field: 'startDate', title: 'Start Date', width: '110px' },
    { field: 'status', title: 'Status', width: '100px' },
    { field: 'phone', title: 'Phone', width: '120px' },
    { field: 'extension', title: 'Ext', width: '60px' },
    { field: 'building', title: 'Building', width: '100px' },
    { field: 'floor', title: 'Floor', width: '60px' },
    { field: 'desk', title: 'Desk', width: '60px' },
]
