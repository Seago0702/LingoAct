import ExamAudio from './ExamAudio'
import { useState } from 'react'
import type { QuestionDraft } from './QuestionEditor'
import { lockedCourse, prompts, sessionPaper } from './courseBook'

export function CourseDispatch({sessionId,busy,send}:{
  sessionId:string;busy:boolean;send:(file:null,draft:QuestionDraft)=>Promise<void>
}) {
  const [course]=useState(()=>lockedCourse(sessionId))
  const [choice,setChoice]=useState(0)
  const [error,setError]=useState('')
  const [paper]=useState(()=>sessionPaper(sessionId))
  const [index,pick]=useState(0)
  const q=paper[index]
  if (!course && !q) return null
  const items=course?prompts(course).reverse():[]
  async function dispatch(hold=false) {
    setError('')
    try {
      await send(null,{type:q.kind==='口說'?'oral_response':'multiple_choice',promptText:q.text,
        options:q.options,allowMultiple:false,sendScreenshot:false,useOriginalPrompt:true,prepareSeconds:null,answerSeconds:null})
      if(!hold&&!q.script)pick((index+1)%paper.length)
      return true
    } catch(e) {setError(e instanceof Error?e.message:'派送失敗');return false}
  }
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
    {q && <>
      <strong>已審試題 · {paper.length} 題</strong>
      <select disabled={busy} aria-label="已審試題" value={index} onChange={e=>pick(Number(e.target.value))}>
        {paper.map((it,i)=><option key={i} value={i}>{i+1}．{it.kind}　{it.text.slice(-32)}</option>)}
      </select>
      <div style={{whiteSpace:'pre-wrap'}}>{q.text}<br/>{q.options.join('　')}</div>
      {q.script && <ExamAudio key={index} id={q.id||sessionId+'-'+index} script={q.script} number={index+1} disabled={busy} dispatch={()=>dispatch(true)}/>}
      <button type="button" disabled={busy} onClick={()=>void dispatch()}>派送本題</button>
    </>}
    {course && <><strong>限已教題庫 · 第一冊至第 {course.through} 課</strong>
    {items.length ? <>
      <select aria-label="已教題庫" value={choice} onChange={e=>setChoice(Number(e.target.value))}>
        {items.map((p,i)=><option value={i} key={p.text}>L{p.n}　{p.text}</option>)}
      </select>
      <button type="button" disabled={busy} onClick={()=>void publish('short_answer')}>派送簡答</button>
      <button type="button" disabled={busy} onClick={()=>void publish('oral_response')}>派送口說</button>
    </>:<p>請使用含教材的個人版。</p>}</>}
    {error && <p role="alert">{error}</p>}
  </section>
}
