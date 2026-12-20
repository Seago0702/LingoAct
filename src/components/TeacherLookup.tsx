import { useState } from 'react'
import { Converter } from 'opencc-js'
import data from 'virtual:teacher-index'
import { GRAMMAR_BY_LEVEL, wordLevel, characterLevel } from '../../supabase/functions/_shared/tbcl-levels.generated'
import { HSK_SYLLABUS } from '../../supabase/functions/_shared/hsk-syllabus.generated'
import { HUAYU_DICTIONARY_READINGS } from '../../supabase/functions/_shared/huayu-dictionary-readings'
import { frameworkById } from '../lib/proficiency'

const tw = Converter({from:'cn',to:'tw'})
const cn = Converter({from:'tw',to:'cn'})
const labels = frameworkById('tocfl')!.levels
const hskLevel = (n: number) => n >= 7 ? '7–9' : String(n)
const chars: Record<string,number> = HSK_SYLLABUS.characters
const rows = data.words.map(([rank,word,pinyin,pos]) => {
  const forms = word.split(/[／/]/).flatMap(part => {
    const base = part.trim().replace(/(?<=\p{Script=Han})\d+$/u,'')
    return [base, base.replace(/[（(][^）)]*[）)]/g,''), base.replace(/[（）()]/g,'')]
  })
  return { rank, word, pinyin, pos, forms: [word, ...forms].filter(Boolean) }
})
const grammar = [
  ...Object.entries(GRAMMAR_BY_LEVEL).flatMap(([level,items]) =>
    items.map(item => ({ label:'TBCL '+level, title:item.point, example:item.example }))),
  ...HSK_SYLLABUS.grammar.map(item => ({ label:'HSK '+hskLevel(item.level), title:item.point, example:item.pattern })),
]
const compact = (s: string) => s.replace(/[^\p{Script=Han}]/gu,'')
const points = grammar.map(g => ({...g, key:compact(tw(g.title)), sample:compact(tw(g.example))}))

export default function TeacherLookup() {
  const [input, setInput] = useState('學校')
  const [rank, setRank] = useState(-1)
  const [page, setPage] = useState(0)
  function search(value: string) { setInput(value); setPage(0); setRank(-1) }
  const original = input.trim().normalize('NFKC')
  const q = data.readings[original] || wordLevel(original) || rows.some(r => r.forms.includes(original)) ? original : tw(original)
  const simplified = cn(q)
  const matches = rows.filter(r => (rank < 0 || rank === r.rank) && r.forms.some(f => f.includes(q)))
  const exact = matches.filter(r => r.forms.includes(q))
  const ordered = [...exact, ...matches.filter(r => !r.forms.includes(q))]
  const hsk = HSK_SYLLABUS.vocabulary.filter(v => v.word === simplified)
  const characters = [...new Set(q.match(/\p{Script=Han}/gu))]
  const key = compact(tw(q))
  const examples = key ? points.filter(g => g.key.includes(key) || g.sample.includes(key)) : []
  const tbcl = wordLevel(q)
  const reading = HUAYU_DICTIONARY_READINGS.get(q)
  return <>
    <input aria-label="查詢詞語或語法" type="search" value={input} maxLength={40} placeholder="輸入詞語或語法，例如「一邊…一邊」"
      onChange={e => search(e.target.value)} />
    <div className="lookup-examples">{['學校','吃飯','學生','一邊…一邊','雖然'].map(x =>
      <button key={x} type="button" onClick={() => search(x)}>{x}</button>)}</div>
    <h3>TOCFL 詞彙與拼音</h3>
    {rows.length ? <>
      <select aria-label="篩選 TOCFL 級別" value={rank} onChange={e => { setRank(Number(e.target.value)); setPage(0) }}>
        <option value={-1}>全部級別</option>
        {labels.slice(0,7).map((l,i) => <option key={l.code} value={i}>{l.label}</option>)}
      </select>
      <p>{q && !exact.length ? '目前範圍無完全相符詞條。' : ''}共 {ordered.length} 筆，清空搜尋可依級別瀏覽。</p>
      {ordered.slice(page*8,page*8+8).map((r,i) => <div className="lookup-row" key={i}>
        <b>{labels[r.rank].label}</b><span><button type="button" className="lookup-word" onClick={() => search(r.forms[1] || r.word)}>{r.word}</button>　{r.pinyin}　{r.pos}</span>
      </div>)}
      {ordered.length > 8 && <div className="lookup-examples">
        <button disabled={!page} onClick={() => setPage(page-1)}>上一頁</button>
        <span>{page+1} / {Math.ceil(ordered.length/8)}</span>
        <button disabled={(page+1)*8 >= ordered.length} onClick={() => setPage(page+1)}>下一頁</button>
      </div>}
      <small>《華語八千詞表》2024.09.23，準備級至 C1。斜線及括號詞形一併檢索。</small>
    </> : <p>本次建置未載入《華語八千詞表》，不推算 TOCFL 詞級。</p>}
    {q && <>
      <h3>詞級對照 · {q}</h3>
      <p>TBCL　{tbcl || '未收錄'}　{reading}</p>
      <p>HSK　{simplified}　{hsk.map(v => [v.level,...v.additionalLevels].map(hskLevel).join('、')+'　'+v.pinyin+' '+v.pos).join(' ／ ') || '未收錄'}</p>
      <small>各表獨立查詢，繁簡轉換可能有多種對應。詞級不代表考試等級相等。</small>
      <h3>漢字與語音</h3>
      {characters.map(ch => <div className="lookup-row" key={ch}><b>{ch}　{cn(ch)}</b>
        <span>{data.readings[ch]?.join('、') || '無注音'}　 ·　TBCL {characterLevel(ch) || '—'}　HSK {chars[cn(ch)] ? hskLevel(chars[cn(ch)]) : '—'}</span>
      </div>)}
      <small>注音列出單字候選讀音。TBCL 字級含程式依詞彙補入的字。</small>
      <h3>語法點與例句 · {examples.length} 筆</h3>
      {examples.length ? examples.slice(0,12).map((g,i) => <div className="lookup-row" key={i}>
        <b>{g.label}</b><span>{g.title}{g.example && !g.title.includes(g.example) && <><br/>{g.example}</>}</span>
      </div>) : <p>沒有符合的語法點或例句，可縮短關鍵字再試。</p>}
      {examples.length > 12 && <small>顯示前 12 筆，請加長關鍵字縮小範圍。</small>}
    </>}
    <footer>資料來源 · 國教院 TBCL、HSK 考試大綱、教育部《國語辭典簡編本》及 ButTaiwan/bpmfvs。查詢在本機執行。</footer>
  </>
}
