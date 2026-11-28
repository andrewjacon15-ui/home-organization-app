import { Select } from '../../components/Select'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { placeFor, useItemDrag } from './useItemDrag'
import { useTickOff } from './useTickOff'
import { itemTree, type ItemTree } from './tree'
import type { Member } from '../../types'
import type { FamilyList, ItemChanges, ItemPlace, ListCategory, ListItem } from './listsApi'
import { AddIcon, ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, CloseIcon, DoneIcon, GripIcon, PencilIcon, SubItemsIcon } from '../../components/Icons'

export interface ListActions {
  /** categoryId undefined = let the list file it (store aisles); null = the list's top. */
  onAdd: (list: FamilyList, text: string, memberId: string | null, categoryId?: string | null) => void
  /** A step under a to-do: it goes where the to-do is (its category, its person). */
  onAddSub: (list: FamilyList, parent: ListItem, text: string) => void
  onToggle: (list: FamilyList, item: ListItem) => void
  onDelete: (list: FamilyList, item: ListItem) => void
  onEditItem: (list: FamilyList, item: ListItem, changes: ItemChanges) => void
  /** Press-and-hold drag: a new place in the order, and maybe another category, person, or to-do to be a step of. */
  onMoveItem: (list: FamilyList, item: ListItem, to: ItemPlace) => void
  onClearDone: (list: FamilyList) => void
  onRename: (list: FamilyList, title: string) => void
  onToggleSections: (list: FamilyList) => void
  onDeleteList: (list: FamilyList) => void
  onCreateList: (title: string) => void
  onAddCategory: (list: FamilyList, name: string) => void
  /** Grocery lists: sort into store aisles (on by default), or not. */
  onAutoSort: (list: FamilyList, on: boolean) => void
  onRenameCategory: (list: FamilyList, categoryId: string, name: string) => void
  onMoveCategory: (list: FamilyList, categoryId: string, by: -1 | 1) => void
  onDeleteCategory: (list: FamilyList, categoryId: string) => void
}

interface Props extends ListActions {
  lists: FamilyList[]
  items: Record<string, ListItem[]>
  members: Member[]
  /** Days a checked-off item is kept (0 = until cleared), for the Done note. */
  doneDays?: number
  /** The page's heading ("Lists", or "Groceries" on the grocery page). */
  heading?: string
  /** Whether new lists can be made here (not on the grocery page). */
  canCreate?: boolean
}

const byOrder = (a: ListItem, b: ListItem) => a.order - b.order

/** A grocery list that files new items under their store aisle: its aisles don't each need an add box. */
const filesItself = (l: FamilyList) => l.kind === 'grocery' && l.autoSort !== false

/** Which to-dos are folded shut, on this device (a short list of ids). */
const FOLDS_KEY = 'list-folds'
function readFolds(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(FOLDS_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}
function useFolds() {
  const [folded, setFolded] = useState(readFolds)
  const toggle = (id: string) =>
    setFolded((cur) => {
      const next = new Set(cur)
      if (!next.delete(id)) next.add(id)
      try {
        localStorage.setItem(FOLDS_KEY, JSON.stringify([...next].slice(-300)))
      } catch {
        // Private mode: folds last until the page reloads.
      }
      return next
    })
  return { folded, toggle }
}

/** Lists side by side, like Skylight's Lists screen. */
export function ListsBoard({ lists, items, members, onCreateList, doneDays = 30, heading = 'Lists', canCreate = true, ...actions }: Props) {
  const [newTitle, setNewTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const folds = useFolds()

  return (
    <section className="lists" aria-label={heading}>
      <div className="lists__head">
        <h1 className="page-title">{heading}</h1>
        {!canCreate ? null : adding ? (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newTitle.trim()) return
              onCreateList(newTitle)
              setNewTitle('')
              setAdding(false)
            }}
          >
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="List name" aria-label="New list name" maxLength={80} autoFocus />
            <button className="button button--primary" disabled={!newTitle.trim()}>
              Create
            </button>
            <button type="button" className="button" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <button type="button" className="button" onClick={() => setAdding(true)}>
            <AddIcon />
            New list
          </button>
        )}
      </div>
      <div className="lists__columns">
        {lists.map((l) => (
          <ListColumn key={l.id} list={l} items={items[l.id] ?? []} members={members} doneDays={doneDays} folds={folds} {...actions} />
        ))}
      </div>
    </section>
  )
}

type ColumnProps = Omit<ListActions, 'onCreateList'> & { list: FamilyList; items: ListItem[]; members: Member[]; doneDays: number; folds: ReturnType<typeof useFolds> }

