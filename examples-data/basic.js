// Demo data for examples-basic.html — employees (BU01, BU03) and the editors' option lists (BU01).
export const employees = [
    { id: 1847, name: 'Alice Johnson', email: 'alice@example.com', department: 'Engineering', salary: 85000, startDate: '2020-03-15', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'John Doe', location: 'New York', phone: '555-0101' },
    { id: 2391, name: 'Bob Smith', email: 'bob@example.com', department: 'Marketing', salary: 72000, startDate: '2019-07-22', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Jane Smith', location: 'Los Angeles', phone: '555-0102' },
    { id: 1052, name: 'Carol Williams', email: 'carol@example.com', department: 'Engineering', salary: 92000, startDate: '2018-11-01', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'John Doe', location: 'New York', phone: '555-0103' },
    { id: 3764, name: 'David Brown', email: 'david@example.com', department: 'Sales', salary: 68000, startDate: '2021-01-10', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Mike Johnson', location: 'Chicago', phone: '555-0104' },
    { id: 2908, name: 'Eva Martinez', email: 'eva@example.com', department: 'HR', salary: 65000, startDate: '2020-06-20', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Sarah Lee', location: 'Miami', phone: '555-0105' },
    { id: 1523, name: 'Frank Lee', email: 'frank@example.com', department: 'Engineering', salary: 88000, startDate: '2019-02-14', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'John Doe', location: 'New York', phone: '555-0106' },
    { id: 4281, name: 'Grace Kim', email: 'grace@example.com', department: 'Marketing', salary: 75000, startDate: '2020-09-05', status: 'On Leave', statusTooltip: 'On parental leave until March 2025', manager: 'Jane Smith', location: 'Los Angeles', phone: '555-0107' },
    { id: 3156, name: 'Henry Chen', email: 'henry@example.com', department: 'Sales', salary: 71000, startDate: '2021-04-18', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Mike Johnson', location: 'Chicago', phone: '555-0108' },
    { id: 1739, name: 'Ivy Wang', email: 'ivy@example.com', department: 'Engineering', salary: 95000, startDate: '2017-08-30', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'John Doe', location: 'Seattle', phone: '555-0109' },
    { id: 4592, name: 'Jack Davis', email: 'jack@example.com', department: 'HR', salary: 62000, startDate: '2022-02-01', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Sarah Lee', location: 'Miami', phone: '555-0110' },
    { id: 2847, name: 'Karen Wilson', email: 'karen@example.com', department: 'Engineering', salary: 89000, startDate: '2019-05-12', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'John Doe', location: 'New York', phone: '555-0111' },
    { id: 3620, name: 'Leo Garcia', email: 'leo@example.com', department: 'Marketing', salary: 73000, startDate: '2020-11-25', status: 'Active', statusTooltip: 'Employee is currently working', manager: 'Jane Smith', location: 'Los Angeles', phone: '555-0112' },
]

export const departmentOptions = [
    { value: 'Engineering', label: 'Engineering', icon: '⚙️', subtitle: 'Product & Development' },
    { value: 'Marketing', label: 'Marketing', icon: '📢', subtitle: 'Brand & Communications' },
    { value: 'Sales', label: 'Sales', icon: '💼', subtitle: 'Revenue & Growth' },
    { value: 'HR', label: 'HR', icon: '👥', subtitle: 'People & Culture' },
    { value: 'Finance', label: 'Finance', icon: '💰', subtitle: 'Accounting & Budget' },
    { value: 'Legal', label: 'Legal', icon: '⚖️', subtitle: 'Compliance', disabled: true },
    { value: 'Operations', label: 'Operations', icon: '🔧', subtitle: 'Infrastructure & Support' },
    { value: 'Research', label: 'Research', icon: '🔬', subtitle: 'R&D & Innovation' },
    { value: 'Design', label: 'Design', icon: '🎨', subtitle: 'UX & Visual Design' },
    { value: 'Quality', label: 'Quality Assurance', icon: '✅', subtitle: 'Testing & QA' },
    { value: 'Security', label: 'Security', icon: '🔒', subtitle: 'InfoSec & Compliance' },
    { value: 'Data', label: 'Data Science', icon: '📊', subtitle: 'Analytics & ML' },
    { value: 'DevOps', label: 'DevOps', icon: '🚀', subtitle: 'CI/CD & Automation' },
    { value: 'Support', label: 'Customer Support', icon: '🎧', subtitle: 'Help & Service' },
    { value: 'Training', label: 'Training', icon: '📚', subtitle: 'Learning & Development' },
    { value: 'Procurement', label: 'Procurement', icon: '📦', subtitle: 'Purchasing & Vendors' },
    { value: 'Facilities', label: 'Facilities', icon: '🏢', subtitle: 'Office & Maintenance' },
    { value: 'Communications', label: 'Communications', icon: '📣', subtitle: 'Internal & External Comms' },
    { value: 'Strategy', label: 'Strategy', icon: '🎯', subtitle: 'Planning & Analysis' },
    { value: 'Partnerships', label: 'Partnerships', icon: '🤝', subtitle: 'Business Development' },
    { value: 'Compliance', label: 'Compliance', icon: '📋', subtitle: 'Regulatory Affairs' },
    { value: 'IT', label: 'IT Services', icon: '💻', subtitle: 'Tech Support & Systems' },
    { value: 'Product', label: 'Product Management', icon: '📱', subtitle: 'Roadmap & Features' },
    { value: 'Executive', label: 'Executive', icon: '👔', subtitle: 'C-Suite & Leadership' },
]

export const statusOptions = [
    { value: 'Active', label: 'Active', icon: '✅' },
    { value: 'Inactive', label: 'Inactive', icon: '⏸️' },
    { value: 'On Leave', label: 'On Leave', icon: '🏖️' },
    { value: 'Terminated', label: 'Terminated', icon: '❌', disabled: true },
]

export const locationOptions = [
    { value: 'New York', label: 'New York' },
    { value: 'Los Angeles', label: 'Los Angeles' },
    { value: 'Chicago', label: 'Chicago' },
    { value: 'Miami', label: 'Miami' },
    { value: 'Seattle', label: 'Seattle' },
    { value: 'Boston', label: 'Boston' },
]

// Everyone the Manager autocomplete can find (its "server" side)
export const managers = [
    { value: 'John Doe', label: 'John Doe' },
    { value: 'Jane Smith', label: 'Jane Smith' },
    { value: 'Mike Johnson', label: 'Mike Johnson' },
    { value: 'Sarah Lee', label: 'Sarah Lee' },
    { value: 'Robert Williams', label: 'Robert Williams' },
    { value: 'Emily Brown', label: 'Emily Brown' },
]
