// Demo data for examples-contextmenu.html — the products every grid on the page shows.
export const products = [
    { id: 1, name: 'Laptop Pro', category: 'Electronics', price: 1299, stock: 15, active: true, sku: 'LP-001', supplier: 'TechCorp', weight: 2.1, rating: 4.8, discount: 0 },
    { id: 2, name: 'Wireless Mouse', category: 'Electronics', price: 49, stock: 120, active: true, sku: 'WM-002', supplier: 'PeripheralsInc', weight: 0.1, rating: 4.5, discount: 10 },
    { id: 3, name: 'Office Chair', category: 'Furniture', price: 299, stock: 8, active: true, sku: 'OC-003', supplier: 'ComfortSeating', weight: 15.0, rating: 4.2, discount: 0 },
    { id: 4, name: 'Standing Desk', category: 'Furniture', price: 599, stock: 3, active: false, sku: 'SD-004', supplier: 'ErgoWorks', weight: 35.0, rating: 4.7, discount: 15 },
    { id: 5, name: 'Monitor 27"', category: 'Electronics', price: 449, stock: 22, active: true, sku: 'MN-005', supplier: 'DisplayTech', weight: 5.5, rating: 4.6, discount: 5 },
    { id: 6, name: 'Keyboard RGB', category: 'Electronics', price: 89, stock: 65, active: true, sku: 'KB-006', supplier: 'PeripheralsInc', weight: 0.8, rating: 4.4, discount: 0 },
    { id: 7, name: 'Desk Lamp', category: 'Furniture', price: 45, stock: 0, active: false, sku: 'DL-007', supplier: 'LightingPro', weight: 1.2, rating: 3.9, discount: 20 },
    { id: 8, name: 'Webcam HD', category: 'Electronics', price: 79, stock: 34, active: true, sku: 'WC-008', supplier: 'TechCorp', weight: 0.2, rating: 4.3, discount: 0 },
]

// The read-only columns of CM01 and CM05
export const productColumns = [
    { field: 'id', title: 'ID', width: '60px', horizontalAlign: 'center' },
    { field: 'name', title: 'Product Name', isSortable: true },
    { field: 'category', title: 'Category', isSortable: true, width: '120px' },
    { field: 'price', title: 'Price', width: '100px', horizontalAlign: 'right', getDisplayValueCallback: ({ value }) => `$${value.toFixed(2)}` },
    { field: 'stock', title: 'Stock', width: '80px', horizontalAlign: 'center' },
    { field: 'active', title: 'Status', width: '80px', horizontalAlign: 'center', getDisplayValueCallback: ({ value }) => (value ? '✓' : '✗') },
]
