import { useEffect, useRef, useState } from 'react'
import { PeopleFilter } from '../../components/PeopleFilter'
import { itemOwner, personFor, readPeopleDefault } from '../../lib/peopleView'
import type { Member } from '../../types'
import { useSettings } from '../settings/SettingsContext'
import { addListItem } from './addItem'
import { keepWithParents, subItemsOf } from './tree'
import { addAisles, addCategories, addItems, clearCompleted, createList, deleteCategory, deleteList, removeItems, setItemsDone, ensureDefaultLists, groceryListId, learnCategory, moveCategory, moveItem, needsAisles, setAutoSort, renameCategory, setItemDone, updateItem, updateList, watchItems, watchLists, type FamilyList, type ListItem } from './listsApi'
import { ListsBoard } from './ListsBoard'
import { useUndo } from '../../lib/undo'

/**
 * Two pages share this: Groceries (the grocery list alone, with its store aisles) and Lists
 * (the to-do list and any lists the household made).
 */
export function ListsPage({ familyId, userId, members, show = 'lists' }: { familyId: string; userId: string; members: Member[]; show?: 'lists' | 'groceries' }) {
  const { offer } = useUndo()
  const groceries = show === 'groceries'
  const [all, setLists] = useState<FamilyList[] | null>(null)
  const lists = (all ?? []).filter((l) => (l.kind === 'grocery') === groceries)
  const [items, setItems] = useState<Record<string, ListItem[]>>({})
  const [error, setError] = useState<string | null>(null)
  const { settings } = useSettings()
  const report = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const [view, setView] = useState(() => readPeopleDefault('lists'))
  const only = groceries ? null : personFor(view, userId, members.map((m) => m.id))
  // One person: just their items (their section, or shared items they added) and just their section.
  // A to-do's steps show with it, whoever added them.
  const shownItems = only ? Object.fromEntries(Object.entries(items).map(([id, list]) => [id, keepWithParents(list, (i) => itemOwner(i) === only)])) : items
  const stepsOf = (l: FamilyList, i: ListItem) => (i.parentId ? [] : subItemsOf(items[l.id] ?? [], i.id))
  const shownMembers = only ? members.filter((m) => m.id === only) : members

  useEffect(() => {
    ensureDefaultLists(familyId, userId).catch(report)
    return watchLists(familyId, setLists)
  }, [familyId, userId])

  // The Groceries page always has a list to show: one deleted earlier comes back empty.
  const missing = groceries && all !== null && !lists.length
  useEffect(() => {
    if (missing) groceryListId(familyId, userId, []).catch(report)
  }, [missing, familyId, userId])

  const listIds = lists.map((l) => l.id).join(',')
  useEffect(() => {
    const ids = listIds ? listIds.split(',') : []
    const stops = ids.map((id) => watchItems(familyId, id, (next) => setItems((cur) => ({ ...cur, [id]: next }))))
    return () => stops.forEach((s) => s())
  }, [familyId, listIds])

  // Grocery lists sort themselves into store aisles: the first time one is seen without them
  // (once its items have loaded), the aisles are added and what's on it is filed.
  const sorted = useRef(new Set<string>())
  useEffect(() => {
    for (const l of lists) {
      if (!needsAisles(l) || !items[l.id] || sorted.current.has(l.id)) continue
      sorted.current.add(l.id)
      addAisles(familyId, l, items[l.id]).catch(report)
    }
  }, [familyId, lists, items])

  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error} <button className="link" onClick={() => setError(null)}>Dismiss</button>
        </p>
      )}
      {!groceries && <PeopleFilter members={members} userId={userId} value={view} onChange={setView} label="Show list items for" />}
      <ListsBoard
        heading={groceries ? 'Groceries' : 'Lists'}
        canCreate={!groceries}
        lists={lists}
        items={shownItems}
        members={shownMembers}
        doneDays={settings.listDoneDays}
        onAdd={(l, text, memberId, categoryId) => addListItem({ familyId, userId, list: l, items: items[l.id] ?? [], text, memberId, categoryId, keepDays: settings.listDoneDays, offer, report })}
        onAddSub={(l, parent, text) => addItems(familyId, l.id, userId, [text], parent.memberId ?? null, { categoryId: parent.categoryId ?? null, parentId: parent.id }).catch(report)}
        onToggle={(l, i) => {
          // Checking off a to-do checks off its steps too (Undo puts them all back).
          const open = i.done ? [] : stepsOf(l, i).filter((s) => !s.done)
          if (!open.length) return void setItemDone(familyId, l.id, i.id, !i.done, settings.listDoneDays).catch(report)
          const ids = [i.id, ...open.map((s) => s.id)]
          setItemsDone(familyId, l.id, ids, true, settings.listDoneDays).catch(report)
          offer(`Done: “${i.text}” and ${open.length} step${open.length === 1 ? '' : 's'}`, () => setItemsDone(familyId, l.id, ids, false))
        }}
        onEditItem={(l, i, changes) => {
          // Made a step of another to-do: it goes where that one is.
          const parent = changes.parentId ? (items[l.id] ?? []).find((x) => x.id === changes.parentId) : undefined
          const full = parent ? { ...changes, categoryId: parent.categoryId ?? null, memberId: parent.memberId ?? null } : changes
          updateItem(familyId, l.id, i.id, full, stepsOf(l, i)).catch(report)
          // A grocery item moved to another category: next time it (and ones like it) file there.
          if (changes.categoryId !== undefined) learnCategory(familyId, l, changes.text ?? i.text, changes.categoryId).catch(report)
        }}
        onMoveItem={(l, i, to) => {
          moveItem(familyId, l.id, i.id, to, stepsOf(l, i)).catch(report)
          if ((to.categoryId ?? null) !== (i.categoryId ?? null) && !to.memberId && !to.parentId) learnCategory(familyId, l, i.text, to.categoryId).catch(report)
        }}
        onAddCategory={(l, name) => addCategories(familyId, l, [name]).catch(report)}
        onAutoSort={(l, on) => {
          sorted.current.add(l.id)
          setAutoSort(familyId, l, items[l.id] ?? [], on).catch(report)
        }}
        onRenameCategory={(l, id, name) => renameCategory(familyId, l, id, name).catch(report)}
        onMoveCategory={(l, id, by) => moveCategory(familyId, l, id, by).catch(report)}
        onDeleteCategory={(l, id) => deleteCategory(familyId, l, id, items[l.id] ?? []).then((r) => offer(`Removed “${l.categories?.find((c) => c.id === id)?.name ?? 'category'}”`, r), report)}
        onDelete={(l, i) => {
          // A to-do goes with its steps; Undo brings them all back.
          const steps = stepsOf(l, i)
          const { done, restore } = removeItems(familyId, l.id, [i, ...steps])
          done.catch(report)
          offer(steps.length ? `Removed “${i.text}” and ${steps.length} step${steps.length === 1 ? '' : 's'}` : `Removed “${i.text}”`, restore)
        }}
        onClearDone={(l) => clearCompleted(familyId, l.id, items[l.id] ?? []).catch(report)}
        onRename={(l, title) => updateList(familyId, l.id, { title }).catch(report)}
        onToggleSections={(l) => updateList(familyId, l.id, { sections: !l.sections }).catch(report)}
        onDeleteList={(l) => deleteList(familyId, l.id).then((r) => offer(`Deleted “${l.title}”`, r), report)}
        onCreateList={(title) => createList(familyId, userId, title, (lists.at(-1)?.order ?? 0) + 1).catch(report)}
      />
    </>
  )
}
