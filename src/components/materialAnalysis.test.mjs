import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, makeIndex } from './materialAnalysis.ts'

const index = makeIndex([
  [0,'我','wǒ','N'], [0,'中文','zhōngwén','N'], [0,'書','shū','N'],
  [3,'經常','jīngcháng','Adv'], [0,'買','mǎi','V'], [4,'購買','gòumǎi','V'],
  [1,'常常/常','chángcháng','Adv'], [5,'常','cháng','Adv'],
])
const run=(text,t=2)=>analyze(text,t,index,s=>s)
test('TOCFL counts repeated tokens, ambiguous levels and gaps independently',()=>{
  const result=run('我 購買 購買 經常 龘。123')
  assert.equal(result.total,5)
  assert.equal(result.high,3)
  assert.equal(result.missing,1)
  assert.equal(result.words.get('購買').count,2)
  assert.deepEqual(result.words.get('購買').ideas,['買','買',''])
  assert.equal(run('常').words.get('常').rank,1)
  assert.equal(run('購買 經常',3).high,1)
  assert.equal(run('購買 經常',4).high,0)
})
test('preserve manual boundaries and handle simplified input',()=>{
  assert.deepEqual([...run('中文書').words.keys()],['中文','書'])
  assert(!run('中 文').words.has('中文'))
  assert.equal(analyze('购买',2,index,()=> '購買').high,1)
})
test('paired markers match only within sentences',()=>{
  const pattern = r=>r.grammar.some(g=>g.point.startsWith('一邊'))
  assert(pattern(run('我一邊看書，一邊吃飯。')))
  assert(!pattern(run('左邊有一邊。另一邊有書。')))
  assert(run('因為今天下雨，所以我在家。').grammar.some(g=>g.point.startsWith('因為')&&g.band===2))
})
