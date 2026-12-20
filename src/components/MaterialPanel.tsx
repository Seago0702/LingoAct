import { identify, isBookWord, type Group } from './courseBook'
import { useMemo, useState } from 'react'
import { Converter } from 'opencc-js'
import data from 'virtual:teacher-index'
import { analyze, levels, makeIndex, ruleCount, type Report } from './materialAnalysis'
import { exportMaterial } from './materialExcel'
import './MaterialPanel.css'

const index = makeIndex(data.words)
const traditional = Converter({from:'cn',to:'tw'})
const example = '明天我和同學要去書店購買中文書。因為書店很遠，所以我們先坐公車，再走路過去。到家以後，我一邊聽音樂，一邊看書。'
const tabs = ['詞彙','漢字','語法'] as const
export default function MaterialPanel({group}:{group?:Group}) {
  const [text,setText] = useState('')
  const [target,setTarget] = useState(2)
  const [submitted,setSubmitted] = useState('')
  const report = useMemo(()=>submitted ? analyze(submitted,target,index,traditional,group?{...group,has:isBookWord,lookup:w=>identify(w,group)}:undefined) : null,[submitted,target,group])
  const [error,setError] = useState('')
  if (!index.size) return <p>此版本未附《華語八千詞表》，請使用包含詞表的教師個人版。</p>
  function edit(value:string) { setText(value); setSubmitted(''); setError('') }
  return <section className="mat">
    {group && <p>《時代華語一》 · {group.name} · 已教至第 {group.through} 課 · 基礎詞{group.base?'已教':'未教'}</p>}
    <div className="mat-controls">
      <label>學生程度<select value={target} onChange={e=>setTarget(Number(e.target.value))}>
        {levels.slice(0,7).map((level,i)=><option value={i} key={level}>{level}</option>)}
      </select></label>
      <button type="button" className="minor" onClick={()=>edit(example)}>載入範例</button>
      <button type="button" className="minor" onClick={()=>edit('')}>清空</button>
    </div>
    <textarea aria-label="貼上課文" rows={5} placeholder="貼上課文或對話。可用空格分開容易誤判的詞。" value={text} onChange={e=>edit(e.target.value)} />
    <div className="mat-controls">
      <button type="button" onClick={()=>{
        if (text.length>10000) return setError('超過一萬字，請分段分析。')
        if (!/\p{Script=Han}/u.test(text)) return setError('請輸入含有漢字的課文。')
        setSubmitted(text)
      }}>分析課文</button>
      <span>{text.length.toLocaleString()} / 10,000 字 · 僅在本機分析</span>
    </div>
    {error && <p role="alert">{error}</p>}
    {report && <Results r={report} key={JSON.stringify([target,group])} />}
  </section>
}

