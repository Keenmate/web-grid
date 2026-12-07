// Demo data for examples-edit-trigger.html — ET01's employees and option lists, ET02's test data
// (to paste into the empty row) and its simulated database API.

export const employees = [
    { id: 1, name: 'Alice Johnson', email: 'alice@example.com', salary: 95000, status: 'active', department: 'Engineering', country: 'USA', startDate: '2023-01-15', isActive: true },
    { id: 2, name: 'Bob Smith', email: 'bob@example.com', salary: 72000, status: 'pending', department: 'Marketing', country: 'Canada', startDate: '2023-03-20', isActive: true },
    { id: 3, name: 'Charlie Brown', email: 'charlie@example.com', salary: 88000, status: 'active', department: 'Sales', country: 'UK', startDate: '2022-11-01', isActive: false },
    { id: 4, name: 'Diana Ross', email: 'diana@example.com', salary: 67000, status: 'inactive', department: 'HR', country: 'Germany', startDate: '2024-02-10', isActive: true },
    { id: 5, name: 'Eve Wilson', email: 'eve@example.com', salary: 105000, status: 'active', department: 'Engineering', country: 'France', startDate: '2021-06-05', isActive: false },
]

export const statusOptions = [
    { value: 'active', label: 'Active' },
    { value: 'pending', label: 'Pending' },
    { value: 'inactive', label: 'Inactive' },
]

export const departmentOptions = ['Engineering', 'Marketing', 'Sales', 'HR', 'Finance'].map((name) => ({ value: name, label: name }))

export const countryOptions = [
    { value: 'USA', label: 'United States' },
    { value: 'Canada', label: 'Canada' },
    { value: 'UK', label: 'United Kingdom' },
    { value: 'Germany', label: 'Germany' },
    { value: 'France', label: 'France' },
    { value: 'Spain', label: 'Spain' },
    { value: 'Italy', label: 'Italy' },
]

// ET02 — salary in $K (validation: < 300). The database starts with the grid's rows.
const initialRows = [
    { id: 1, name: 'Alice Johnson', email: 'alice@example.com', salary: 95 },
    { id: 2, name: 'Bob Smith', email: 'bob@example.com', salary: 72 },
    { id: 3, name: 'Charlie Brown', email: 'charlie@example.com', salary: 88 },
]

export const getEmptyRowEmployees = () => initialRows.map((row) => ({ ...row }))

// Test data: 2 valid rows, 3 invalid (empty name, salary >= 300, both), as TSV
// By position: Name, Email, Salary (no ID — it's not editable); paste into the NAME cell
const testRowsByPosition = [
    ['John Doe', 'john@test.com', '150'],
    ['', 'jane@test.com', '200'],
    ['Bob Test', 'bob@test.com', '350'],
    ['Valid Person', 'valid@test.com', '120'],
    ['', 'empty@test.com', '400'],
]
// With headers: the paste matches columns by title; paste into any cell
const testRowsWithHeaders = [
    ['ID', 'Name', 'Email', 'Salary'],
    ...testRowsByPosition.map((row) => ['', ...row]),
]
const toTsv = (rows) => rows.map((row) => row.join('\t')).join('\n')
export const testDataByPosition = toTsv(testRowsByPosition)
export const testDataWithHeaders = toTsv(testRowsWithHeaders)

/** An in-memory "database" behind a 200–500 ms network delay. */
export const fakeDatabase = {
    rows: getEmptyRowEmployees(),
    nextId: 4,
}

const waitForNetwork = () => new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 300))

export const fakeApi = {
    /** Saves a row, validating it again on the "server"; resolves with the row and its assigned id. */
    async saveRow(rowData) {
        await waitForNetwork()
        if (!rowData.name || rowData.name.trim() === '') throw new Error('Server validation: Name is required')
        if (rowData.salary == null || rowData.salary >= 300) throw new Error('Server validation: Salary must be less than 300')
        const savedRow = { ...rowData, id: fakeDatabase.nextId++ }
        fakeDatabase.rows.push(savedRow)
        return savedRow
    },
}