function ListColumn({ list, items, members, doneDays, folds, ...a }: ColumnProps) {
  const [menu, setMenu] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [newCategory, setNewCategory] = useState(false)
  const categories = list.categories ?? []
  const catIds = new Set(categories.map((c) => c.id))
  const tree = itemTree(items)
  // Steps sit under their to-do; everything else below is about the top-level items.
  const allOpen = items.filter((i) => !i.done)
  const open = tree.roots.filter((i) => !i.done).sort(byOrder)
  const done = tree.roots.filter((i) => i.done).sort(byOrder)
  const sectionIds = new Set(members.map((m) => m.id))
  const shared = list.sections ? open.filter((i) => !i.memberId || !sectionIds.has(i.memberId)) : open
  const top = shared.filter((i) => !i.categoryId || !catIds.has(i.categoryId))
  // Which group an open item is in: a to-do's steps, a person's section, a category, or the list's top.
  const groupOf = (i: ListItem) => {
    const p = tree.parentOf(i)
    if (p) return `sub:${p.id}`
    return list.sections && i.memberId && sectionIds.has(i.memberId) ? `member:${i.memberId}` : i.categoryId && catIds.has(i.categoryId) ? `cat:${i.categoryId}` : 'top'
  }
  const drag = useItemDrag((id, t) => {
    const item = allOpen.find((i) => i.id === id)
    if (!item) return
    let where: Omit<ItemPlace, 'order'>
    if (t.group.startsWith('sub:')) {
      // Dropped among a to-do's steps: it becomes one (a to-do with steps of its own can't).
      const parent = items.find((i) => i.id === t.group.slice(4))
      if (!parent || parent.id === id || tree.kids.has(id)) return
      where = { categoryId: parent.categoryId ?? null, memberId: parent.memberId ?? null, parentId: parent.id }
    } else {
      where = t.group.startsWith('member:') ? { categoryId: null, memberId: t.group.slice(7) } : { categoryId: t.group.startsWith('cat:') ? t.group.slice(4) : null, memberId: null }
      if (tree.parentOf(item)) where.parentId = null
    }
    const to = placeFor(allOpen.filter((i) => i.id !== id && groupOf(i) === t.group), t)
    if (groupOf(item) === t.group && Math.abs(to - item.order) < 1e-9) return
    a.onMoveItem(list, item, { order: to, ...where })
  })
  // Lists other than groceries can have steps under a to-do.
  const nest: Nesting | undefined =
    list.kind === 'grocery'
      ? undefined
      : { tree, folded: folds.folded, toggleFold: folds.toggle, onAddSub: a.onAddSub, parents: open }
  const rowProps: RowProps = { list, categories, onToggle: a.onToggle, onDelete: a.onDelete, onEditItem: a.onEditItem, drag, nest }

  return (
    <article className={`list-col list-col--${list.kind}${drag.dragId ? ' list-col--dragging' : ''}`} aria-label={list.title}>
      <header className="list-col__head">
        {renaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const v = (new FormData(e.currentTarget).get('title') as string).trim()
              if (v) a.onRename(list, v)
              setRenaming(false)
            }}
          >
            <input name="title" defaultValue={list.title} aria-label="List name" maxLength={80} autoFocus onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
          </form>
        ) : (
          <h2 className="list-col__title">{list.title}</h2>
        )}
        <span className="list-col__count" aria-label={`${open.length} to do`}>
          {open.length}
        </span>
        <div className="list-col__menu">
          <button type="button" className="icon-button" aria-label={`${list.title} options`} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            ⋯
          </button>
          {menu && (
            <div className="menu" role="menu">
              <button type="button" role="menuitem" onClick={() => (setMenu(false), setRenaming(true))}>
                Rename
              </button>
              <button type="button" role="menuitem" onClick={() => (setMenu(false), setNewCategory(true))}>
                Add category
              </button>
              {list.kind === 'grocery' && (
                <button type="button" role="menuitemcheckbox" aria-checked={list.autoSort !== false} onClick={() => (setMenu(false), a.onAutoSort(list, list.autoSort === false))}>
                  {list.autoSort !== false && <DoneIcon width={16} height={16} aria-hidden />}Sort by store aisle
                </button>
              )}
              <button type="button" role="menuitemcheckbox" aria-checked={list.sections} onClick={() => (setMenu(false), a.onToggleSections(list))}>
                {list.sections && <DoneIcon width={16} height={16} aria-hidden />}Sections by person
              </button>
              <button type="button" role="menuitem" disabled={done.length === 0} onClick={() => (setMenu(false), a.onClearDone(list))}>
                Clear completed
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu__danger"
                onClick={() => {
                  setMenu(false)
                  a.onDeleteList(list)
                }}
              >
                Delete list
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="list-zone" data-drop-group="top">
        <AddItem label={`Add to ${list.title}`} onAdd={(text) => a.onAdd(list, text, null)} />
        {newCategory && (
          <NameForm
            label="New category name"
            placeholder="e.g. Produce, Errands, Party"
            onSave={(name) => (a.onAddCategory(list, name), setNewCategory(false))}
            onCancel={() => setNewCategory(false)}
          />
        )}
        <Items {...rowProps} items={top} group="top" />
      </div>

      {categories.map((c, ci) => (
        <CategorySection key={c.id} category={c} first={ci === 0} last={ci === categories.length - 1} items={shared.filter((i) => i.categoryId === c.id)} rowProps={rowProps} actions={a} />
      ))}

      {list.sections &&
        members.map((m) => {
          const mine = open.filter((i) => i.memberId === m.id)
          return (
            <section key={m.id} className="list-section" data-drop-group={`member:${m.id}`} aria-label={`${m.displayName.split(' ')[0]}'s items`} style={{ '--pill': m.color } as CSSProperties}>
              <h3 className="list-section__title">{m.displayName.split(' ')[0]}</h3>
              <AddItem label={`Add for ${m.displayName.split(' ')[0]}`} onAdd={(text) => a.onAdd(list, text, m.id, null)} />
              <Items {...rowProps} items={mine} group={`member:${m.id}`} />
            </section>
          )
        })}

      {done.length > 0 && (
        <details className="done-section">
          <summary>
            Done ({done.length}){doneDays > 0 && <span className="done-section__note"> · removed after {doneDays} days</span>}
          </summary>
          <Items {...rowProps} items={done} />
        </details>
      )}
    </article>
  )
}

