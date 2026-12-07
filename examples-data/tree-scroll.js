// Demo data for examples-tree-scroll.html — a synthetic 3-level organisation tree.
// ORGANIZATION_COUNT roots × SUB_ORGS_PER_ROOT sub-orgs × TEAMS_PER_SUB_ORG teams: 12,100 rows,
// plenty for stressing virtual + infinite scroll without browser sluggishness.
export const ORGANIZATION_COUNT = 100
const SUB_ORGS_PER_ROOT = 20
const TEAMS_PER_SUB_ORG = 5

/** One root organisation and all its descendants, in tree order (paths `r1`, `r1.s1`, `r1.s1.t1`). */
export function buildOrganizationSubtree(rootIndex) {
    const rootPath = `r${rootIndex}`
    const rows = [{
        path: rootPath,
        name: `Organization ${rootIndex}`,
        level: 0,
        headcount: 100 + (rootIndex * 7) % 400,
        budget: 1_000_000 + (rootIndex * 137_000) % 5_000_000,
    }]
    for (let subIndex = 1; subIndex <= SUB_ORGS_PER_ROOT; subIndex++) {
        const subPath = `${rootPath}.s${subIndex}`
        rows.push({
            path: subPath,
            name: `Sub-org ${rootIndex}.${subIndex}`,
            level: 1,
            headcount: 20 + (subIndex * 11) % 60,
            budget: 200_000 + (subIndex * 31_000) % 800_000,
        })
        for (let teamIndex = 1; teamIndex <= TEAMS_PER_SUB_ORG; teamIndex++) {
            rows.push({
                path: `${subPath}.t${teamIndex}`,
                name: `Team ${rootIndex}.${subIndex}.${teamIndex}`,
                level: 2,
                headcount: 4 + (teamIndex * 3) % 12,
                budget: 40_000 + (teamIndex * 5_700) % 120_000,
            })
        }
    }
    return rows
}

/** Roots `first`..`last` (inclusive) with their subtrees. */
export function buildOrganizations(first, last) {
    const rows = []
    for (let rootIndex = first; rootIndex <= last; rootIndex++) rows.push(...buildOrganizationSubtree(rootIndex))
    return rows
}

export const organizationColumns = [
    { field: 'name', title: 'Organization', width: '320px', isTree: true },
    { field: 'headcount', title: 'Headcount', width: '120px', horizontalAlign: 'right',
        getDisplayValueCallback: ({ value }) => value != null ? value.toLocaleString() : '' },
    { field: 'budget', title: 'Annual Budget', width: '160px', horizontalAlign: 'right',
        getDisplayValueCallback: ({ value }) => value != null ? `$${(value / 1_000_000).toFixed(1)}M` : '' },
    { field: 'path', title: 'Path', width: '180px' },
]
