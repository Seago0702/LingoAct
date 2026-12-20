import { lazy, Suspense, useRef, useState } from 'react'
import './TeacherTools.css'

const Lookup = lazy(() => import('./TeacherLookup'))
const Material = lazy(() => import('./MaterialPanel'))

export function TeacherTools() {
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
    <div className="lookup-examples">
      <button type="button" onClick={() => open('TOCFL 備課查詢')}>TOCFL 備課查詢</button>
      <button type="button" onClick={() => open('教材程度分析')}>教材程度分析</button>
    </div>
    <dialog ref={dialog} aria-label={mode}>
      <header><h2>{mode}</h2><button type="button" onClick={() => dialog.current?.close()}>關閉</button></header>
      <Suspense fallback={<p>正在載入本機詞表…</p>}>
        {mode==='TOCFL 備課查詢' && <Lookup />}
        {draft && <div hidden={mode!=='教材程度分析'}><Material /></div>}
      </Suspense>
    </dialog>
  </div>
}
