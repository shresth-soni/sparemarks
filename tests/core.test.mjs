import test from 'node:test'
import assert from 'node:assert/strict'
import {archive,restore,scan,plan,ARCHIVE} from '../extension/core.mjs'
import demo from '../demo.mjs'

function sample() {
  const url = 'https://example.org/'
  const folder = (id,title='Work') => ({id,title,children:
    [url,url,url+'#x',url+'?x','http://example.org/','javascript:void(0)','javascript:void(0)']
      .map((url,index)=>({url,title:'Link',id:id+index,index,parentId:id,dateAdded:30-index}))})
  const children = [folder('a'),folder('b'),folder('c',ARCHIVE),{...folder('d'),unmodifiable:'managed'}]
  return [{children:[{id:'root',title:'Bar',children},folder('other')]}]
}

test('same-folder exact matching skips managed, non-web and archived links',()=>{
  const {groups,byId} = scan(sample())
  assert.equal(groups.length,3)
  assert.equal(byId.size,15)
  assert.equal(groups[0].keep.id,'a1')
})
test('combined scope never crosses roots',()=>{
  const {groups} = scan(sample(),true)
  assert.equal(groups[0].copies.length,4)
  assert.equal(groups.length,5)
  for (const g of groups) assert.equal(new Set(g.copies.map(c=>c.root)).size,1)
})
test('rejects stale selections and a keeper outside the group',()=>{
  const {groups} = scan(sample())
  const current = scan(sample())
  current.byId.get('a0').url += '?changed'
  assert.throws(()=>plan(groups,current),/changed/)
  groups[0].keep = groups[1].keep
  assert.throws(()=>plan(groups,current),/Choose/)
})
test('4,000 extras produce 4,000 moves and leave one survivor',()=>{
  const tree = sample()
  const folder = tree[0].children[0].children[0]
  folder.children = Array.from({length:4001},(_,i)=>({...folder.children[0],index:i,id:'link-'+i}))
  const data = scan(tree)
  const moves = plan([data.groups[0]],data)
  assert.equal(moves.length,4000)
  assert.ok(moves.every(({link,keep})=>link.id!==keep.id))
})
test('save failure prevents moves and interrupted batches restore in order',async()=>{
  const original = scan(await demo.getTree())
  const ids = data=>[...data.byId.keys()]
  const noop = ()=>{}
  let records = []
  const save = batches=>records=batches
  await assert.rejects(archive(demo,original.groups,[],()=>{throw Error('quota')},noop),/quota/)
  assert.deepEqual(ids(scan(await demo.getTree())),ids(original))
  await assert.rejects(archive(demo,original.groups,[],save,n=>{if(n===4)throw Error('interrupted')}))
  assert.equal((await restore(demo,records,save,noop)).restored,4)
  assert.deepEqual(ids(scan(await demo.getTree())),ids(original))
  assert.deepEqual(records,[])
})