function CategorySection({ category, first, last, items, rowProps, actions: a }: { category: ListCategory; first: boolean; last: boolean; items: ListItem[]; rowProps: RowProps; actions: Omit<ListActions, 'onCreateList'> }) {
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const list = rowProps.list
  // A grocery list files new items under their aisle itself, so each aisle's add box waits behind a +.
  // Other lists' categories ("Indoors", "Outdoors") always have one, like a person's section.
  const tucked = filesItself(list)
  return (
    <section className="list-category" data-drop-group={`cat:${category.id}`} aria-label={category.name}>
      {editing ? (
        <div className="list-category__edit">
          <NameForm label="Category name" initial={category.name} onSave={(name) => (a.onRenameCategory(list, category.id, name), setEditing(false))} onCancel={() => setEditing(false)} />
          <div className="row">
            <button type="button" className="icon-button" aria-label={`Move ${category.name} up`} disabled={first} onClick={() => a.onMoveCategory(list, category.id, -1)}>
              <ArrowUpIcon size={18} />
            </button>
            <button type="button" className="icon-button" aria-label={`Move ${category.name} down`} disabled={last} onClick={() => a.onMoveCategory(list, category.id, 1)}>
              <ArrowDownIcon size={18} />
            </button>
            <button
              type="button"
              className="link menu__danger"
              onClick={() => {
                a.onDeleteCategory(list, category.id)
              }}
            >
              Remove category
            </button>
          </div>
        </div>
      ) : (
        <h3 className="list-category__title">
          <span>{category.name}</span>
          <span className="list-category__count">{items.length || ''}</span>
          {tucked && (
            <button type="button" className="icon-button list-category__edit-btn" aria-label={`Add item to ${category.name}`} aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
              <AddIcon size={16} />
            </button>
          )}
          <button type="button" className="icon-button list-category__edit-btn" aria-label={`Edit ${category.name}`} onClick={() => setEditing(true)}>
            <PencilIcon size={15} />
          </button>
        </h3>
      )}
      {(!tucked || adding) && <AddItem label={`Add to ${category.name}`} placeholder={`Add to ${category.name}`} autoFocus={tucked} onAdd={(text) => a.onAdd(list, text, null, category.id)} />}
      <Items {...rowProps} items={items} group={`cat:${category.id}`} />
    </section>
  )
}

