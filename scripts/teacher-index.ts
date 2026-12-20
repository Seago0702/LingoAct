import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// Project the readings only. ButTaiwan/bpmfvs, Apache 2.0, see supabase/licenses/bpmfvs-NOTICE.txt.
export function teacherIndex(): Plugin {
  const id = 'virtual:teacher-index'
  return {
    name: 'teacher-index',
    resolveId(source) { if (source === id) return '\0' + id },
    async load(source) {
      if (source !== '\0' + id) return
      const sql = readFileSync('supabase/schema.sql', 'utf8').split('-- BEGIN GENERATED BOPOMOFO READINGS')[1].split('-- END GENERATED')[0]
      const readings = Object.fromEntries(Array.from(sql.matchAll(/\((\d+), array\[([^\]]+)\]\)/g),
        ([, n, v]) => [String.fromCodePoint(Number(n)), v.replaceAll("'", '').split(',')]))
      if (!readings['我']) throw Error('Missing Bopomofo index')
      // Optional local source: 華語八千詞表20240923.xlsx. Keep personal files outside Git.
      const words: [number,string,string,string][] = []
      if (process.env.TOCFL_XLSX) {
        const { default: ExcelJS } = await import('exceljs')
        const book = new ExcelJS.Workbook()
        await book.xlsx.readFile(process.env.TOCFL_XLSX)
        const sheets = ['準備級一級','準備級二級','入門級','基礎級','進階級','高階級','流利級']
        sheets.forEach((name, rank) => {
          const sheet = book.worksheets.find(s => s.name.startsWith(name))
          if (!sheet) throw Error('Missing TOCFL worksheet ' + name)
          sheet.eachRow((row, i) => {
            const col = rank < 4 ? 2 : 1
            const [word, reading, pos] = [0,1,2].map(offset => row.getCell(col + offset).text.trim().normalize('NFC'))
            if (i > 1 && word) words.push([rank, word, reading.replace(/[ăĕĭŏŭ]/g, m => 'ǎěǐǒǔ'['ăĕĭŏŭ'.indexOf(m)]), pos])
          })
        })
      }
      return 'export default ' + JSON.stringify({ readings, words })
    },
  }
}
