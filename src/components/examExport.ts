import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import {correct,stem,symbols,type Item} from './examLogic'

const esc=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const ns='http://schemas.openxmlformats.org/'
const choices=(q:Item)=>q.options.map((s,i)=>symbols[i]+'．'+s).join('　')
async function doc(items:Item[],teacher:boolean,title:string) {
  const zip=new JSZip()
  zip.file('[Content_Types].xml',xml+'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels',xml+'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  function line(s:string,keep=false,bold=false){
    return '<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+'<w:keepLines/><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="DFKai-SB" w:eastAsia="標楷體"/>'+(bold?'<w:b/>':'')+'<w:color w:val="000000"/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>'
  }
  let body=line(title,true,true)+line(teacher?'口說答案僅供參考。聽力對話由甲、乙輪流朗讀。':'班級 __________　姓名 ______________　日期 __________')
  items.forEach((q,i)=>{
    body+=line((i+1)+'．'+q.kind+(teacher?'　第 '+q.lesson+' 課　'+q.grammar:''),true,true)
    if(teacher&&q.kind==='聽力')q.passage.split('\n').forEach((s,j)=>body+=line((j%2?'乙　':'甲　')+s,true))
    stem(q).split('\n').forEach(s=>body+=line(s,teacher||!!q.options.length))
    if(q.options.length)body+=line((teacher?'':'（　　）')+choices(q),teacher)
    if(teacher&&q.level)body+=line('TOCFL '+q.level+'　解析　'+q.explanation,true)
    if(teacher)body+=line((q.kind==='口說'?'參考回答　':'正解　')+correct(q),false,true)
  })
  zip.file('word/document.xml',xml+'<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>')
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'})
}
async function excel(items:Item[],teacher:boolean,title:string){
  const wb=new ExcelJS.Workbook()
  const ws=wb.addWorksheet(teacher?'教師解答':'學生卷',{views:[{state:'frozen',ySplit:2}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}})
  const widths=[7,10,45,19,19,19,...(teacher?[25,40,9,30,12,46]:[13])]
  ws.columns=widths.map(width=>({width}))
  ws.mergeCells(1,1,1,widths.length)
  ws.getCell('A1').value=title+(teacher?'':'　　班級 ________　姓名 ____________')
  ws.addRow(['題號','題型','短文與題目',...symbols,...(teacher?['正解／參考回答','教師朗讀稿','課次','語法目標','TOCFL','教師解析']:['作答'])])
  items.forEach((q,i)=>ws.addRow([i+1,q.kind,stem(q),...symbols.map((_,j)=>q.options[j]||''),...(teacher?[correct(q),q.kind==='聽力'?q.passage:'',q.lesson,q.grammar,q.level||'',q.explanation||'']:[''])]))
  ws.eachRow((row,n)=>{
    let height=30
    row.eachCell({includeEmpty:true},(c,i)=>{
      c.font={name:'標楷體',size:14,bold:n<=2,color:{argb:'FF000000'}}
      c.alignment={vertical:'middle',wrapText:true}
      const edge={style:'thin' as const}
      c.border={top:edge,bottom:edge,left:edge,right:edge}
      if(n<=2)c.fill={type:'pattern',pattern:'solid',fgColor:{argb:n===1?'FFE1F3EF':'FFF2ECF5'}}
      if(n>1)height=Math.max(height,10+24*c.text.split('\n').reduce((a,s)=>a+Math.max(1,Math.ceil(s.length*2.9/(widths[i-1]-1))),0))
    })
    row.height=Math.min(405,height)
  })
  return new Uint8Array(await wb.xlsx.writeBuffer())
}
export async function download(items:Item[],teacher:boolean,format:'Word'|'Excel'){
  const title='華語口說與 TOCFL 模擬練習｜'+(teacher?'教師解答':'學生卷')
  const data=await (format==='Word'?doc:excel)(items,teacher,title)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([new Uint8Array(data)]))
  link.download=title+(format==='Word'?'.docx':'.xlsx')
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
