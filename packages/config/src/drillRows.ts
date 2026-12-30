// Keep the original three-row inventory order. Shorter rows can use
// more of the land without changing which disc slot belongs to a site.
export function drillRows<T>(sites: T[]) {
  return [0, 1, 2].map((row) => {
    const start = Math.round((row * sites.length) / 3)
    const end = Math.round(((row + 1) * sites.length) / 3)
    return { row, start, slots: sites.slice(start, end) }
  })
}

export function offset(column: number, count: number) {
  const spacing = count === 4 ? 40 : count === 3 ? 54 : 72
  return (column - (count - 1) / 2) * spacing
}