function NameForm({ label, initial = '', placeholder, onSave, onCancel }: { label: string; initial?: string; placeholder?: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial)
  return (
    <form
      className="row name-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onSave(name)
      }}
    >
      <input value={name} onChange={(e) => setName(e.target.value)} aria-label={label} placeholder={placeholder} maxLength={40} autoFocus onKeyDown={(e) => e.key === 'Escape' && onCancel()} />
      <button className="button button--primary" disabled={!name.trim()}>
        Save
      </button>
      <button type="button" className="button" onClick={onCancel}>
        Cancel
      </button>
    </form>
  )
}

/** A box to type into: Enter adds and keeps the box open for the next one. Escape (when it's empty) closes it. */
function AddItem({ label, placeholder = 'Add item', autoFocus, className = '', onAdd, onClose }: { label: string; placeholder?: string; autoFocus?: boolean; className?: string; onAdd: (text: string) => void; onClose?: () => void }) {
  const [text, setText] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    onAdd(text)
    setText('')
  }
  return (
    <form className={`add-item ${className}`} onSubmit={submit}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        maxLength={300}
        autoFocus={autoFocus}
        enterKeyHint="enter"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && onClose) {
            if (text) setText('')
            else onClose()
          }
        }}
        onBlur={() => !text.trim() && onClose?.()}
      />
    </form>
  )
}

/** What a row needs to show steps under a to-do (lists other than groceries). */
interface Nesting {
  tree: ItemTree
  folded: ReadonlySet<string>
  toggleFold: (id: string) => void
  onAddSub: ListActions['onAddSub']
  /** The open top-level to-dos, for "Under" in the editor. */
  parents: ListItem[]
}

interface RowProps {
  list: FamilyList
  categories: ListCategory[]
  onToggle: ListActions['onToggle']
  onDelete: ListActions['onDelete']
  onEditItem: ListActions['onEditItem']
  drag?: ReturnType<typeof useItemDrag>
  nest?: Nesting
}

/**
 * A group of items. With `group` (its whole section is the drop zone, title included, so
 * nothing opens up or moves when an item is picked up), a line shows where a held item lands.
 */
function Items({ items, group, className = '', ...p }: RowProps & { items: ListItem[]; group?: string; className?: string }) {
  const target = group && p.drag?.target?.group === group ? p.drag.target : null
  if (items.length === 0 && !target) return null
  const line = <li key="__drop" className="list-drop" aria-hidden />
  return (
    <ul className={`list-items ${className}`}>
      {items.flatMap((i) => [...(target && target.beforeId === i.id ? [line] : []), <ItemRow key={i.id} item={i} {...p} draggable={!!group && !i.done} />])}
      {target && !target.beforeId && line}
    </ul>
  )
}

/**
 * Tap the circle to check off; tap the words to edit them or move the item to another category;
 * drag the grip, or press and hold anywhere on it, to move it to a new place (in its category or
 * another one, or among a to-do's steps). A to-do with steps shows how many are done, and folds.
 */
