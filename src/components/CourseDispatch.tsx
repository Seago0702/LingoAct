import { useState } from 'react'
import type { QuestionDraft } from './QuestionEditor'
import { lockedCourse, prompts } from './courseBook'

export function CourseDispatch({sessionId,busy,send}:{
  sessionId:string;busy:boolean;send:(file:null,draft:QuestionDraft)=>Promise<void>
}) {
  const [course]=useState(()=>lockedCourse(sessionId))
  const [choice,setChoice]=useState(0)
  const [error,setError]=useState('')
  if (!course) return null
  const items=prompts(course).reverse()
  async function publish(type:'short_answer'|'oral_response') {
    setError('')
    try {
      await send(null,{type,promptText:items[choice].text,options:[],allowMultiple:false,
        sendScreenshot:false,useOriginalPrompt:true,prepareSeconds:null,answerSeconds:null})
      setChoice((choice+1)%items.length)
    } catch(e) {
      setError(e instanceof Error?e.message:'派送失敗，請再試一次。')
    }
  }
  return <section className="course-dispatch">
    <strong>限已教題庫 · 第一冊至第 {course.through} 課</strong>
    {items.length ? <>
      <select aria-label="已教題庫" value={choice} onChange={e=>setChoice(Number(e.target.value))}>
        {items.map((p,i)=><option value={i} key={p.text}>L{p.n}　{p.text}</option>)}
      </select>
      <button type="button" disabled={busy} onClick={()=>void publish('short_answer')}>派送簡答</button>
      <button type="button" disabled={busy} onClick={()=>void publish('oral_response')}>派送口說</button>
    </>:<p>請使用含教材的個人版。</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
