import type { ListItem } from './listsApi'

/**
 * Sub-items: a to-do can have steps under it ("Guest bathroom" → "Paint the trim", "Replace the
 * pocket door"), one level deep. A step whose to-do is gone, or is itself a step, stands alone.
 */
export interface ItemTree {
  /** Top-level items: what's not a step of another. */
  roots: ListItem[]
  /** Each to-do's steps (open and checked off), by its id. */
  kids: Map<string, ListItem[]>
  /** The to-do an item is a step of, if any. */
  parentOf: (item: ListItem) => ListItem | null
}

export function itemTree(items: ListItem[]): ItemTree {
  const byId = new Map(items.map((i) => [i.id, i]))
  const parentOf = (i: ListItem) => {
    const p = i.parentId && i.parentId !== i.id ? byId.get(i.parentId) : undefined
    return p && !p.parentId ? p : null
  }
  const kids = new Map<string, ListItem[]>()
  const roots: ListItem[] = []
  for (const i of items) {
    const p = parentOf(i)
    if (p) kids.set(p.id, [...(kids.get(p.id) ?? []), i])
    else roots.push(i)
  }
  return { roots, kids, parentOf }
}

/** An item's steps still on the list, open or checked off. */
export const subItemsOf = (items: ListItem[], parentId: string) => items.filter((i) => i.parentId === parentId && i.id !== parentId)

/**
 * Narrows a list to some items (one person's) and keeps steps with their to-do: a step shows
 * when its to-do does, whoever's it is.
 */
export function keepWithParents(items: ListItem[], keep: (i: ListItem) => boolean): ListItem[] {
  const { parentOf } = itemTree(items)
  return items.filter((i) => {
    const p = parentOf(i)
    return p ? keep(p) : keep(i)
  })
}