function ItemRow({ item: i, draggable = false, ...p }: RowProps & { item: ListItem; draggable?: boolean }) {
  const { list, categories, onToggle, onDelete, onEditItem, drag, nest } = p
  const [editing, setEditing] = useState(false)
  const [addingSub, setAddingSub] = useState(false)
  const { ticking, tick } = useTickOff()
  const leaving = ticking.has(i.id)
  const [text, setText] = useState(i.text)
  const [cat, setCat] = useState(i.categoryId ?? '')
  const [under, setUnder] = useState(i.parentId ?? '')

  const isStep = !!nest?.tree.parentOf(i)
  const steps = nest && !isStep ? (nest.tree.kids.get(i.id) ?? []) : []
  const openSteps = steps.filter((s) => !s.done).sort(byOrder)
  const doneSteps = steps.filter((s) => s.done).sort(byOrder)
  const hasSteps = steps.length > 0
  const shut = hasSteps && !!nest?.folded.has(i.id) && !addingSub
  const showSteps = !!nest && !isStep && (hasSteps || addingSub) && !shut
  const sub = showSteps && (
    <div className="list-subitems" data-drop-group={i.done ? undefined : `sub:${i.id}`} aria-label={`Steps for ${i.text}`} role="group">
      <Items {...p} items={openSteps} group={i.done ? undefined : `sub:${i.id}`} />
      <Items {...p} items={doneSteps} />
      {!i.done && (
        <AddItem
          className="add-item--sub"
          label={`Add a step to ${i.text}`}
          placeholder="Add a step"
          autoFocus={addingSub}
          onAdd={(t) => nest?.onAddSub(list, i, t)}
          onClose={addingSub ? () => setAddingSub(false) : undefined}
        />
      )}
    </div>
  )

  const startSteps = () => {
    setEditing(false)
    if (nest?.folded.has(i.id)) nest.toggleFold(i.id)
    setAddingSub(true)
  }

  if (editing) {
    // Only a to-do without steps of its own can go under another.
    const parents = nest && !hasSteps ? nest.parents.filter((x) => x.id !== i.id) : []
    const save = (e?: FormEvent) => {
      e?.preventDefault()
      const changes: ItemChanges = {}
      if (text.trim() && text.trim() !== i.text) changes.text = text
      if ((under || null) !== (isStep ? (i.parentId ?? null) : null)) changes.parentId = under || null
      if (!under && (cat || null) !== (i.categoryId ?? null)) changes.categoryId = cat || null
      if (Object.keys(changes).length) onEditItem(list, i, changes)
      setEditing(false)
    }
    return (
      <li className={`list-item list-item--editing${hasSteps ? ' list-item--parent' : ''}`}>
        <form className="item-edit" onSubmit={save} aria-label={`Edit ${i.text}`}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Item"
            maxLength={300}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setText(i.text)
                setEditing(false)
              }
            }}
          />
          {(parents.length > 0 || isStep) && (
            <Select
              value={under}
              onChange={setUnder}
              aria-label="Step of"
              options={[{ value: '', label: 'Not a step of another to-do' }, ...parents.map((x) => ({ value: x.id, label: `Step of “${x.text}”` }))]}
            />
          )}
          {categories.length > 0 && !under && (
            <Select value={cat} onChange={setCat} aria-label="Category" options={[{ value: '', label: 'No category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
          )}
          <div className="row item-edit__actions">
            <button className="button button--primary" disabled={!text.trim()}>
              Save
            </button>
            <button type="button" className="button" onClick={() => (setText(i.text), setEditing(false))}>
              Cancel
            </button>
            {nest && !isStep && !i.done && (
              <button type="button" className="button item-edit__steps" onClick={startSteps}>
                <SubItemsIcon size={16} aria-hidden />
                Add steps
              </button>
            )}
            <button type="button" className="link menu__danger" onClick={() => onDelete(list, i)}>
              {hasSteps ? `Delete with ${steps.length} step${steps.length === 1 ? '' : 's'}` : 'Delete'}
            </button>
          </div>
        </form>
        {sub}
      </li>
    )
  }

  const progress = `${doneSteps.length}/${steps.length}`
  return (
    <li
      className={`list-item${i.done ? ' list-item--done' : ''}${leaving ? ' list-item--ticking' : ''}${draggable ? ' list-item--draggable' : ''}${drag?.dragId === i.id ? ' list-item--lifted' : ''}${showSteps || hasSteps ? ' list-item--parent' : ''}${isStep ? ' list-item--step' : ''}`}
      {...(draggable && drag && !leaving ? drag.bind(i.id) : {})}
    >
      {draggable && drag && (
        <span className="list-item__grip" title="Drag to move" aria-hidden>
          <GripIcon size={16} />
        </span>
      )}
      <input
        type="checkbox"
        className="list-item__box"
        checked={i.done || leaving}
        onChange={(e) => (i.done ? onToggle(list, i) : tick(i.id, e.currentTarget.closest('li'), () => onToggle(list, i)))}
        aria-label={`${i.done ? 'Uncheck' : 'Check off'} ${i.text}`}
      />
      <button
        type="button"
        className="list-item__text list-item__edit"
        aria-label={`Edit ${i.text}`}
        disabled={leaving}
        onClick={() => {
          setText(i.text)
          setCat(i.categoryId ?? '')
          setUnder(isStep ? (i.parentId ?? '') : '')
          setEditing(true)
        }}
      >
        <span className="list-item__words">{i.text}</span>
      </button>
      {hasSteps && nest && (
        <button
          type="button"
          className={`list-item__fold${doneSteps.length === steps.length ? ' list-item__fold--all' : ''}`}
          aria-expanded={!shut}
          aria-label={`${shut ? 'Show' : 'Hide'} steps for ${i.text}, ${doneSteps.length} of ${steps.length} done`}
          onClick={() => nest.toggleFold(i.id)}
        >
          <span className="list-item__progress" aria-hidden style={{ '--done': doneSteps.length / steps.length } as CSSProperties}>
            {progress}
          </span>
          <ChevronDownIcon size={16} aria-hidden className="list-item__chevron" />
        </button>
      )}
      <button type="button" className="icon-button list-item__delete" onClick={() => onDelete(list, i)} aria-label={`Delete ${i.text}`}>
        <CloseIcon size={16} />
      </button>
      {sub}
    </li>
  )
}
