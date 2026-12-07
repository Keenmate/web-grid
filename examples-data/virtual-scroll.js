// Demo data for examples-virtual-scroll.html — generated employees and their columns.
const departments = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance', 'Legal', 'Operations', 'Support']
const statuses = ['Active', 'Inactive', 'On Leave', 'Remote']
const locations = ['New York', 'Los Angeles', 'Chicago', 'Miami', 'Seattle', 'Boston', 'Denver', 'Austin']

const getRandomDate = () =>
    `202${Math.floor(Math.random() * 4)}-${String(Math.floor(Math.random() * 12) + 1).padStart(2, '0')}-${String(Math.floor(Math.random() * 28) + 1).padStart(2, '0')}`

/** `count` employees with ids from `firstId` on. */
export function generateEmployees(count, firstId = 1) {
    return Array.from({ length: count }, (_, index) => {
        const id = firstId + index
        return {
            id,
            name: `Employee ${id}`,
            department: departments[id % departments.length],
            salary: 50000 + Math.floor(Math.random() * 100000),
            status: statuses[id % statuses.length],
            location: locations[id % locations.length],
            startDate: getRandomDate(),
        }
    })
}

export const employeeColumns = [
    { field: 'id', title: 'ID', width: '70px', horizontalAlign: 'center' },
    { field: 'name', title: 'Name', width: '150px', isEditable: true },
    { field: 'department', title: 'Department', width: '120px', isEditable: true },
    { field: 'salary', title: 'Salary', width: '100px', horizontalAlign: 'right', isEditable: true, getDisplayValueCallback: ({ value }) => `$${value.toLocaleString()}` },
    { field: 'status', title: 'Status', width: '100px', isEditable: true },
    { field: 'location', title: 'Location', width: '120px', isEditable: true },
    { field: 'startDate', title: 'Start Date', width: '110px' },
]
