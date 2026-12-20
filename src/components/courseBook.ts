// Optional, build-local textbook data. Never include the source roster or workbook.
export type Lesson = {title:string;words:[string,string][];grammar:string[]}
const local = import.meta.glob<Lesson[]>('./course.private.json',{eager:true,import:'default'})
export const book = local['./course.private.json'] || []
export type Group = {id:string;name:string;through:number;base:boolean;strict:boolean}
type Shelf = { groups:Group[]; selected:string }
const key = 'huayu.book1.groups.v1'
export function readShelf():Shelf {
  const data = JSON.parse(localStorage.getItem(key) || '{"groups":[],"selected":""}') as Shelf
  return data
}
export function activeGroup() {
  const shelf = readShelf()
  return shelf.groups.find(g=>g.id===shelf.selected)
}
export function saveShelf(shelf:Shelf) {
  localStorage.setItem(key, JSON.stringify(shelf))
  window.dispatchEvent(new Event('course-group'))
}
export const lessonName = (i:number)=>i===0?'基礎詞':'第 '+i+' 課'
export const learned = (g:Group,n:number)=>n===0?g.base:n<=g.through
export function variants(word:string) {
  if (word==='臺/台灣') return ['臺灣','台灣']
  if (word==='你/妳好') return ['你好','妳好']
  return word.split('/').flatMap(s=>s.includes('台')?[s,s.replaceAll('台','臺')]:[s])
}
const lessons = new Map<string,number[]>()
book.forEach((l,n)=>l.words.forEach(([w])=>variants(w).forEach(v=>{
  const ids=lessons.get(v)||[]
  if (!ids.includes(n)) ids.push(n)
  lessons.set(v,ids)
})))
export const isBookWord = (w:string)=>lessons.has(w)
export function identify(w:string,g:Group) {
  const ids=lessons.get(w)||[]
  const lesson=ids.find(n=>learned(g,n))??ids[0]
  const status=lesson===undefined?'課外待核':learned(g,lesson)?'已教':'未教'
  return {status,lesson:lesson===undefined?'—':lessonName(lesson)}
}

// Each line is tagged with its earliest grammar lesson. Whitespace specifies
// the lexical units, which must independently pass the selected class cutoff.
const bank = [
  [],
  ['你 喜歡 喝 什麼','你 喜歡 吃 什麼 水果','你 喜歡 喝 茶 嗎','你 叫 什麼 名字','你 喜歡 珍珠奶茶 嗎','你 喜歡 什麼 茶'],
  ['你 早上 幾 點 起床','你 今天 有 課 嗎','你 幾 點 去 學校','你 晚上 幾 點 睡覺','你 週末 要 做 什麼','明天 星期 幾'],
  ['你 想 買 什麼 禮物','你 喜歡 什麼 顏色','你 想 送 媽媽 什麼','你 喜歡 看 什麼 書','這 本 書 怎麼樣'],
  ['你 要 咖啡 還是 茶','你 早上 喜歡 喝 牛奶 還是 果汁','你 最 喜歡 吃 什麼','今天 天氣 怎麼樣','你 要 幾 杯 紅茶'],
  ['你 的 錢包 在 哪裡','你 喜歡 在 家 聽 音樂 嗎','你 家 有 貓 嗎','你 的 房間 裡 有 什麼','你 週末 有空 嗎'],
  ['你 會 游泳 嗎','你 平常 喜歡 做 什麼 運動','你 喜歡 打 籃球 還是 踢 足球','你 覺得 什麼 電影 有趣','你 會 騎 腳踏車 嗎'],
  ['你 怎麼 去 學校','你 從 家 到 學校 坐 什麼 車','你 家 附近 有 超市 嗎','你 喜歡 坐 公車 還是 捷運','你 會 開車 嗎'],
  ['你 為什麼 喜歡 這 件 衣服','你 喜歡 什麼 顏色 的 鞋子','你 覺得 中文 難 嗎','你 最近 常 看 什麼 電影','你 今年 想 去 哪裡'],
  ['你 下課 先 做 什麼，再 做 什麼','你 覺得 寫 中文 字 難 嗎','你 平常 在 哪裡 讀書','你 想 學 什麼 語言','你 考試 緊張 嗎'],
  ['如果 你 感冒，你 會 怎麼 做','你 生病 會 跟 誰 說','你 不舒服 會 去 哪裡','你 會 跟 老師 請假 嗎','你 覺得 什麼 水果 對 身體 好'],
  ['你 是 怎麼 認識 你 的 朋友 的','你 昨天 吃 了 什麼','你 喜歡 跟 誰 聊天','你 打算 什麼時候 跟 朋友 見面','你 喜歡 在 哪裡 照相'],
  ['你 畢業 以後 想 做 什麼 工作','你 去 過 哪裡','你 覺得 上班 準時 重要 嗎','你 想 在 哪裡 工作','你 想 在 銀行 工作 嗎'],
  ['你 平常 用 手機 做 什麼','你 喜歡 參觀 什麼 博物館','你 常 看 什麼 網站','從 學校 門口 往 右 走 有 什麼','你 每 天 上網 幾 小時'],
  ['你 住 在 哪 個 城市','你 覺得 哪 個 城市 比較 熱鬧','你 想 跟 誰 一起 跨年','你 最近 參加 過 什麼 活動','你 覺得 坐 捷運 比 坐 公車 快 嗎'],
  ['你 最 喜歡 什麼 動物','你 屬 什麼','你 跟 朋友 的 生肖 一樣 嗎','你 喜歡 跟 誰 一起 去 看 燈會','你 喜歡 看 著 電視 吃 飯 嗎'],
  ['你 最 想 去 哪裡 旅行','你 家 離 學校 遠 嗎','你 放假 有 什麼 計畫','你 去 過 哪 個 夜市','你 上次 旅行 搭 什麼 車'],
]
export function prompts(group:Group) {
  return bank.flatMap((list,n)=> n<=group.through ? list.flatMap(line=>{
    const tokens=line.split(/[ ，]/u).filter(Boolean)
    if (!tokens.every(w=>identify(w,group).status==='已教')) return []
    return [{n,text:line.replaceAll(' ','')+'？'}]
  }) : [])
}

