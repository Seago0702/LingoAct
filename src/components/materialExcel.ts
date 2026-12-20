import ExcelJS from 'exceljs'
import { levels, ruleCount, type Report } from './materialAnalysis'

export async function exportMaterial(r: Report, readings: Record<string,string[]>) {
  const book = new ExcelJS.Workbook()
  const label = levels[r.target]
  const sheet = (name:string,headers:string[], widths:number[],rows:(string|number)[][]) => {
    const ws = book.addWorksheet(name, {views:[{state:'frozen',ySplit:1}],properties:{defaultRowHeight:24}})
    ws.columns = headers.map((header,i)=>({header,width:widths[i]}))
    ws.addRows(rows)
    if (rows.length) ws.autoFilter = {from:{row:1,column:1},to:{row:rows.length+1,column:headers.length}}
    ws.eachRow((row,n) => {
      let lines = 1
      row.eachCell((cell,i)=>{
        const s = String(cell.value ?? '')
        const warning = n>1 && (s==='超出目標' || s==='高於參考值')
        cell.font = {name:'Microsoft JhengHei',size:11,bold:n===1||warning,color:{argb:n===1?'FFFFFFFF':warning?'FFA33214':'FF292338'}}
        cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:n===1?'FF63204D':warning?'FFFFE3CF':n%2?'FFF4F0F6':'FFFFFFFF'}}
        cell.alignment = {vertical:'middle',wrapText:true}
        lines = Math.max(lines,Math.ceil(s.length*2/(widths[i-1]-3)))
      })
      row.height = n===1 ? 32 : Math.min(400,lines*18+9)
    })
    return ws
  }
  const words = Array.from(r.words.values())
  const ratio = sheet('程度分布',['TOCFL 詞級','出現次數','占全部詞次','不同詞形數','班級目標 '+label],[22,16,18,19,25],
    levels.map((l,i)=>[l,r.counts[i],r.counts[i]/r.total,words.filter(w=>w.rank===i).length,
      i===7?'待確認':i>r.target?'超出目標':'範圍內']))
  ratio.getColumn(3).numFmt='0.0%'
  const headers = ['詞語','TOCFL 詞級','拼音','次數','判定','TBCL 詞級','A1 可試用','A2 可試用','B1 可試用']
  const widths = [18,27,28,10,17,16,18,18,18]
  const list = words.map(w=>[w.word,w.band,w.readings,w.count,w.status,w.tbcl||'—',...w.ideas])
  if (r.group) {
    headers.push('課次','課本進度')
    widths.push(14,16)
    words.forEach((w,i)=>list[i].push(w.course?.lesson||'—',w.course?.status||'—'))
    sheet('未教與課外',headers,widths,list.filter(row=>row[10]!=='已教'))
  }
  sheet('超出與待查',headers,widths,list.filter(x=>x[4]!=='範圍內'))
  sheet('全部詞彙',headers,widths,list)
  const status = (n:number)=>!n?'待確認':n>r.limit?'高於參考值':'參考範圍內'
  sheet('漢字',['字','注音候選','次數','TBCL 字級','參考判定'],[10,44,12,16,24],
    r.characters.map(c=>[c.ch,readings[c.ch]?.join('、')||'—',c.count,c.band||'—',status(c.band)]))
  sheet('語法候選',['句序','語法點','TBCL 級別','參考判定','課文原句（轉繁）','語法表例句'],[10,34,15,20,60,52],
    r.grammar.map(g=>[g.number,g.point,g.band,status(g.band),g.sentence,g.example]))
  sheet('原文與說明',['項目','內容'],[22,90],[
    ...(r.group?[[ '班級',r.group.name ],['已教範圍',(r.group.through?'第 1 至 '+r.group.through+' 課':'未完成第 1 課')+'，基礎詞'+(r.group.base?'已教':'未教')]]:[]),
    ['目標',label],['詞次',r.total],['超出目標',r.high],['未收錄',r.missing],
    ['詞級','《華語八千詞表》2024.09.23。按繁體詞形查詢，重複出現重複計數，多級詞採最低級，未收錄納入分母。'],
    ['漢字和語法','參考 LingoAct 的 TBCL 第 '+r.limit+' 級上限，非 TOCFL 官方對照。字級含詞彙推定。語法只列 '+ruleCount+' 條規則偵測到的候選，每句每條計一次。'],
    ['替換','只列詞級在指定程度內的備選詞，仍需核對原句詞義及搭配。'],
    ['斷詞','只計漢字詞。自動斷詞可能有誤，可在原文加入空格再分析。'],
    ...r.text.split(/\r?\n/).flatMap((line,i)=>(line.match(/.{1,300}/gu)||['']).map((part,j)=>['第 '+(i+1)+' 行'+(j?'（續）':''),part])),
  ])
  const bytes = await book.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const a = document.createElement('a')
  a.href=url
  a.download='LingoAct-教材分析-'+label.split(' ')[0]+'.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
