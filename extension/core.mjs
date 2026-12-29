export const ARCHIVE = 'Sparemarks Archive'

// Partition by top-level root even in combined mode. Never move between
// different Chrome accounts or between local and synced bookmark roots.
export function scan(tree, combined = false, archives = []) {
  const buckets = new Map()
  const byId = new Map()
  const roots = new Map()
  const skip = new Set(archives)
  function visit(node, root, path) {
    if (node.unmodifiable || skip.has(node.id)) return
    if (node.children) {
      if (node.title === ARCHIVE) return
      if (node === root) roots.set(node.id, node)
      const next = [...path, node.title || 'Untitled folder']
      node.children.forEach(child => visit(child, root, next))
    } else if (/^https?:\/\//i.test(node.url)) {
      const key = JSON.stringify([combined ? root.id : node.parentId, node.url])
      const link = {...node, path: path.join('  /  '), root: root.id}
      byId.set(node.id, link)
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(link)
    }
  }
  for (const root of tree[0].children) visit(root, root, [])
  const groups = []
  for (const copies of buckets.values()) {
    if (copies.length < 2) continue
    copies.sort((a,b) => (a.dateAdded || 0) - (b.dateAdded || 0))
    groups.push({copies, keep: copies[0], selected: true})
  }
  groups.sort((a,b) => b.copies.length - a.copies.length)
  return {groups, byId, roots}
}

export function plan(groups, current) {
  const moves = []
  for (const {copies, keep, selected} of groups) {
    if (!selected) continue
    if (!copies.includes(keep)) throw Error('Choose one bookmark to keep.')
    for (const old of copies) {
      const link = current.byId.get(old.id)
      if (!link || ['parentId','url','title','root'].some(k => link[k] !== old[k]) ||
          link.root !== keep.root || link.url !== keep.url) {
        throw Error('Bookmarks changed. Refresh and review your selection again.')
      }
      if (old !== keep) moves.push({link, keep})
    }
  }
  return moves
}

export async function archive(api, groups, history, save, progress) {
  const current = scan(await api.getTree(), false, history.flatMap(h => h.folders))
  const moves = plan(groups, current)
  if (!moves.length) return 0
  const targets = new Map()
  for (const {link} of moves) {
    if (targets.has(link.root)) continue
    const root = current.roots.get(link.root)
    const existing = root.children.find(n => n.children && n.title === ARCHIVE && !n.unmodifiable)
    const folder = existing || await api.create({parentId: root.id, title: ARCHIVE})
    targets.set(root.id, folder.id)
  }
  // Persist the entire intent before the first move. On interruption the
  // restore pass acts only on IDs actually present in the archive.
  const batch = {
    time: Date.now(), folders: [...targets.values()],
    items: moves.map(({link}) => [link.id, link.parentId, link.index, targets.get(link.root)])
  }
  save([batch, ...history])
  let count = 0
  for (const {link, keep} of moves) {
    const [item, kept, target] = await api.get([link.id, keep.id, targets.get(link.root)])
    if (item.id !== link.id || kept.id !== keep.id || kept.url !== link.url ||
        kept.parentId !== keep.parentId || item.parentId !== link.parentId ||
        item.title !== link.title || item.url !== link.url ||
        target.parentId !== link.root || target.title !== ARCHIVE) {
      throw Error('Bookmarks changed during the move. Check the archive for partial results.')
    }
    await api.move(link.id, {parentId: target.id})
    progress(++count, moves.length)
  }
  return count
}

export async function restore(api, history, save, progress) {
  const [batch, ...older] = history
  const nodes = new Map()
  const collect = (node, root) => {
    nodes.set(node.id, {node, root})
    node.children?.forEach(child => collect(child, root))
  }
  for (const root of (await api.getTree())[0].children) collect(root, root.id)
  const pending = []
  let restored = 0
  let skipped = 0
  for (const entry of [...batch.items].sort((a,b) => a[2]-b[2])) {
    const [id, parentId, index, folder] = entry
    const source = nodes.get(id)
    const dest = nodes.get(parentId)
    if (!source || source.node.parentId !== folder) { skipped++; continue }
    if (!dest || dest.root !== source.root || dest.node.unmodifiable) {
      pending.push(entry)
      continue
    }
    try {
      const [live] = await api.get([id])
      if (live.parentId !== folder) { skipped++; continue }
      const children = await api.getChildren(parentId)
      await api.move(id, {parentId, index: Math.min(index, children.length)})
      progress(++restored, batch.items.length)
    } catch {
      pending.push(entry)
    }
  }
  save(pending.length ? [{...batch, items: pending}, ...older] : older)
  return {restored, skipped, pending: pending.length}
}
