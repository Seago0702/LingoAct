import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import './TeacherTools.css'
import { activeGroup, book } from './courseBook'
import './CoursePanel.css'

const Exam = lazy(() => import('./ExamPanel'))
const Course = lazy(() => import('./CoursePanel'))

const Lookup = lazy(() => import('./TeacherLookup'))
const Material = lazy(() => import('./MaterialPanel'))

export function TeacherTools() {
  const [group, setGroup] = useState(activeGroup)
  useEffect(()=>{
    const refresh=()=>setGroup(activeGroup())
    window.addEventListener('course-group',refresh)
    window.addEventListener('storage',refresh)
    return ()=>{window.removeEventListener('course-group',refresh);window.removeEventListener('storage',refresh)}
  },[])
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState('')
  const [draft, setDraft] = useState(false)
  function open(name:string) {
    if (name==='教材程度分析') setDraft(true)
    setMode(name)
    dialog.current?.showModal()
    dialog.current?.scrollTo(0,0)
  }
  return <div className="huayu-tools">
    <strong>{import.meta.env.VITE_TEACHER_BRAND || '華語教師備課室'}</strong>
    {book.length>0 && group && <p className="book-active">{group.name} · 已教 {group.through} 課 · {group.strict?'新場次限制出題':'一般出題'}</p>}
    <div className="book-buttons">
      {book.length>0 && <button type="button" onClick={()=>open('班級與課本')}>班級與課本</button>}
      {book.length>0 && <button type="button" onClick={()=>open('智慧命題')}>智慧命題</button>}
      <button type="button" onClick={() => open('TOCFL 備課查詢')}>TOCFL 備課查詢</button>
      <button type="button" onClick={() => open('教材程度分析')}>教材程度分析</button>
    </div>
    <dialog onClose={()=>{if(mode==='智慧命題')setMode('')}} ref={dialog} aria-label={mode}>
      <header><h2>{mode}</h2><button type="button" onClick={() => dialog.current?.close()}>關閉</button></header>
      <Suspense fallback={<p>正在載入本機詞表…</p>}>
        {mode==='智慧命題' && (group?.through ? <Exam key={group.id} group={group}/> : <p>請到「班級與課本」選好班級，並設定至少第一課的進度。</p>)}
        {mode==='班級與課本' && <Course />}
        {mode==='TOCFL 備課查詢' && <Lookup />}
        {draft && <div hidden={mode!=='教材程度分析'}><Material group={group} /></div>}
      </Suspense>
    </dialog>
  </div>
}
