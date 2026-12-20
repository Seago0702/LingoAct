import { useState } from 'react'
import { Converter } from 'opencc-js'
import data from 'virtual:teacher-index'
import { levels, makeIndex } from './materialAnalysis'
import { book, lessonName, learned, prompts, readShelf, saveShelf, variants, type Group } from './courseBook'
import './CoursePanel.css'

const index=makeIndex(data.words)
const tw=Converter({from:'cn',to:'tw'})
function level(word:string) {
  const ranks=variants(word).flatMap(v=>(index.get(v)||index.get(tw(v))||[]).map(r=>r[0]))
  return !index.size?'未載入':levels[Math.min(7,...ranks)]
}
function draw(g:Group) {
  const all=prompts(g)
  const picks=all.filter(p=>p.n===g.through)
  for (const items of [picks,all]) {
    for (let i=items.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1))
      ;[items[i],items[j]]=[items[j],items[i]]
    }
  }
  return [...new Set([...picks.slice(0,2),...all])].slice(0,5)
}

export default function CoursePanel() {
  const [shelf,setShelf]=useState(readShelf)
  const [name,setName]=useState('')
  const [n,setN]=useState(1)
  const [query,setQuery]=useState('')
  const [note,setNote]=useState('')
  const [questions,setQuestions]=useState<ReturnType<typeof prompts>>([])
  const group=shelf.groups.find(g=>g.id===shelf.selected)
  if (!book.length) return <p>此版本未載入個人教材。請使用教師個人版。</p>
  function save(selected:string,groups=shelf.groups) {
    try {
      saveShelf({groups,selected})
      setShelf({groups,selected})
      setNote('已儲存在這台電腦')
      setQuestions([])
    } catch {setNote('無法儲存，請確認本機儲存空間。')}
  }
  function update(patch:Partial<Group>) {
    if (group) save(group.id,shelf.groups.map(g=>{
      if (g.id!==group.id) return g
      const next={...g,...patch}
      return prompts(next).length?next:{...next,strict:false}
    }))
  }
  function add() {
    const value=name.trim()
    if (!value || shelf.groups.some(g=>g.name===value)) return setNote('請輸入不重複的班名。')
    const id=crypto.randomUUID()
    save(id,[...shelf.groups,{id,name:value,through:0,base:false,strict:false}])
    setName('')
  }
  const q=tw(query.trim())
  const visible=book.flatMap((lesson,i)=>q || n===i?[{...lesson,i,
    words:lesson.words.filter(([w])=>!q||tw(w).includes(q)||variants(w).some(v=>tw(v).includes(q))),
    grammar:lesson.grammar.filter(g=>!q||g.includes(q))}]:[]).filter(l=>l.words.length||l.grammar.length)
  const completed=book.filter((_,i)=>group&&learned(group,i))
  return <section className="course-panel">
    <p>第一冊 · 16 課 · 849 筆分課詞條 · 78 項語法</p>
    <div className="course-row"><input placeholder="班名，例如 E 班" aria-label="新班級名稱" value={name} maxLength={32} onChange={e=>setName(e.target.value)}/>
      <button type="button" onClick={add}>新增班級</button></div>
    <label>目前班級<select value={shelf.selected} onChange={e=>save(e.target.value)}>
      <option value="">不套用班級進度</option>{shelf.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
    {group && <>
      <label>已教完<select value={group.through} onChange={e=>{update({through:Number(e.target.value)});setN(Number(e.target.value))}}>
        {book.map((l,i)=><option key={i} value={i}>{i?lessonName(i)+'　'+l.title:'尚未教完第 1 課'}</option>)}
      </select></label>
      <label className="tick"><input type="checkbox" checked={group.base} onChange={e=>update({base:e.target.checked})}/>已教第 0 課基礎詞（14 筆）</label>
      <p>已教 {completed.reduce((a,l)=>a+l.words.length,0)} 筆分課詞條、{completed.reduce((a,l)=>a+l.grammar.length,0)} 項語法。重複詞依最早已教課次判斷。</p>
      <label className="tick"><input type="checkbox" checked={group.strict} disabled={!group.strict && !prompts(group).length} onChange={e=>update({strict:e.target.checked})}/>新開課堂只派送已教範圍的練習題</label>
      {!prompts(group).length && <small>尚無可用題目，請先選擇已教課次並確認基礎詞。</small>}
      <small>僅限這台教師端。開課時固定班級進度。開啟後可在課堂的活動頁直接選題派送；無法核對的自動出題、截圖題與其他題型會被攔下。既有場次不變。</small>
      <button type="button" onClick={()=>{const next=draw(group);setQuestions(next);setNote(next.length?'已核對題目用詞及句型課次。':'目前可用題目不足，請確認進度與基礎詞。')}}>抽已教口說題（最多 5 題）</button>
      {questions.map(p=><div className="course-row" key={p.text}><span>{p.text}　<small>{lessonName(p.n)}</small></span>
        <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(p.text);setNote('已複製題目。')}catch{setNote('請直接選取題目文字複製。')}}}>複製</button></div>)}
    </>}
    <p role="status">{note}</p>
    <h3>分課生詞與語法</h3>
    <div className="course-row"><select aria-label="瀏覽課次" value={n} onChange={e=>{setN(Number(e.target.value));setQuery('')}}>
      {book.map((l,i)=><option key={i} value={i}>{i?lessonName(i)+'　'+l.title:'第 0 課 基礎詞'}</option>)}</select>
      <input type="search" aria-label="全冊搜尋" placeholder="全冊搜尋" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {!visible.length && <p>全冊無相符項目。</p>}
    {visible.map(l=><section key={l.i}>
      <h3>{lessonName(l.i)}　{l.title}　{group?(learned(group,l.i)?'已教':'未教'):''}</h3>
      {l.grammar.length>0 && <ol>{l.grammar.map(g=><li key={g}>{g}</li>)}</ol>}
      {l.words.map(([word,py],i)=><div className="course-entry" key={i}><b>{word}</b><span>{py}</span><span>{level(word)}</span></div>)}
    </section>)}
    <small>根據個人《時代華語一》詞表及語法紀錄。TOCFL 參考《華語八千詞表》，多級詞顯示最低級。基礎詞獨立計算。</small>
  </section>
}