function Results({r}:{r:Report}) {
  const [tab,setTab] = useState<typeof tabs[number]>('詞彙')
  const [filter,setFilter] = useState('全部')
  const [busy,setBusy] = useState(false)
  const [failed,setFailed] = useState(false)
  const words = Array.from(r.words.values()).sort((a,b)=>b.count-a.count)
  const shown = words.filter(w=>filter==='全部'||filter===w.status||filter===w.course?.status)
  const pct = (n:number)=>(100*n/r.total).toFixed(1)+'%'
  async function download() {
    setBusy(true);setFailed(false)
    try { await exportMaterial(r,data.readings) } catch { setFailed(true) } finally { setBusy(false) }
  }
  return <>
    <div className="mat-summary" aria-live="polite">
      {[['總詞次',r.total],['不同詞形',r.words.size],['超出目標',r.high],['未收錄',r.missing]].map(([name,n])=>
        <div key={name}><span>{name}</span><strong>{n}</strong></div>)}
    </div>
    <div className="mat-controls"><h3>{levels[r.target]} · 詞級分布</h3>
      <button type="button" disabled={busy} onClick={download}>{busy?'準備中…':'匯出 Excel'}</button>
    </div>
    {failed && <p role="alert">無法匯出，請縮短課文再試。</p>}
    {levels.map((label,i)=><div className="mat-bar" key={label}>
      <span>{label}</span><div><i className={i===7?'absent':i>r.target?'above':''} style={{width:pct(r.counts[i])}}/></div>
      <span>{r.counts[i]} 次</span><span>{pct(r.counts[i])}</span>
    </div>)}
    <small>依《華語八千詞表》2024.09.23 統計漢字詞次，重複詞及未收錄詞都計入總數。多級詞採最低級，請按語境複核。</small>
    <h3>斷詞檢查</h3>
    {r.group && <p>課本進度（不同詞形）　{['已教','未教','課外待核'].map(s=>s+' '+words.filter(w=>w.course?.status===s).length).join(' ／ ')}。藍色底線為未教，紫色虛線為課外待核。</p>}
    <div className="mat-legend"><span>橘底為超出目標</span>　<span>灰底為未收錄</span></div>
    <div className="mat-passage">{r.pieces.map((piece,i)=>{
      const w=r.words.get(piece)
      return w?<span key={i} data-course={w.course?.status} title={[w.band,w.course?.lesson,w.course?.status].filter(Boolean).join(' · ')} className={w.rank===7?'absent':w.rank>r.target?'above':''}>{piece}</span>:piece
    })}</div>
    <small>簡體自動轉繁體。若分詞有誤，請在原文加空格後重新分析。人名、地名可能未收錄。</small>
    <div className="mat-controls">{tabs.map(t=><button key={t} type="button" aria-pressed={tab===t} className={tab===t?'':'minor'} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='詞彙' ? <>
      <select aria-label="詞彙篩選" value={filter} onChange={e=>setFilter(e.target.value)}>
        {['全部','超出目標','未收錄','範圍內',...(r.group?['已教','未教','課外待核']:[])].map(f=><option key={f}>{f}</option>)}
      </select>
      <small>替換詞已核對級別，請依語境選用。空白表示未超出該級或未提供建議。表格可左右捲動。</small>
      <div className="mat-grid"><table><thead><tr>{['詞語','TOCFL',...(r.group?['課次與進度']:[]),'次數','A1 替換','A2 替換','B1 替換'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map(w=><tr key={w.word}><td>{w.word}<small>{w.readings}</small></td><td>{w.band}<small>{w.status}</small></td>{r.group && <td>{w.course?.lesson}<small>{w.course?.status}</small></td>}<td>{w.count}</td>{w.ideas.map((s,i)=><td key={i}>{s}</td>)}</tr>)}</tbody></table></div>
      {!shown.length && <p>此分類沒有詞語。</p>}
    </> : <>
      <p>參考上限為 TBCL 第 {r.limit} 級，依 LingoAct 教學設定估算，並非官方等級換算。</p>
      {tab==='漢字'? <>
        <p>共 {r.characters.length} 個不同漢字，{r.characters.filter(c=>c.band>r.limit).length} 個高於參考值。字級含程式依詞彙補入的字。</p>
        <div className="mat-grid"><table><thead><tr><th>漢字</th><th>注音候選</th><th>次數</th><th>TBCL</th></tr></thead>
          <tbody>{r.characters.map(c=><tr key={c.ch}><td>{c.ch}</td><td>{data.readings[c.ch]?.join('、')||'—'}</td><td>{c.count}</td><td>{c.band||'待確認'} {c.band>r.limit?'高於參考值':''}</td></tr>)}</tbody></table></div>
      </>:<>
        <p>依 {ruleCount} 條規則找到 {r.grammar.length} 筆候選，每句每條計一次。請核對語境，未命中不代表沒有其他語法。</p>
        {r.grammar.map((g,i)=><div className="lookup-row" key={i}><b>TBCL {g.band}{g.band>r.limit?' ↑':''}</b><div><strong>{g.point}</strong><p>{g.sentence}</p><small>參考例句　{g.example}</small></div></div>)}
      </>}
    </>}
  </>
}
