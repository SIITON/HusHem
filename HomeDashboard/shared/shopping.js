const display = (s) => s.trim().replace(/\s+/g, ' ')
const key = (s) => display(s).toLocaleLowerCase('sv-SE')

export function shoppingGroups(items) {
  const groups = new Map()
  for (const item of items) {
    if (item.done || item.archived) continue
    const category = display(item.category)
    const id = key(category)
    if (!groups.has(id)) groups.set(id, { id, category, items: [] })
    groups.get(id).items.push(item)
  }
  return [...groups.values()].sort(
    (a, b) => Number(!a.id) - Number(!b.id) || a.id.localeCompare(b.id, 'sv-SE'),
  )
}

export function recentItems(items, archived, search = '') {
  const query = key(search)
  const seen = new Set(items.filter((i) => !i.done).map((i) => key(i.name)))
  const recent = []
  for (const item of [...items, ...archived]
    .filter((i) => i.done)
    .sort((a, b) => b.updatedAt - a.updatedAt || b.revision - a.revision)) {
    const id = key(item.name)
    if (seen.has(id) || !id.includes(query)) continue
    recent.push(item)
    seen.add(id)
    if (recent.length === 6) break
  }
  return recent
}
