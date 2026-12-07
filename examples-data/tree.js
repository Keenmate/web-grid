// Demo data for examples-tree.html — an org chart with ltree-style paths, a file tree, and the
// column formatters the org-chart demos share.
const organizations = [
    // Path '1' — Acme Corp (root)
    { path: '1', name: 'Acme Corp', headcount: 412, budget: 18_500_000, location: 'Global', founded: 1998, status: 'Active' },

    // Path '1.1' — Engineering
    { path: '1.1', name: 'Engineering', headcount: 184, budget: 9_200_000, location: 'San Francisco', founded: 1999, status: 'Active' },
    { path: '1.1.1', name: 'Platform Team', headcount: 24, budget: 1_400_000, location: 'San Francisco', founded: 2014, status: 'Active' },
    { path: '1.1.1.1', name: 'Infrastructure', headcount: 9, budget: 580_000, location: 'San Francisco', founded: 2017, status: 'Active' },
    { path: '1.1.1.2', name: 'Build Tooling', headcount: 6, budget: 320_000, location: 'San Francisco', founded: 2018, status: 'Active' },
    { path: '1.1.2', name: 'Product Apps', headcount: 92, budget: 4_800_000, location: 'San Francisco', founded: 2010, status: 'Active' },
    { path: '1.1.2.1', name: 'Web', headcount: 36, budget: 1_900_000, location: 'San Francisco', founded: 2011, status: 'Active' },
    { path: '1.1.2.2', name: 'Mobile', headcount: 28, budget: 1_500_000, location: 'San Francisco', founded: 2013, status: 'Active' },
    { path: '1.1.2.3', name: 'API', headcount: 28, budget: 1_400_000, location: 'San Francisco', founded: 2012, status: 'Active' },
    { path: '1.1.3', name: 'Data Science', headcount: 18, budget: 1_200_000, location: 'New York', founded: 2019, status: 'Active' },

    // Path '1.2' — Sales
    { path: '1.2', name: 'Sales', headcount: 96, budget: 4_100_000, location: 'New York', founded: 2000, status: 'Active' },
    { path: '1.2.1', name: 'Enterprise', headcount: 42, budget: 2_300_000, location: 'New York', founded: 2005, status: 'Active' },
    { path: '1.2.2', name: 'SMB', headcount: 38, budget: 1_400_000, location: 'New York', founded: 2008, status: 'Active' },
    { path: '1.2.3', name: 'Channel', headcount: 16, budget: 400_000, location: 'New York', founded: 2015, status: 'Reorganizing' },

    // Path '1.3' — Marketing
    { path: '1.3', name: 'Marketing', headcount: 54, budget: 2_700_000, location: 'Los Angeles', founded: 2002, status: 'Active' },
    { path: '1.3.1', name: 'Brand', headcount: 18, budget: 1_100_000, location: 'Los Angeles', founded: 2002, status: 'Active' },
    { path: '1.3.2', name: 'Demand Gen', headcount: 22, budget: 1_200_000, location: 'Los Angeles', founded: 2007, status: 'Active' },
    { path: '1.3.3', name: 'Content', headcount: 14, budget: 400_000, location: 'Remote', founded: 2014, status: 'Active' },

    // Path '1.4' — Operations
    { path: '1.4', name: 'Operations', headcount: 78, budget: 2_500_000, location: 'Chicago', founded: 1999, status: 'Active' },
    { path: '1.4.1', name: 'Finance', headcount: 22, budget: 900_000, location: 'Chicago', founded: 1999, status: 'Active' },
    { path: '1.4.2', name: 'HR', headcount: 18, budget: 700_000, location: 'Chicago', founded: 1999, status: 'Active' },
    { path: '1.4.3', name: 'Legal', headcount: 8, budget: 600_000, location: 'Chicago', founded: 2001, status: 'Active' },
    { path: '1.4.4', name: 'IT', headcount: 30, budget: 300_000, location: 'Chicago', founded: 2003, status: 'Frozen' },
]

/** A fresh copy of the org chart, so each demo edits its own rows. */
export const getOrganizations = () => organizations.map(organization => ({ ...organization }))

/** Paths that are the parent of some row: a row is a leaf when its path isn't in here. */
export const organizationParentPaths = new Set(
    organizations.filter(organization => organization.path.includes('.'))
        .map(organization => organization.path.slice(0, organization.path.lastIndexOf('.'))))

// Column formatters the org-chart demos share
export const formatHeadcount = ({ value }) => value != null ? value.toLocaleString() : ''
export const formatBudget = ({ value }) => value != null ? `$${(value / 1_000_000).toFixed(1)}M` : ''
export const getStatusCellClass = ({ value }) => value === 'Active' ? null : 'status-warn'
/** For getCustomStylesCallback: the class getStatusCellClass gives a non-active status. */
export const statusStyles = '.status-warn { color: light-dark(#b54708, #fdba74); font-weight: 500; }'

export const files = [
    { path: '/src', name: 'src', size: null, kind: 'folder' },
    { path: '/src/components', name: 'components', size: null, kind: 'folder' },
    { path: '/src/components/Grid', name: 'Grid', size: null, kind: 'folder' },
    { path: '/src/components/Grid/Grid.tsx', name: 'Grid.tsx', size: 12_480, kind: 'file' },
    { path: '/src/components/Grid/Grid.css', name: 'Grid.css', size: 3_120, kind: 'file' },
    { path: '/src/components/Header.tsx', name: 'Header.tsx', size: 2_200, kind: 'file' },
    { path: '/src/index.ts', name: 'index.ts', size: 480, kind: 'file' },
    { path: '/src/utils', name: 'utils', size: null, kind: 'folder' },
    { path: '/src/utils/format.ts', name: 'format.ts', size: 920, kind: 'file' },
    { path: '/src/utils/parse.ts', name: 'parse.ts', size: 1_640, kind: 'file' },
    { path: '/tests', name: 'tests', size: null, kind: 'folder' },
    { path: '/tests/Grid.test.ts', name: 'Grid.test.ts', size: 4_200, kind: 'file' },
    { path: '/package.json', name: 'package.json', size: 1_240, kind: 'file' },
]
