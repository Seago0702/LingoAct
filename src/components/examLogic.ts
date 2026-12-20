import {book,identify,isBookWord,learned,variants,type Group} from './courseBook'
import {speaking,scenes} from './examBank'

export type Kind='口說'|'聽力'|'閱讀'
export type Item = {id:string;kind:Kind;lesson:number;grammar:string;passage:string;question:string;options:string[];answer:string;approved:boolean}
export type Plan = {from:number;to:number;items:Item[]}
const pocket=(id:string)=>'huayu.exam.1.'+id
export function loadPlan(g:Group):Plan {
  const raw=localStorage.getItem(pocket(g.id))
  return raw ? JSON.parse(raw) : {from:1,to:g.through,items:[]}
}
export function storePlan(g:Group,p:Plan) {
  localStorage.setItem(pocket(g.id),JSON.stringify(p))
}
export const symbols=['A','B','C']
export function stem(item:Item) {
  return [item.kind==='閱讀'?item.passage:'',item.question].filter(Boolean).join('\n')
}
export function correct(item:Item) {
  return item.kind==='口說'?item.answer:symbols[item.options.indexOf(item.answer)]+'　'+item.answer
}
export const kinds:Kind[]=['口說','聽力','閱讀']
export function shuffle<T>(source:T[]) {
  const a=source.slice()
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}

// Check every Han run against the whole textbook before applying the class
// cutoff. A later compound cannot pass by matching its individual characters.
export function problems(s:string,g:Group) {
  const out=new Set<string>()
  for (const [run] of s.normalize('NFKC').matchAll(/[臺台]北101|\p{Script=Han}+|[\p{L}\p{N}]+/gu)) {
    if (/^[0-9]+$/.test(run) && g.through>=2) continue
    let i=0
    while(i<run.length) {
      if(g.through>=12&&run.startsWith('的時候',i)){i+=3;continue}
      let hit=''
      for(let end=Math.min(i+12,run.length);end>i;end--) {
        const candidate=run.slice(i,end)
        if(isBookWord(candidate)){hit=candidate;break}
      }
      if (!hit) {
        const ch=String.fromCodePoint(run.codePointAt(i)!)
        if (!(g.through>=2 && '一二三四五六七八九十'.includes(ch))) out.add(ch+'（課外）')
        i+=ch.length
      } else {
        const detail=identify(hit,g)
        if(detail.status!=='已教') out.add(hit+'（'+detail.lesson+'）')
        i+=hit.length
      }
    }
  }
  return [...out]
}
export function errors(q:Item,g:Group) {
  const issues=problems([q.passage,q.question,...q.options,q.answer].join('\n'),g)
  if(!q.question.trim()||!q.answer.trim()) issues.push('請填寫題目和答案')
  if(!learned(g,q.lesson)) issues.push('超過班級進度')
  if(q.kind!=='口說' && (!q.passage.trim()||q.options.length!==3||q.options.some(s=>!s.trim())||
    new Set(q.options.map(s=>s.trim())).size!==3||!q.options.includes(q.answer))) issues.push('請填寫題文、三個不同選項及正解')
  if(stem(q).length>990||q.options.some(s=>s.length>60)) issues.push('題目或選項過長')
  return issues
}
export function approved(g:Group) {
  const p=loadPlan(g)
  return p.items.filter(q=>q.approved&&q.lesson>=p.from&&q.lesson<=p.to&&!errors(q,{...g,through:Math.min(g.through,p.to)}).length)
}
export function generate(g:Group,from:number,to:number,kind:Kind,word:string,grammar:string,count:number) {
  const candidates:Item[]=[]
  const scope={...g,through:Math.min(g.through,to)}
  const selected=word?variants(word):[]
  for(let lesson=from;lesson<=scope.through;lesson++) {
    const source=book[lesson]
    if(!source) continue
    const make=(passage:string,question:string,answer:string,options:string[],pattern='')=>{
      if(grammar && pattern!==grammar) return
      if(word&&!selected.some(w=>question.includes(w)||passage.includes(w))) return
      const item={id:crypto.randomUUID(),kind,lesson,grammar:pattern,passage,question,answer,options,approved:false}
      if(!errors(item,scope).length)candidates.push(item)
    }
    if(kind==='口說') {
      speaking[lesson].forEach((pair,i)=>{
        const [q,a]=pair.split('|')
        make('',q,a,[],source.grammar[i])
      })
    } else {
      const [a,b,c,d,reading,q,ans,...rest]=scenes[lesson].split('|')
      make(kind==='聽力'?[a,b,c,d].join('\n'):reading,q,ans,shuffle([ans,...rest]))
    }
  }
  return shuffle(candidates).slice(0,count)
}

export function readAloud(text:string,notify:(s:string)=>void) {
  if(!window.speechSynthesis) {notify('這台電腦未提供語音，請依教師稿朗讀。');return}
  const engine=window.speechSynthesis
  engine.cancel()
  const voices=engine.getVoices().filter(v=>v.localService&&/^zh[-_]TW/i.test(v.lang))
  if(!voices.length) {notify('找不到本機臺灣華語語音，請依教師稿朗讀。');return}
  text.split('\n').filter(Boolean).forEach((line,i)=>{
    const u=new SpeechSynthesisUtterance(line)
    u.lang='zh-TW';u.voice=voices[i%voices.length];u.rate=0.92
    u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))notify('播放失敗，請依教師稿朗讀。')}
    engine.speak(u)
  })
}

export function bindPaper(session:string,g:Group) {
  const list=approved(g).map(q=>({
    kind:q.kind, text:stem(q), options:q.options, script:q.kind==='聽力'?q.passage:''
  }))
  if(list.length) localStorage.setItem('huayu.reviewed.'+session,JSON.stringify(list))
}
