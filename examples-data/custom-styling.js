// Demo data for examples-custom-styling.html — employees with varied salaries and statuses,
// the editors' option lists (CS01) and the small grid's columns (CS02, CS04).
export const employees = [
    { id: 1, name: 'Alice Johnson', department: 'Engineering', salary: 95000, hireDate: '2020-03-15', sex: 'F', status: 'Active', product: 'laptop', notes: 'Team lead', bio: 'Experienced software engineer with expertise in distributed systems and cloud architecture. Leads a team of 5 developers.' },
    { id: 2, name: 'Bob Smith', department: 'Marketing', salary: 72000, hireDate: '2019-07-22', sex: 'M', status: 'Active', product: 'shirt', notes: '', bio: 'Creative marketing specialist focused on digital campaigns and brand development.' },
    { id: 3, name: 'Carol Williams', department: 'Engineering', salary: 92000, hireDate: '2018-11-01', sex: 'F', status: 'Active', product: 'headphones', notes: 'Senior dev', bio: 'Full-stack developer with strong background in React and Node.js. Passionate about clean code and testing.' },
    { id: 4, name: 'David Brown', department: 'Sales', salary: 68000, hireDate: '2021-01-10', sex: 'M', status: 'Inactive', product: 'coffee', notes: 'On sabbatical', bio: 'Sales representative with excellent client relationship skills. Currently on extended leave.' },
    { id: 5, name: 'Eva Martinez', department: 'HR', salary: 65000, hireDate: '2020-06-20', sex: 'F', status: 'Active', product: 'jeans', notes: '', bio: 'HR coordinator specializing in recruitment and employee onboarding processes.' },
    { id: 6, name: 'Frank Lee', department: 'Engineering', salary: 88000, hireDate: '2019-02-14', sex: 'M', status: 'Active', product: 'phone', notes: '', bio: 'Backend engineer with expertise in Python and microservices architecture.' },
    { id: 7, name: 'Grace Kim', department: 'Marketing', salary: 75000, hireDate: '2020-09-05', sex: 'F', status: 'Inactive', product: 'apple', notes: 'Parental leave', bio: 'Content strategist with focus on SEO and social media marketing.' },
    { id: 8, name: 'Henry Chen', department: 'Sales', salary: 71000, hireDate: '2021-04-18', sex: 'M', status: 'Active', product: 'bread', notes: '', bio: 'Account manager handling enterprise clients in the tech sector.' },
    { id: 9, name: 'Ivy Wang', department: 'Engineering', salary: 98000, hireDate: '2017-08-30', sex: 'F', status: 'Active', product: 'laptop', notes: 'Architect', bio: 'Principal software architect responsible for system design and technical decisions across multiple projects.' },
    { id: 10, name: 'Jack Davis', department: 'HR', salary: 62000, hireDate: '2022-02-01', sex: 'M', status: 'Active', product: 'sneakers', notes: '', bio: 'Junior HR assistant supporting the recruitment team.' },
    { id: 11, name: 'Karen Wilson', department: 'Engineering', salary: 89000, hireDate: '2019-05-12', sex: 'F', status: 'Active', product: null, notes: '', bio: 'DevOps engineer managing CI/CD pipelines and cloud infrastructure on AWS and Azure.' },
    { id: 12, name: 'Leo Garcia', department: 'Marketing', salary: 73000, hireDate: '2020-11-25', sex: 'M', status: 'Inactive', product: 'shirt', notes: 'Transitioning', bio: 'Marketing analyst with data-driven approach to campaign optimization.' },
    { id: 13, name: 'Maria Lopez', department: 'Finance', salary: 85000, hireDate: '2018-04-08', sex: 'F', status: 'Active', product: 'coffee', notes: 'CFO assistant', bio: 'Financial analyst supporting executive team with budgeting and forecasting.' },
    { id: 14, name: 'Frosty McSnowface', department: 'Sales', salary: 67000, hireDate: '2023-12-25', sex: 'snowman', status: 'Active', product: null, notes: 'Seasonal', bio: 'Seasonal sales associate. Melts under pressure but always keeps a cool head.' },
    { id: 15, name: 'Olivia Moore', department: 'Engineering', salary: 102000, hireDate: '2016-03-01', sex: 'F', status: 'Active', product: 'headphones', notes: 'VP Engineering', bio: 'VP of Engineering overseeing all technical teams and driving innovation across the organization.' },
]

export const departmentOptions = [
    { value: 'Engineering', label: 'Engineering' },
    { value: 'Marketing', label: 'Marketing' },
    { value: 'Sales', label: 'Sales' },
    { value: 'HR', label: 'HR' },
    { value: 'Finance', label: 'Finance' },
]

export const statusOptions = [
    { value: 'Active', label: 'Active' },
    { value: 'Inactive', label: 'Inactive' },
    { value: 'On Leave', label: 'On Leave' },
]

export const productOptions = [
    { id: 'laptop', name: 'Laptop Pro 15"', group: 'Electronics', icon: '💻' },
    { id: 'phone', name: 'Smartphone X12', group: 'Electronics', icon: '📱' },
    { id: 'headphones', name: 'Wireless Headphones', group: 'Electronics', icon: '🎧' },
    { id: 'shirt', name: 'Cotton T-Shirt', group: 'Clothing', icon: '👔' },
    { id: 'jeans', name: 'Slim Fit Jeans', group: 'Clothing', icon: '👖' },
    { id: 'sneakers', name: 'Running Sneakers', group: 'Clothing', icon: '👟' },
    { id: 'apple', name: 'Organic Apples', group: 'Food', icon: '🍎' },
    { id: 'bread', name: 'Whole Grain Bread', group: 'Food', icon: '🍞' },
    { id: 'coffee', name: 'Premium Coffee', group: 'Food', icon: '☕' },
]

// The small grid of CS02 / CS04: the first 8 employees, four columns
export const smallEmployees = employees.slice(0, 8)

export const smallEmployeeColumns = [
    { field: 'id', title: 'ID', width: '50px', horizontalAlign: 'center' },
    { field: 'name', title: 'Name', width: '140px' },
    { field: 'department', title: 'Department', width: '100px' },
    { field: 'salary', title: 'Salary', width: '90px', horizontalAlign: 'right', getDisplayValueCallback: ({ value }) => value != null ? `$${value.toLocaleString()}` : '' },
]
