// Public demo. All records live in memory and reset on reload.
export const examples = [
  ['Design resources','Figma Community','https://www.figma.com/community',5],
  ['Development','MDN Web Docs','https://developer.mozilla.org/en-US/',4],
  ['Inspiration','The Brand Identity','https://the-brandidentity.com/',3],
  ['Reading list','A List Apart','https://alistapart.com/',3],
  ['Design resources','Google Fonts','https://fonts.google.com/',2],
  ['Reading list','CSS-Tricks','https://css-tricks.com/',2],
  ['Development','GitHub Docs','https://docs.github.com/en',2],
  ['Inspiration','Figma Community','https://www.figma.com/community',1]
]

let id = 0
const nodes = new Map()
function add({parentId,title,url}) {
  const parent = nodes.get(parentId)
  const item = {id:String(++id),parentId,title,index:parent?.children.length || 0,
    dateAdded: Date.UTC(2026,1,id),...(url ? {url} : {children:[]})}
  nodes.set(item.id,item)
  parent?.children.push(item)
  return item
}
const root = add({title:''})
const bar = add({parentId:root.id,title:'Bookmarks bar'})
for (const [folder,title,url,n] of examples) {
  const parent = bar.children.find(x=>x.title===folder) || add({parentId:bar.id,title:folder})
  for(let i=0;i<n;i++) add({parentId:parent.id,title,url})
}
export default {
  getTree: async () => structuredClone([root]),
  get: async ids => structuredClone(ids.map(id=>nodes.get(id))),
  create: async data => add(data),
  getChildren: async id => nodes.get(id).children,
  move: async (id,{parentId,index}) => {
    const node = nodes.get(id)
    const from = nodes.get(node.parentId).children
    const to = nodes.get(parentId).children
    from.splice(node.index,1)
    node.parentId = parentId
    to.splice(index ?? to.length,0,node)
    for (const list of [from,to]) list.forEach((item,i)=>item.index=i)
    return node
  }
}
