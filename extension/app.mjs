import {scan, archive, restore} from './core.mjs'

const $ = id => document.getElementById(id)
const demo = location.protocol !== 'chrome-extension:'
const api = demo ? (await import('../demo.mjs')).default : chrome.bookmarks
$('demo').hidden = !demo
const key = 'sparemarks-v1'
let temporary = []
const history = () => demo ? temporary : JSON.parse(localStorage.getItem(key) || '[]')
function save(records) {
  if (demo) temporary = records
  else localStorage.setItem(key, JSON.stringify(records))
}
const num = n => n.toLocaleString()
const amount = (n, word) => num(n) + ' ' + word + (n === 1 ? '' : 's')
let groups = [], matches = [], combined = false, limit = 50
let busy = false, revision = 0
const opened = new Set()
const sizes = new Map()
function el(tag, className, text) {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text != null) e.textContent = text
  return e
}
function icon(d) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  svg.setAttribute('viewBox','0 0 24 24')
  path.setAttribute('d',d)
  svg.append(path)
  return svg
}
function notice(message = '', warning = false) {
  $('notice').hidden = !message
  $('notice').textContent = message
  $('notice').classList.toggle('warn', warning)
}
function summary() {
  const selected = matches.filter(g => g.selected)
  const n = selected.reduce((n,g) => n + g.copies.length - 1, 0)
  $('tray').hidden = !n
  $('count').textContent = amount(n, 'extra bookmark') + ' selected'
  $('hint').textContent = combined ? 'One copy stays in each matching group.' : 'One copy stays in each folder.'
  $('select').checked = !!matches.length && matches.length === selected.length
  $('select').indeterminate = !!selected.length && selected.length < matches.length
  $('select').disabled = !matches.length
  $('label').textContent = 'Bookmark (' + num(matches.length) + ')'
}
function entry(g) {
  const {keep, copies} = g
  const container = el('div')
  const row = el('div','row')
  const tick = el('input')
  tick.type = 'checkbox'
  tick.checked = g.selected
  tick.setAttribute('aria-label','Select group for ' + keep.url)
  tick.onchange = () => { g.selected = tick.checked; summary() }
  const button = el('button','link')
  const host = new URL(keep.url).hostname.replace(/^www\./,'')
  const color = [...host].reduce((sum,c) => sum + c.charCodeAt(0),0) % 5
  const title = el('span','clip',keep.title || host)
  title.append(el('small','',keep.url.replace(/^https?:\/\//,'')))
  button.append(el('span','mark m'+color,host[0].toUpperCase()),title)
  button.title = keep.url
  const folder = el('span','path')
  folder.append(icon('M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z'),el('span','clip',keep.path))
  folder.title = keep.path
  const toggle = el('button','toggle')
  toggle.append(icon('m6 9 6 6 6-6'))
  toggle.setAttribute('aria-label','Choose copy to keep for ' + keep.url)
  toggle.setAttribute('aria-expanded',opened.has(g))
  button.setAttribute('aria-expanded',opened.has(g))
  toggle.onclick = button.onclick = () => {
    if (opened.has(g)) opened.delete(g)
    else opened.add(g)
    const next = entry(g)
    container.replaceWith(next)
    next.querySelector('.toggle').focus({preventScroll:true})
  }
  row.append(tick,button,folder,el('span','qty', '+'+num(copies.length-1)),toggle)
  container.append(row)
  if (opened.has(g)) {
    const detail = el('div','details')
    detail.append(el('b','','Choose one copy to keep'),el('p','',keep.url))
    const size = sizes.get(g) || 40
    for (const link of copies.slice(0,size)) {
      const label = el('label')
      const radio = el('input')
      radio.type = 'radio'
      radio.name = 'keep-'+copies[0].id
      radio.checked = link.id === keep.id
      radio.onchange = () => {
        g.keep = link
        const next = entry(g)
        container.replaceWith(next)
        next.querySelector('input[type=radio]:checked').focus({preventScroll:true})
      }
      const desc = el('span','',link.title || host)
      desc.append(el('small','',link.path + (link.dateAdded ? ' · '+new Date(link.dateAdded).toLocaleString() : '')))
      label.append(radio,desc)
      detail.append(label)
    }
    if (copies.length > size) {
      const more = el('button','','Show more copies')
      more.onclick = () => { sizes.set(g,size+100); container.replaceWith(entry(g)) }
      detail.append(more)
    }
    container.append(detail)
  }
  return container
}
function draw() {
  const query = $('search').value.trim().toLowerCase()
  matches = groups.filter(g => !query || g.copies.some(b =>
    [b.title,b.url,b.path].some(field => field.toLowerCase().includes(query))))
  $('results').replaceChildren(...matches.slice(0,limit).map(entry))
  if (!matches.length) $('results').append(el('p','empty',groups.length ?
    'No matching groups. Try another title or folder.' :
    combined ? 'No duplicate web addresses found in these bookmark roots.' :
    'No duplicates in the same folder. Try Across folders to compare other locations.'))
  $('more').hidden = matches.length <= limit
  summary()
}
async function refresh() {
  const id = ++revision
  const records = history()
  const tree = await api.getTree()
  if (id !== revision) return
  const data = scan(tree,combined,records.flatMap(b=>b.folders))
  groups = data.groups
  opened.clear()
  sizes.clear()
  limit = 50
  $('same').setAttribute('aria-pressed',!combined)
  $('all').setAttribute('aria-pressed',combined)
  $('undo').disabled = !records.length
  const extras = groups.reduce((n,g) => n+g.copies.length-1,0)
  $('headline').textContent = extras ? amount(extras,'extra bookmark') : 'No extra bookmarks'
  $('summary').textContent = amount(data.byId.size,'web bookmark') + ' checked. ' +
    (combined ? 'Comparing folders within each top-level location.' : 'Keeping one copy per folder.')
  draw()
}
function ask(title, message, yes, action) {
  $('title').textContent = title
  $('message').textContent = message
  $('cancel').hidden = !action
  $('confirm').textContent = yes
  $('confirm').onclick = () => {
    $('dialog').close()
    if (action) run(action)
  }
  $('dialog').showModal()
}
function progress(done,total) {
  if (done===1 || done%25===0 || done===total) notice('Moving bookmarks… '+num(done)+' of '+num(total))
}
async function run(action) {
  if (busy) return
  busy = true
  document.querySelector('main').inert = true
  document.querySelector('header').inert = true
  $('tray').inert = true
  notice()
  try {
    await navigator.locks.request('sparemarks-edit', {ifAvailable:true}, async lock => {
      if (!lock) throw Error('A move is in progress in another tab. Please wait and refresh.')
      if (action) await action()
      await refresh()
    })
  } catch (e) {
    notice(e.message+' Check your bookmarks and refresh before trying again.',true)
    try { await refresh() } catch { $('tray').hidden = true }
  } finally {
    document.querySelector('main').inert = false
    document.querySelector('header').inert = false
    $('tray').inert = false
    busy = false
    if (action) $('notice').scrollIntoView({block:'nearest'})
  }
}
$('help').onclick = $('learn').onclick = () => ask('How Sparemarks works',
  'Same folder keeps your oldest copy in each folder. Across folders keeps one per exact URL within each top-level location. Paths, query strings and fragments must match. Managed bookmarks and non-web links are ignored.\n\nExpand a row to choose a different copy. Search filters whole groups, including all their copies. Only checked groups matching the filter will move.\n\nExtras move into a folder called Sparemarks Archive under their top-level location. Folders with that name are skipped in scans. Chrome Sync may carry changes to other devices.\n\nUndo works in this profile while the original folders and local records exist. Uninstalling clears undo records. Sparemarks never deletes bookmarks.', 'Got it')
$('review').onclick = () => {
  const selected = matches.filter(g => g.selected)
  const n = selected.reduce((n,g)=>n+g.copies.length-1,0)
  ask('Move '+amount(n,'extra bookmark')+'?', 'Keep one copy ' +
    (combined ? 'per group across folders. Copies in other folders will move too.' : 'in each matching folder.') +
    '\n\nMove the extras from '+amount(selected.length,'group')+' into Sparemarks Archive. Nothing is deleted. Chrome may sync these moves to your devices.' +
    ($('search').value.trim() ? '\n\nYour filter selects whole groups. This includes copies outside the searched folder.' : '') +
    '\n\nKeep this page open until the move finishes.', 'Move to archive', async () => {
      const done = await archive(api,selected,history(),save,progress)
      notice(amount(done,'bookmark')+' moved to Sparemarks Archive. Use Undo last move to restore.')
    })
}
$('undo').onclick = () => {
  const batch = history()[0]
  if (!batch) return run()
  ask('Undo last move?', 'Restore up to '+amount(batch.items.length,'bookmark')+' from '+new Date(batch.time).toLocaleString()+
    '. Manually moved or deleted entries are skipped. Empty archive folders stay in place.', 'Restore', async () => {
      const records = history()
      if (records[0]?.time !== batch.time) throw Error('Undo history changed in another tab.')
      const {restored,skipped,pending} = await restore(api,records,save,progress)
      notice(amount(restored,'bookmark')+' restored. '+(skipped ? skipped+' already moved or missing. ' : '')+
        (pending ? pending+' could not return to their folders. Check the archive and try again.' : ''),!!pending)
    })
}
$('cancel').onclick = () => $('dialog').close()
$('search').oninput = () => {limit=50; draw()}
$('more').onclick = () => {limit+=50; draw()}
$('select').onchange = () => {matches.forEach(g=>g.selected=$('select').checked); draw()}
$('refresh').onclick = () => run()
$('same').onclick = () => { if (combined) { combined=false; run() } }
$('all').onclick = () => { if (!combined) { combined=true; run() } }
window.addEventListener('storage',event => {
  if (event.key === key) notice('Bookmarks changed in another window. Refresh to see the latest selection.',true)
})
run()
