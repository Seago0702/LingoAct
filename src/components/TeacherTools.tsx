import { lazy, Suspense, useRef, useState } from 'react'
import './TeacherTools.css'

const Lookup = lazy(() => import('./TeacherLookup'))

export function TeacherTools() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [loaded, setLoaded] = useState(false)
  return <div className="huayu-tools">
    <strong>{import.meta.env.VITE_TEACHER_BRAND || '華語教師備課室'}</strong>
    <button type="button" onClick={() => { setLoaded(true); dialog.current?.showModal() }}>TOCFL 備課查詢</button>
    <dialog ref={dialog} aria-label="TOCFL 備課查詢">
      <header><h2>華語分級查詢</h2><button type="button" onClick={() => dialog.current?.close()}>關閉</button></header>
      {loaded && <Suspense fallback={<p>正在載入本機詞表…</p>}><Lookup /></Suspense>}
    </dialog>
  </div>
}
