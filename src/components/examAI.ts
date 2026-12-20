import data from 'virtual:teacher-index'
import {makeIndex} from './materialAnalysis'
import {book,variants,type Group} from './courseBook'
import {shuffle,type Item,type Kind} from './examLogic'
import {getOwnerKey} from '../lib/ownerKey'
import {requireSupabase} from '../lib/supabase'

const index=makeIndex(data.words)
export const bands=['A1','A2','B1']
export function rank(w:string){
  const rows=index.get(w)??index.get(w.replaceAll('臺','台'))??index.get(w.replaceAll('台','臺'))
  return rows?.length?Math.min(...rows.map(row=>row[0])):undefined
}
export type Settings={g:Group;from:number;kind:Kind;level:string;word:string;grammar:string;count:number}
export function task({g,from,kind,level,word,grammar,count}:Settings) {
  const max=bands.indexOf(level)+2
  const lessons=book.slice(0,g.through+1).map((l,n)=>({
    課次:n,詞:l.words.flatMap(([w])=>variants(w)).filter(w=>(rank(w)??max)<=max).join('、'),
    語法:l.grammar
  })).slice(g.base?0:1)
  const pattern=kind==='聽力'?'聽力稿必須有四輪甲乙對話，共八行，每人每輪說一次。換行用 JSON 的反斜線 n，不加說話者標記。':
    kind==='閱讀'?'短文使用生活訊息、通知或故事。':'老師針對學生生活提問，包含情境和自然追問，參考回答要完整示範語法。'
  const difficulty=level==='A1'?'短句，辨認具體資訊。':level==='A2'?'連結時間、原因與結果。':'從多項線索推論態度或意圖。'
  return ['華語命題。請用臺灣繁體中文編寫 '+count+' 題全新的 TOCFL '+level+' 模擬'+kind+'。'+difficulty+pattern,
    '目標第 '+from+' 至 '+g.through+' 課。每題 lesson 是目標課號，grammar 原樣複製該課一條語法。題文和參考答案只用下列已教詞語及語法，可沿用較早課次。不可使用人名、是非問句或孤立問句。每題換情境。',
    word?'題目或題文必須包含 '+JSON.stringify(word):'',grammar?'指定語法 '+grammar:'',
    kind==='口說'?'passage 為空字串，options 為空陣列，answer 寫參考回答。':'passage 寫題文，question 寫推論問題。給三個不同且合理的選項，兩個干擾項，只有一個正解。選項不加編號，answer 完整複製正解文字。避免直接抄出答案。',
    'explanation 用教師語言解釋線索、答案及干擾項，限 100 字。只輸出以下格式的 JSON，所有欄位必填。',
    '{"items":[{"lesson":1,"grammar":"語法原文","passage":"題文","question":"問題","options":[],"answer":"答案","explanation":"教師解析"}]}',
    JSON.stringify(lessons)].filter(Boolean).join('\n')
}
export async function requestDrafts(s:Settings) {
  const ownerKey=getOwnerKey()
  if(!ownerKey)throw Error('這台電腦未設定教師管理金鑰。請使用手動匯入，或先在系統設定中完成驗證。')
  const {data:result,error}=await requireSupabase().functions.invoke('generate-huayu-exam',{body:{ownerKey,prompt:task(s),count:s.count}})
  if(error)throw Error(error.context?.status===403?'請確認專案的教師管理金鑰。':'無法連線至命題服務，請稍後重試或使用手動匯入。')
  if(result?.message)throw Error(String(result.message))
  return result
}
function normalize(s:string){return s.normalize('NFKC').replace(/[\p{P}\s]/gu,'').replaceAll('臺','台')}
export function duplicate(a:Item,b:Item){
  return normalize(a.question)===normalize(b.question)||!!a.passage&&normalize(a.passage)===normalize(b.passage)
}
export function drafts(raw:unknown,s:Settings,existing:Item[]){
  const input=typeof raw==='string'?JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')):raw
  if(!Array.isArray(input?.items))throw Error('請貼上含 items 的完整 JSON。')
  const added:Item[]=[]
  const history=new Set(recent(s.g))
  const {kind,level,word,grammar,g}=s
  const str=(v:unknown)=>typeof v==='string'?v.trim():''
  for(const row of input.items.slice(0,50)){
    if(!row||!Number.isInteger(row.lesson)||row.lesson<s.from||row.lesson>g.through)continue
    if(grammar&&str(row.grammar)!==grammar)continue
    const pattern=str(row.grammar)
    if(!book[row.lesson].grammar.includes(pattern))continue
    const oral=kind==='口說'
    const options:string[]=oral?[]:Array.isArray(row.options)?row.options.map(str):[]
    if(!oral&&options.length!==3)continue
    const q:Item={kind,level,keyword:word,lesson:row.lesson,grammar:pattern,id:crypto.randomUUID(),
      question:str(row.question),answer:str(row.answer),explanation:str(row.explanation),
      passage:oral?'':str(row.passage).replace(/^[甲乙AB] *[：:] */gm,''),options:shuffle(options),approved:false}
    if(!q.question||history.has(normalize(q.question))||[q.question,q.answer,q.passage,q.explanation||'',...options].some(t=>t.length>1500)||
      existing.some(p=>duplicate(p,q))||added.some(p=>duplicate(p,q)))continue
    added.push(q)
    if(added.length>=s.count)break
  }
  return added
}

// Keep only normalized question text locally, never names or prior answers in the prompt.
export function recent(g:Group):string[]{
  return JSON.parse(localStorage.getItem('huayu.recent.'+g.id)||'[]')
}
export function remember(g:Group,q:Item){
  const key=normalize(q.question)
  localStorage.setItem('huayu.recent.'+g.id,JSON.stringify([key,...recent(g).filter(t=>t!==key)].slice(0,150)))
}