// Bind only a progress snapshot, not class names or the teacher's complete shelf.
const lockKey = (session:string) => 'huayu.book1.lock.'+session
export function lockedCourse(session:string):Group|undefined {
  const lock=localStorage.getItem(lockKey(session))
  return lock ? JSON.parse(lock) : undefined
}
export function bindCourse(session:string,group:Group) {
  if (group.strict) localStorage.setItem(lockKey(session),JSON.stringify({base:group.base,through:group.through}))
}
export function sessionPaper(id:string):{id?:string;kind:string;text:string;options:string[];script:string}[] {
  return JSON.parse(localStorage.getItem('huayu.reviewed.'+id)||'[]')
}
const unchecked = new Set([
  'create_custom_quiz','interaction_generate','interaction_dispatch','edit_quiz_items',
  'create_guoyu_writing_process','create_file_request','create_picture_writing','create_listening_question',
  'dispatch_reading','open_photo_task','open_sentence_wall','compose_sentence_wall','repeat_assignment',
  'activate_question','resume_question','start_buzzer','activate_buzzer',
  'teaching_repeat','teaching_discuss','teaching_diagnose','teaching_pair',
  'guoyu_read_write_generate','guoyu_read_write_dispatch','interaction_key',
])
export function restrictDispatch(name:string,body:Record<string,unknown>) {
  if (typeof body.sessionId!=='string') return body
  const lock=lockedCourse(body.sessionId)
  if (!lock) return body
  if (name==='generate-exit-ticket' || name==='presenter-action' && unchecked.has(String(body.action))) {
    throw Error('本場只派送已教題庫原文，無法核對此題型。請使用已教題庫或已審試題。')
  }
  if (name!=='presenter-action' || body.action!=='create_question') return body
  const reviewed=sessionPaper(body.sessionId).find(q=>
    body.promptText===q.text && body.questionType===(q.kind==='口說'?'oral_response':'multiple_choice') &&
    JSON.stringify(body.options??[])===JSON.stringify(q.options))
  if (reviewed && body.useOriginalPrompt===true && !body.allowMultiple && !body.screenshotId && !body.promptSuffix) return body
  const allowed = prompts(lock)
  const text=String(body.promptText||'').trim()
  if (!['short_answer','oral_response'].includes(String(body.questionType)) || body.screenshotId ||
      body.promptSuffix || (Array.isArray(body.options) && body.options.some(Boolean)) ||
      !allowed.some(item=>item.text===text)) {
    throw Error('這一場已限制出題。請直接派送已審試題，或貼上「班級與課本」抽出的完整題目，保留問號，且不附圖或選項。')
  }
  return {...body,options:[],promptText:text,useOriginalPrompt:true}
}
