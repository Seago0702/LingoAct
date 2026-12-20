import { GRAMMAR_BY_LEVEL, characterLevel, wordLevel } from '../../supabase/functions/_shared/tbcl-levels.generated.ts'

export const levels = ['準備一','準備二','A1 入門','A2 基礎','B1 進階','B2 高階','C1 流利','未收錄']
export const limits = [1,1,2,3,4,5,6]
export const targets = ['A1','A2','B1']
type Row = [number,string,string,string]
type Lexicon = Map<string, Row[]>
const han = /\p{Script=Han}/u
const unknown = levels.length - 1
const segmenter = new Intl.Segmenter('zh-TW',{granularity:'word'})

export function makeIndex(rows: Row[]) {
  const index: Lexicon = new Map()
  for (const row of rows) {
    for (const part of row[1].split(/[／/]/)) {
      const base = part.trim().normalize('NFKC').replace(/(?<=\p{Script=Han})\d+$/u,'')
      for (const form of new Set([base,base.replace(/\([^)]*\)/g,''),base.replace(/[()]/g,'')])) {
        if (!/^\p{Script=Han}+$/u.test(form)) continue
        const entries = index.get(form) ?? []
        entries.push(row)
        index.set(form,entries)
      }
    }
  }
  return index
}

// Prefer a dictionary match spanning whole segments. Keep an unknown segment
// intact as a candidate for review. Spaces force boundaries.
function splitRun(run: string, index: Lexicon, course?:CourseCheck) {
  const parts = new Map(Array.from(segmenter.segment(run), x => [x.index,x.segment]))
  const words: string[] = []
  for (let i=0;i<run.length;) {
    const fallback = parts.get(i) || String.fromCodePoint(run.codePointAt(i)!)
    let result = fallback
    for (let end=Math.min(i+12,run.length);end>=i+2;end--) {
      const candidate = run.slice(i,end)
      // A listed word can correct a singleton split such as 中／文書 → 中文／書.
      if (course?.has(candidate)) { result=candidate; break }
      if (end<run.length && !parts.has(end) && !(fallback.length===1 && index.has(candidate))) continue
      if (index.has(candidate) || wordLevel(candidate)) {
        result = candidate
        break
      }
    }
    words.push(result)
    i+=result.length
  }
  return words
}

// Rewrites are illustrative. Never silently replace a student's source.
const alternatives = new Map<string,string[]>([
  ['購買',['買']],['採購',['買']],['使用',['用']],['運用',['用']],['協助',['幫忙','幫']],
  ['幫助',['幫忙']],['抵達',['到']],['到達',['到']],['前往',['去']],
  ['食用',['吃']],['飲用',['喝']],['告知',['告訴']],['立即',['馬上']],['立刻',['馬上']],
  ['經常',['常常']],['時常',['常常']],['目前',['現在']],['現今',['現在']],['困難',['難']],
  ['迅速',['快']],['然而',['可是','但是']],['由於',['因為']],['因此',['所以']],
  ['倘若',['如果']],['假如',['如果']],['借用',['借']],['低廉',['便宜']],['昂貴',['貴']],
  ['詢問',['問']],['住宿',['住']],['寄送',['寄']],['觀看',['看']],['選擇',['選']],
  ['認為',['覺得']],['喜愛',['喜歡']],['搭乘',['坐','搭']],['乘坐',['坐','搭']],
  ['便利',['方便']],['計畫',['打算']],['獲得',['得到']],['取得',['得到']],
  ['進行',['做']],['瞭解',['知道']],['明白',['知道','了解']],['通告',['告訴']],
  ['回覆',['回答']],['孩童',['孩子']],['孩童們',['孩子']],['仍然',['還']],
  ['相當',['很']],['十分',['很']],['非常',['很']],['倘使',['如果']],['返回',['回']],
  ['稱呼',['叫']],['衣物',['衣服']],['每日',['每天']],['時刻',['時間']],['場所',['地方']],
  ['美味',['好吃']],['美麗',['漂亮']],['開心',['高興']],['愉快',['高興']],
])
function rankOf(entries: Row[] = []) {
  return entries.reduce((low, row) => Math.min(low,row[0]),unknown)
}
function suggest(word:string, rank:number, index:Lexicon, target:number) {
  if (rank<=target) return ''
  return (alternatives.get(word) || []).filter(w => rankOf(index.get(w))<=target).join('、')
}

