import { describe, expect, it } from 'vitest'
import type { ListItem } from './listsApi'
import { itemTree, keepWithParents, subItemsOf } from './tree'

const item = (id: string, over: Partial<ListItem> = {}): ListItem => ({ id, text: id, done: false, memberId: null, order: 0, ...over })

describe('steps under a to-do', () => {
  const items = [
    item('a', { createdBy: 'andrew' }),
    item('a1', { parentId: 'a', createdBy: 'lydia' }),
    item('a2', { parentId: 'a', done: true }),
    item('b', { createdBy: 'lydia' }),
    // Its to-do is gone: it stands on its own.
    item('c1', { parentId: 'gone' }),
    // A step of a step: one level only, so it stands alone too.
    item('d', { parentId: 'a1' }),
    item('e', { parentId: 'e' }),
  ]

  it('puts steps under their to-do, one level deep', () => {
    const t = itemTree(items)
    expect(t.roots.map((i) => i.id)).toEqual(['a', 'b', 'c1', 'd', 'e'])
    expect(t.kids.get('a')?.map((i) => i.id)).toEqual(['a1', 'a2'])
    expect(t.parentOf(items[1])?.id).toBe('a')
    expect(t.parentOf(items[5])).toBeNull()
    expect(subItemsOf(items, 'a').map((i) => i.id)).toEqual(['a1', 'a2'])
    expect(subItemsOf(items, 'e')).toEqual([])
  })

  it('keeps steps with their to-do when showing one person', () => {
    expect(keepWithParents(items, (i) => i.createdBy === 'andrew').map((i) => i.id)).toEqual(['a', 'a1', 'a2'])
    expect(keepWithParents(items, (i) => i.createdBy === 'lydia').map((i) => i.id)).toEqual(['b'])
  })
})
