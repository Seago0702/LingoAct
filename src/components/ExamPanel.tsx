import {bands,remember,drafts,duplicate,rank,requestDrafts,task} from './examAI'
import {problems} from './examLogic'
import {useState} from 'react'
import {book,type Group} from './courseBook'
import {errors,generate,loadPlan,storePlan,kinds,symbols,readAloud,type Item,type Kind,type Plan} from './examLogic'

export default function ExamPanel({group:g}:{group:Group}) {
  const [plan,set]=useState(()=>loadPlan(g))
  const [kind,choose]=useState<Kind>('口說')
  const [word,target]=useState('')
  const [grammar,focus]=useState('')
  const [count,number]=useState(3)
  const [level,setLevel]=useState('A1')
  const [busy,wait]=useState(false)
  const [raw,paste]=useState('')
  const [msg,note]=useState('')
  const from=Math.min(g.through,plan.from),to=Math.min(g.through,plan.to)
  const lessons=book.map((_,i)=>i).slice(1,g.through+1)
  const range=lessons.slice(from-1,to)
  const scope={...g,through:to}
  const {items}=plan
  const settings={g:scope,from,kind,level,word:word.trim(),grammar,count:Math.min(5,count)}
  const unknown=items.map(()=>new Set<string>())
  const issues=items.map((q,i)=>{
    if(q.lesson<from)return ['不在命題範圍']
    const list=errors(q,scope)
    if(q.level){
      problems([q.question,q.passage,...q.options,q.answer].join('\n'),scope,w=>{
        const n=rank(w)
        if(n===undefined)unknown[i].add(w)
        else if(n>bands.indexOf(q.level!)+2)list.push(w+'（超出 '+q.level+'）')
      })
      if(items.some((p,j)=>j<i&&duplicate(p,q)))list.push('與前題重複')
    }
    return [...new Set(list)]
  })
  async function create(manual:boolean){
    wait(true);note('正在檢查試題…')
    try{
      const result=manual?raw:await requestDrafts(settings)
      const list=drafts(result,settings,items)
      if(JSON.stringify(loadPlan(g))!==JSON.stringify(plan))throw Error('試卷有其他變動，請重新開啟後再試。')
      if(!list.length)throw Error('未加入題目。請檢查課次、語法原文、選項數及是否重複。')
      save({from,to,items:[...items,...list]},'新增 '+list.length+' 題待審草稿。重複或格式錯誤的題目已略過。')
      if(manual)paste('')
    }catch(e){note(e instanceof SyntaxError?'無法解析，請貼上完整 JSON。':e instanceof Error?e.message:'無法命題，請重試。')}
    finally{wait(false)}
  }
  const ready=items.filter((q,i)=>q.approved&&!issues[i].length)
  function save(next:Plan,message=''){
    try{storePlan(g,next);set(next);note(message)}catch{note('本機儲存空間不足，變更未儲存。')}
  }
  function resize(a:number,b:number){
    focus('');save({from:a,to:b,items:items.map(q=>({...q,approved:false}))},'已更改範圍，請重新審題。')
  }
  function update(i:number,patch:Partial<Item>){
    if(patch.approved){
      try{remember(g,items[i])}catch{note('無法儲存審題紀錄，請確認本機空間。');return}
    }
    save({from,to,items:items.map((q,j)=>i===j?{...q,approved:false,...(!('approved' in patch)?{checked:false}:{}),...patch}:q)})
  }
  function add(blank:boolean){
    const list=blank?[{kind,lesson:range.find(n=>book[n].grammar.includes(grammar))??to,id:crypto.randomUUID(),
      grammar,passage:'',question:word.trim(),answer:'',options:kind==='口說'?[]:['','',''],approved:false}]:
      generate(g,from,to,kind,word.trim(),grammar,120).filter(q=>!items.some(p=>
        p.question===q.question&&(p.lesson===q.lesson||p.passage===q.passage))).slice(0,count)
    if(!list.length){note('沒有其他符合的題目。可放寬條件，或新增自訂題。');return}
    save({from,to,items:[...items,...list]},'新增 '+list.length+' 題，請逐題核對。')
  }
  return <section className="course-panel exam">
    <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
    <b>{g.name}　已教至第 {g.through} 課 · {g.base?'含':'不含'}第 0 課</b>
    <p>TOCFL 模擬練習｜從本機題庫選題，可沿用前面課次的詞。每課聽力與閱讀共用情境，同一題只抽一次。</p>
    <div className="course-row">
      <label>起始課<select value={from} onChange={e=>resize(+e.target.value,Math.max(to,+e.target.value))}>{lessons.map(n=><option key={n}>{n}</option>)}</select></label>
      <label>結束課<select value={to} onChange={e=>resize(Math.min(from,+e.target.value),+e.target.value)}>{lessons.map(n=><option key={n}>{n}</option>)}</select></label>
      <label>題型<select value={kind} onChange={e=>{choose(e.target.value as Kind);focus('')}}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <label>最多題數<select value={count} onChange={e=>number(+e.target.value)}>{[1,2,3,4,5,10,15,20,30,50,80].map(n=><option key={n}>{n}</option>)}</select></label>
    </div>
    <label>題文關鍵詞<input placeholder="例如 十字路口（可留空）" list="examWords" value={word} onChange={e=>target(e.target.value)}/></label>
    <datalist id="examWords">{range.flatMap(n=>book[n].words.map(([w],i)=><option key={n+'-'+i} value={w}/>))}</datalist>
    {kind==='口說'&&<label>口說目標語法<select value={grammar} onChange={e=>focus(e.target.value)}><option value="">不限</option>
      {range.flatMap(n=>book[n].grammar.map(s=><option key={n+s} value={s}>第 {n} 課 · {s}</option>))}</select></label>}
    <div className="course-row"><button type="button" onClick={()=>add(false)}>加入試題</button><button type="button" onClick={()=>add(true)}>新增自訂題</button></div>
    <section style={{background:'#f1f7f5',padding:16,borderRadius:12}}>
      <b>AI 新題 · 每次最多五題</b>
      <label>TOCFL 目標<select value={level} onChange={e=>setLevel(e.target.value)}>{bands.map(v=><option key={v}>{v}</option>)}</select></label>
      <small>沿用上方條件，排除本班最近審過的 150 個問句。按下生成會經由你的 Supabase 傳送教材詞表、語法與命題要求至 Gemini，可能使用 API 額度。請勿輸入學生個資。</small>
      <button type="button" onClick={()=>void create(false)}>{busy?'生成中…':'AI 生成 '+settings.count+' 題'}</button>
      <details><summary>改用 ChatGPT 手動匯入</summary>
        <p>複製指令貼到 ChatGPT，再把回覆貼到下方。請保持命題條件不變。</p>
        <textarea aria-label="命題指令" readOnly rows={3} onFocus={e=>e.target.select()} value={task(settings)}/>
        <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(task(settings));note('已複製命題指令。')}catch{note('請點指令框後按 Ctrl+C。')}}}>複製命題指令</button>
        <textarea aria-label="回覆 JSON" rows={4} value={raw} onChange={e=>paste(e.target.value)}/>
        <button type="button" onClick={()=>void create(true)}>匯入待審題目</button>
      </details>
    </section>
    <h3>已審 {ready.length} ／ 共 {items.length} 題</h3>
    <small>草稿只存在本機。改題或調整範圍後須重審。僅已審題可匯出，或在下次開課後逐題派送。請自行確認斷詞、語法與答案。</small>
    <div className="course-row">{(['Word','Excel'] as const).flatMap(fmt=>[false,true].map(key=>
      <button type="button" disabled={!ready.length} key={fmt+key} onClick={async()=>{
        try{await (await import('./examExport')).download(ready,key,fmt);note('已送出下載要求。')}
        catch{note('匯出失敗，請重試。')}
      }}>{fmt} {key?'教師解答':'學生卷'}</button>))}</div>
    <p role="status">{msg}</p>
    {items.map((q,i)=><article key={q.id}>
      <b>{i+1}．{q.kind}　{ready.includes(q)?'已審':'待審'}</b>
      <label>課次<select disabled={!!q.level} value={q.lesson} onChange={e=>update(i,{lesson:+e.target.value,grammar:''})}>{lessons.map(n=><option key={n}>{n}</option>)}</select></label>
      {q.grammar&&<small>語法目標　{q.grammar}</small>}
      {q.kind!=='口說'&&<label>{q.kind==='聽力'?'教師朗讀稿（每行一人）':'閱讀短文'}<textarea rows={4} value={q.passage} onChange={e=>update(i,{passage:e.target.value})}/></label>}
      {q.kind==='聽力'&&<button type="button" onClick={()=>readAloud(q.passage,window.alert.bind(window))}>試聽</button>}
      <label>題目<input value={q.question} onChange={e=>update(i,{question:e.target.value})}/></label>
      {q.options.map((o,j)=><label key={j}>{symbols[j]}<input value={o} onChange={e=>{
        const options=q.options.slice();options[j]=e.target.value
        update(i,{options,answer:q.answer&&q.answer===o?options[j]:q.answer})
      }}/></label>)}
      {q.kind==='口說'?<label>參考回答<input value={q.answer} onChange={e=>update(i,{answer:e.target.value})}/></label>:
        <label>正解<select value={q.answer} onChange={e=>update(i,{answer:e.target.value})}><option value="">請選擇</option>{q.options.map((o,j)=><option key={j} value={o}>{symbols[j]}　{o}</option>)}</select></label>}
      {q.level&&<>
        <b>TOCFL {q.level} · 教師專用</b>
        <label>答案解析<textarea rows={3} value={q.explanation} onChange={e=>update(i,{explanation:e.target.value})}/></label>
        {unknown[i].size>0&&<small>詞表未定級，請人工核對　{[...unknown[i]].join('、')}</small>}
        <label className="tick"><input type="checkbox" checked={!!q.checked} onChange={e=>update(i,{checked:e.target.checked})}/>我已確認語法均已教、詞彙程度合適，答案和解析正確</label>
      </>}
      {issues[i].length>0&&<p role="alert">{issues[i].join('、')}</p>}
      <div className="course-row"><button type="button" disabled={!!issues[i].length} onClick={()=>update(i,{approved:!q.approved})}>{q.approved?'撤銷審核':'審核通過'}</button>
        <button type="button" onClick={()=>save({from,to,items:items.filter(p=>p!==q)})}>移除此題</button></div>
    </article>)}
    </fieldset>
  </section>
}