// Match explicit frames against the original TBCL labels. Ambiguous particles
// and one-character cues alone do not establish a construction.
const frames: [string,RegExp][] = [
  ['因為......所以......',/因為.{1,40}?所以/u],['（雖然），可是',/雖然.{1,40}?(?:可是|但是|但)/u],
  ['有的......有的......',/有的.{1,30}?有的/u],['又......又......',/又.{1,12}?又/u],
  ['一......就......',/一(?!個|些|下|點|定|樣|起|邊|直|天|年|月|次).{1,12}?就/u],
  ['A跟B一樣......',/跟.{1,15}?一樣/u],['一邊......一邊......',/一邊.{1,25}?一邊/u],
  ['先......再......',/先.{1,25}?再/u],['只要......就......',/只要.{1,35}?就/u],
  ['只有......才......',/只有.{1,35}?才/u],['不但......而且......',/不但.{1,30}?而且/u],
  ['越來越......',/越來越/u],['越......越......',/越(?!來越).{1,10}?越/u],
  ['要是......就......',/要是.{1,35}?就/u],['不管......都......',/不管.{1,35}?都/u],
  ['不是......就是......',/不是.{1,30}?就是/u],['一會兒......，一會兒......',/一會兒.{1,25}?一會兒/u],
  ['一方面......，一方面......',/一方面.{1,40}?一方面/u],['既然......就......',/既然.{1,35}?就/u],
  ['即使......也......',/即使.{1,35}?也/u],['就算......也......',/就算.{1,35}?也/u],
  ['一面......一面......',/一面.{1,25}?一面/u],['不是......而是......',/不是.{1,30}?而是/u],
]
const rules = Object.entries(GRAMMAR_BY_LEVEL).flatMap(([band,list]) => list.flatMap(({point,example}) => {
  const frame = frames.find(([name])=>name===point)?.[1]
  const re = frame || (/^\p{Script=Han}{2,}$/u.test(point) ? new RegExp(point,'u') : null)
  return re ? [{point,example,band:Number(band),re}] : []
}))
export const ruleCount = rules.length

type CourseCheck = {name:string;through:number;base:boolean;has:(s:string)=>boolean;lookup:(s:string)=>{lesson:string;status:string}}
export function analyze(text:string,target:number,index:Lexicon,traditional:(s:string)=>string,group?:CourseCheck) {
  const limit = limits[target]
  const counts = levels.map(()=>0)
  const normalized = text.replace(/\p{Script=Han}+/gu,traditional)
  const pieces = normalized.split(/([臺台]北101)/u).flatMap(chunk =>
    group?.has(chunk) && /101$/.test(chunk) ? [chunk] :
      Array.from(chunk.matchAll(/\p{Script=Han}+|[^\p{Script=Han}]+/gu)).flatMap(([run]) =>
        han.test(run) ? splitRun(run,index,group) : [run]))
  const lookup = (word:string) => {
    const entries = index.get(word) ?? []
    const rank = rankOf(entries)
    const bands = [...new Set(entries.map(e=>e[0]))].sort((a,b)=>a-b)
    return {word,rank,course:group?.lookup(word),count:0,band:bands.map(b=>levels[b]).join('、') || levels[unknown],
      readings:[...new Set(entries.map(e=>e[2]).filter(Boolean))].join('、'),
      status:rank===unknown?'未收錄':rank>target?'超出目標':'範圍內',tbcl:wordLevel(word),
      ideas:targets.map((_,i)=>suggest(word,rank,index,i+2))}
  }
  const words = new Map<string,ReturnType<typeof lookup>>()
  const chars = new Map<string,number>()
  for (const word of pieces) {
    if (!han.test(word)) continue
    const item = words.get(word) || lookup(word)
    item.count++
    counts[item.rank]++
    words.set(word,item)
    for (const ch of word) if (han.test(ch)) chars.set(ch,(chars.get(ch)||0)+1)
  }
  const characters = Array.from(chars,([ch,count])=>({ch,count,band:characterLevel(ch)}))
  const grammar = Array.from(normalized.matchAll(/[^。！？!?\n；;]+/gu)).flatMap(([sentence],i) => {
    const compact = sentence.replace(/\s+/g,'')
    return rules.filter(r=>r.re.test(compact)).map(r=>({...r,sentence:sentence.trim(),number:i+1}))
  })
  const total = counts.reduce((a,b)=>a+b,0)
  const high = counts.slice(target+1,unknown).reduce((a,b)=>a+b,0)
  const missing = counts[unknown]
  return {text,normalized,group,target,limit,words,characters,grammar,counts,pieces,high,missing,total}
}
export type Report = ReturnType<typeof analyze>
