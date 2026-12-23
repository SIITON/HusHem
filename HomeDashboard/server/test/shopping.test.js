import test from 'node:test'
import assert from 'node:assert/strict'
import { recentItems, shoppingGroups } from '../../shared/shopping.js'
test('repeat shopping keeps most recent quantity, excludes outstanding entries and groups by category', () => {
  const milk = { name: 'Mjölk', quantity: '2 l', category: 'Mejeri', updatedAt: 2 }
  const archived = [
    { ...milk, done: true, archived: true },
    { ...milk, name: 'MJÖLK', quantity: '1 l', updatedAt: 1, done: true, archived: true },
  ]
  assert.equal(recentItems([], archived, 'mjÖ')[0].quantity, '2 l')
  const items = [
    { ...milk, name: '  mjölk ' },
    { ...milk, name: 'Ost', category: ' mejeri ' },
    { ...milk, name: 'Päron', category: 'Frukt' },
    { ...milk, name: 'Bröd', category: '' },
  ]
  assert.deepEqual(recentItems(items, archived), [])
  const groups = shoppingGroups([...items, ...archived])
  assert.deepEqual(
    groups.map((g) => g.category),
    ['Frukt', 'Mejeri', ''],
  )
  assert.equal(groups[1].items.length, 2)
})
