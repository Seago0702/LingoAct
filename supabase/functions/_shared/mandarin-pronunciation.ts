import { HUAYU_DICTIONARY_READINGS } from './huayu-dictionary-readings.ts'

// Regional Mandarin readings shared by the printed annotation and the voice.
//
// The contrast set is the differing entries in the cross-strait comparison at
// https://zh.wikipedia.org/wiki/臺灣海峽兩岸現代標準漢語發音差異列表 (checked 2026-09-12). The
// page is a contrast index, not a dictionary: matching is deliberately on its
// example words so a reading is never forced onto an unrelated sense. 操行 and
// 品行 are added from Taiwan MOE's dictionary and Mainland dictionaries.

export type MandarinAccent = 'standard_guoyu' | 'putonghua' | 'taiwanese'

// The displayed reading follows the sound the learner actually hears. This is
// deliberately different from ordinary Hanyu Pinyin publishing practice,
// which normally keeps the dictionary tones on 一 and 不: this is a language
// teaching player whose ruby is followed by a karaoke cursor, so bù above a
// syllable that is audibly bú teaches the wrong correspondence.
const MAX_HUAYU_TERM_LENGTH = Math.max(...Array.from(HUAYU_DICTIONARY_READINGS.keys(), word => [...word].length))
const SPOKEN_DIGIT = /^[〇零一二三四五六七八九]$/u

function keepsYi(previous = '', following = '') {
  return previous === '第' || SPOKEN_DIGIT.test(previous) || SPOKEN_DIGIT.test(following)
}

const SANDHI_BASES: Record<string, string[]> = {
  '一': ['yī', 'yí', 'yǐ', 'yì', 'yi'],
  '不': ['bū', 'bú', 'bǔ', 'bù', 'bu'],
  '七': ['qī', 'qí', 'qǐ', 'qì', 'qi'],
  '八': ['bā', 'bá', 'bǎ', 'bà', 'ba'],
}

const PHRASE_BREAK = /[，,。．.!！?？；;：:\n\r]/u

const MARKED_VOWELS: Record<string, [string, number]> = {
  ā: ['a', 1], á: ['a', 2], ǎ: ['a', 3], à: ['a', 4],
  ē: ['e', 1], é: ['e', 2], ě: ['e', 3], è: ['e', 4],
  ī: ['i', 1], í: ['i', 2], ǐ: ['i', 3], ì: ['i', 4],
  ō: ['o', 1], ó: ['o', 2], ǒ: ['o', 3], ò: ['o', 4],
  ū: ['u', 1], ú: ['u', 2], ǔ: ['u', 3], ù: ['u', 4],
  ǖ: ['ü', 1], ǘ: ['ü', 2], ǚ: ['ü', 3], ǜ: ['ü', 4],
}

const VOWEL_MARKS: Record<string, string[]> = {
  a: ['a', 'ā', 'á', 'ǎ', 'à'], e: ['e', 'ē', 'é', 'ě', 'è'],
  i: ['i', 'ī', 'í', 'ǐ', 'ì'], o: ['o', 'ō', 'ó', 'ǒ', 'ò'],
  u: ['u', 'ū', 'ú', 'ǔ', 'ù'], ü: ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ'],
}

function toneOf(value: string) {
  for (const character of value.toLocaleLowerCase()) {
    const marked = MARKED_VOWELS[character]
    if (marked) return marked[1]
  }
  return 5
}

function withTone(value: string, tone: number) {
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    const lower = character.toLocaleLowerCase()
    const marked = MARKED_VOWELS[lower]
    if (!marked) continue
    const replacement = VOWEL_MARKS[marked[0]][tone] || marked[0]
    const cased = character === character.toLocaleUpperCase() ? replacement.toLocaleUpperCase() : replacement
    return `${value.slice(0, index)}${cased}${value.slice(index + 1)}`
  }
  return value
}

function sandhiTone(character: string, nextTone: number, accent: MandarinAccent | null, huayu: boolean) {
  if (character === '一') return nextTone === 4 ? 2 : nextTone >= 1 && nextTone <= 3 ? 4 : 1
  if (character === '不') return nextTone === 4 ? 2 : 4
  if (huayu && (character === '七' || character === '八')) return 1
  if (!usesMainlandStandard(accent) && (character === '七' || character === '八')) {
    return nextTone === 4 ? 2 : nextTone >= 1 && nextTone <= 3 ? 4 : 1
  }
  return null
}

function applyCharacterSandhi(text: string, input: string[], accent: MandarinAccent | null, huayu: boolean) {
  const characters = [...text]
  const output = [...input]
  const nextReading = (from: number) => {
    for (let index = from; index < characters.length; index += 1) {
      if (PHRASE_BREAK.test(characters[index])) return null
      if (output[index]) return output[index]
    }
    return null
  }
  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index]
    if (huayu && character === '一' && keepsYi(characters[index - 1], characters[index + 1])) {
      output[index] = withTone(output[index], 1)
      continue
    }
    if ((character === '一' || huayu && character === '不') && index > 0 && characters[index - 1] === characters[index + 1]) {
      output[index] = withTone(output[index], 5)
      continue
    }
    if (!SANDHI_BASES[character] || !output[index]) continue
    const next = nextReading(index + 1)
    if (!next) continue
    const wanted = sandhiTone(character, toneOf(next), accent, huayu)
    if (wanted) output[index] = withTone(output[index], wanted)
  }
  // In an uninterrupted third-tone group, every syllable except the last is
  // realised with a rising tone. Punctuation ends the group.
  for (let index = 0; index < output.length - 1; index += 1) {
    if (PHRASE_BREAK.test(characters[index]) || PHRASE_BREAK.test(characters[index + 1])) continue
    if (toneOf(output[index]) === 3 && toneOf(output[index + 1]) === 3) output[index] = withTone(output[index], 2)
  }
  return output
}

type RuleSpec = { terms: string[]; offsets: number[]; taiwan: string; mainland: string }
type Rule = RuleSpec & { scope: 'character' | 'phrase'; preserveSpeechText?: boolean }
type TaiwanRuleSpec = Omit<RuleSpec, 'mainland'>

const rule = (terms: string, offsets: number | number[], taiwan: string, mainland: string): RuleSpec => ({
  terms: terms.split('|'), offsets: Array.isArray(offsets) ? offsets : [offsets], taiwan, mainland,
})

const taiwanRule = (terms: string, offsets: number | number[], taiwan: string): TaiwanRuleSpec => ({
  terms: terms.split('|'), offsets: Array.isArray(offsets) ? offsets : [offsets], taiwan,
})

// Only entries whose two standards differ belong here. Rows in the source table
// where both sides agree need no override and therefore cannot alter another
// word by accident. Traditional and simplified spellings share a rule wherever
// their character positions are the same.
const PHRASE_RULES: RuleSpec[] = [
  rule('操行', 1, 'xìng', 'xíng'),
  rule('品行', 1, 'xìng', 'xíng'),
  // Same entries as the source list, occurring in the teacher's reported text.
  rule('暫時|暂时', 0, 'zhàn', 'zàn'),
  rule('危及', 0, 'wéi', 'wēi'),
  // The Concised MOE dictionary, intended for teaching, gives shóu xī.
  // The Revised historical dictionary also records shú; do not generalise
  // this lexical choice to every occurrence of 熟.
  rule('熟悉', 0, 'shóu', 'shú'),
]

// Correct readings from Wiktionary's Taiwan common-misreading appendix, whose
// stated authority is the Ministry of Education Concised Mandarin Chinese
// Dictionary. These apply only to standard Guoyu and the Taiwanese voice; a
// Putonghua clip must continue to use the Mainland standard below.
const TAIWAN_COMMON_MISREADING_RULES: TaiwanRuleSpec[] = [
  taiwanRule('殯儀館|殡仪馆', 0, 'bìn'), taiwanRule('廣播|广播', 1, 'bò'),
  taiwanRule('扳回', 0, 'bān'), taiwanRule('蝙蝠', 0, 'biān'),
  taiwanRule('符合', 0, 'fú'), taiwanRule('法國|法国', 0, 'fǎ'),
  taiwanRule('緋聞|绯闻', 0, 'fēi'), taiwanRule('諷刺|讽刺', 0, 'fèng'),
  taiwanRule('篠原|筱原', 0, 'xiǎo'), taiwanRule('汀州', 0, 'tīng'),
  taiwanRule('鯰魚|鲇鱼', 0, 'nián'), taiwanRule('克難|克难', 1, 'nán'),
  taiwanRule('腳踝|脚踝', 1, 'huái'), taiwanRule('稜角|棱角', 0, 'léng'),
  taiwanRule('顴骨|颧骨', 0, 'quán'), taiwanRule('菅原', 0, 'jiān'),
  taiwanRule('桂冠', 1, 'guān'), taiwanRule('崗位|岗位', 0, 'gǎng'),
  taiwanRule('坎坷', 1, 'kě'), taiwanRule('樺樹|桦树', 0, 'huà'),
  taiwanRule('華陀|華佗|华陀|华佗', 0, 'huà'), taiwanRule('徘徊', 1, 'huái'),
  taiwanRule('新垣', 1, 'yuán'), taiwanRule('邂逅', 1, 'hòu'),
  taiwanRule('嫉妒', 0, 'jí'), taiwanRule('針灸|针灸', 1, 'jiǔ'),
  taiwanRule('親戚|亲戚', 1, 'qī'), taiwanRule('企業|企业', 0, 'qì'),
  taiwanRule('傾城|倾城', 0, 'qīng'), taiwanRule('校正', 0, 'jiào'),
  taiwanRule('新潟', 1, 'xì'), taiwanRule('流血', 1, 'xiě'),
  taiwanRule('頭皮屑|头皮屑', 2, 'xiè'), taiwanRule('朝鮮|朝鲜', 1, 'xiān'),
  taiwanRule('玷污', 0, 'diàn'), taiwanRule('深圳', 1, 'zhèn'),
  taiwanRule('處理|处理|處女|处女', 0, 'chǔ'), taiwanRule('連署|连署', 1, 'shù'),
  taiwanRule('骰子', 0, 'tóu'), taiwanRule('張韶涵|张韶涵', 1, 'sháo'),
  taiwanRule('侮辱', 1, 'rù'), taiwanRule('狙擊|狙击', 0, 'jū'),
  taiwanRule('綜合|综合', 0, 'zòng'), taiwanRule('縱貫|纵贯|縱谷|纵谷', 0, 'zōng'),
  taiwanRule('彩券', 1, 'quàn'), taiwanRule('骨髓', 1, 'suǐ'),
  taiwanRule('骨頭|骨头', 0, 'gú'), taiwanRule('脊椎', 0, 'jǐ'),
  taiwanRule('液體|液体', 0, 'yè'), taiwanRule('懸崖|悬崖', 1, 'yái'),
  taiwanRule('天涯', 1, 'yá'), taiwanRule('夢魘|梦魇', 1, 'yǎn'),
  taiwanRule('虛偽|虚伪', 1, 'wèi'), taiwanRule('呂不韋|吕不韦', 2, 'wéi'),
  taiwanRule('枯萎', 1, 'wēi'), taiwanRule('紫微', 1, 'wéi'),
  taiwanRule('薔薇|蔷薇', 1, 'wéi'), taiwanRule('昴宿', 0, 'mǎo'),
  taiwanRule('王寶釧|王宝钏', 2, 'chuàn'), taiwanRule('苫小牧', 0, 'shān'),
  taiwanRule('海岬', 1, 'jiǎ'), taiwanRule('東莞|东莞', 1, 'guǎn'),
  taiwanRule('脂肪', 0, 'zhī'), taiwanRule('嫵媚|妩媚', 0, 'wǔ'),
]

// These two source tables are organised by character, but the example word is
// still essential context: 會 in 會稽 cannot be applied to 會不會, nor 卡 in
// 關卡 to 卡片. The general regional-standard instruction covers unseen
// vocabulary; these entries make every published contrast deterministic.
const CHARACTER_RULES: RuleSpec[] = [
  // Different initials or finals.
  rule('血液', 0, 'xiě', 'xuè'), rule('曝光', 0, 'pù', 'bào'),
  rule('暴露', 0, 'pù', 'bào'),
  rule('丘壑', 1, 'huò', 'hè'), rule('蝸牛|蜗牛', 0, 'guā', 'wō'),
  rule('混淆', 1, 'yáo', 'xiáo'), rule('山崖', 1, 'yái', 'yá'),
  rule('暫停|暂停', 0, 'zhàn', 'zàn'), rule('發酵|发酵', 1, 'xiào', 'jiào'),
  rule('攜帶|携带', 0, 'xī', 'xié'), rule('賞賜|赏赐', 1, 'sì', 'cì'),
  rule('河堤', 1, 'tí', 'dī'), rule('垃圾', 0, 'lè', 'lā'), rule('垃圾', 1, 'sè', 'jī'),
  rule('震懾|震慑', 1, 'zhé', 'shè'), rule('挾持|挟持', 0, 'xiá', 'xié'),
  rule('謅謊|诌谎', 0, 'zōu', 'zhōu'), rule('步驟|步骤', 1, 'zòu', 'zhòu'),
  rule('隼質|隼质', 0, 'zhǔn', 'sǔn'), rule('戲謔|戏谑', 1, 'nüè', 'xuè'),
  rule('採擷|采撷', 1, 'jié', 'xié'), rule('拎包', 0, 'līng', 'līn'),
  rule('劊子手|刽子手', 0, 'kuài', 'guì'), rule('檜木|桧木', 0, 'kuài', 'guì'),
  rule('秦檜|秦桧', 1, 'kuài', 'huì'), rule('會稽|会稽', 0, 'guì', 'kuài'),
  rule('圳溝|圳沟', 0, 'zùn', 'zhèn'), rule('蟄伏|蛰伏', 0, 'zhí', 'zhé'),
  rule('瑯琊|琅琊', 1, 'yé', 'yá'), rule('關卡|关卡', 1, 'kǎ', 'qiǎ'),
  rule('艘船', 0, 'sāo', 'sōu'), rule('幀數|帧数', 0, 'zhèng', 'zhēn'),
  rule('搖曳', 1, 'yì', 'yè'), rule('褪色', 0, 'tùn', 'tuì'),
  rule('角色', 0, 'jiǎo', 'jué'), rule('液態|液态', 0, 'yè', 'yè'),
  rule('乳酪', 1, 'luò', 'lào'), rule('聒噪', 0, 'guā', 'guō'),

  // Different tones.
  rule('成績|成绩', 1, 'jī', 'jì'), rule('古蹟|古迹', 1, 'jī', 'jì'),
  rule('行跡|行迹', 1, 'jī', 'jì'), rule('鑲嵌|镶嵌', 1, 'qiān', 'qiàn'),
  rule('窗框', 1, 'kuāng', 'kuàng'), rule('期待', 0, 'qí', 'qī'),
  rule('微小', 0, 'wéi', 'wēi'), rule('薔薇', 1, 'wéi', 'wēi'),
  rule('突破', 0, 'tú', 'tū'), rule('揚帆|扬帆', 1, 'fán', 'fān'),
  rule('藩籬|藩篱', 0, 'fán', 'fān'), rule('射擊|射击', 1, 'jí', 'jī'),
  rule('夾道|夹道', 0, 'jiá', 'jiā'), rule('鞠躬', 0, 'jú', 'jū'),
  rule('掬水', 0, 'jú', 'jū'), rule('拈取', 0, 'nián', 'niān'),
  rule('夕陽|夕阳', 0, 'xì', 'xī'), rule('往昔', 1, 'xí', 'xī'),
  rule('珍惜', 1, 'xí', 'xī'), rule('熄燈|熄灯', 0, 'xí', 'xī'),
  rule('作息', 1, 'xí', 'xī'), rule('危險|危险', 0, 'wéi', 'wēi'),
  rule('椰奶', 0, 'yé', 'yē'), rule('拙劣', 0, 'zhuó', 'zhuō'),
  rule('叔伯', 0, 'shú', 'shū'), rule('波濤|波涛', 1, 'táo', 'tāo'),
  rule('跌倒', 0, 'dié', 'diē'), rule('寂靜|寂静', 0, 'jí', 'jì'),
  rule('寧可|宁可', 0, 'níng', 'nìng'), rule('建築|建筑', 1, 'zhú', 'zhù'),
  rule('馴服|驯服', 0, 'xún', 'xùn'), rule('傳播|传播', 1, 'bò', 'bō'),
  rule('究竟', 0, 'jiù', 'jiū'), rule('蹬腳|蹬脚', 0, 'dèng', 'dēng'),
  rule('剽竊|剽窃', 0, 'piào', 'piāo'), rule('細菌|细菌', 1, 'jùn', 'jūn'),
  rule('幾噸|几吨', 1, 'dùn', 'dūn'), rule('穴道', 0, 'xué', 'xué'),
  rule('蒸餾|蒸馏', 1, 'liù', 'liú'), rule('常識|常识', 1, 'shì', 'shí'),
  rule('企業|企业', 0, 'qì', 'qǐ'), rule('辱罵|辱骂', 0, 'rù', 'rǔ'),
  rule('署名', 0, 'shù', 'shǔ'), rule('諷刺|讽刺', 0, 'fèng', 'fěng'),
  rule('舞蹈', 1, 'dào', 'dǎo'), rule('偽鈔|伪钞', 0, 'wèi', 'wěi'),
  rule('樸素|朴素', 0, 'pú', 'pǔ'), rule('儲備|储备', 0, 'chú', 'chǔ'),
  rule('頭髮|头发', 1, 'fǎ', 'fa'), rule('悄悄', [0, 1], 'qiǎo', 'qiāo'),
  rule('茶坊', 1, 'fāng', 'fáng'), rule('綏靖|绥靖', 0, 'suī', 'suí'),
  rule('縛雞|缚鸡', 0, 'fú', 'fù'), rule('斂財|敛财', 0, 'liàn', 'liǎn'),
  rule('矽谷', 0, 'xì', 'xī'), rule('硅谷', 0, 'guī', 'guī'), rule('綜合|综合', 0, 'zòng', 'zōng'),
  rule('偏頗|偏颇', 1, 'pǒ', 'pō'), rule('擁抱|拥抱', 0, 'yǒng', 'yōng'),
  rule('姣好', 0, 'jiǎo', 'jiāo'), rule('檔案|档案', 0, 'dǎng', 'dàng'),
  rule('菽麥|菽麦', 0, 'shú', 'shū'), rule('掇拾', 0, 'duó', 'duō'),
  rule('銻|锑', 0, 'tì', 'tī'), rule('銨|铵', 0, 'ān', 'ǎn'),
  rule('貯藏|贮藏', 0, 'zhǔ', 'zhù'),
  rule('投擲|投掷', 1, 'zhí', 'zhì'), rule('亳州', 0, 'bò', 'bó'),
  rule('剖析', 0, 'pǒu', 'pōu'), rule('惋惜', 0, 'wàn', 'wǎn'),

]

// A polyphonic contrast is meaning-dependent and must remain phrase-scoped.
const POLYPHONE_RULES: RuleSpec[] = [
  rule('我和你', 1, 'hàn', 'hé'), rule('攪和', 1, 'huò', 'huo'),
  // 和 used on its own as 「and / with」 is hàn in Taiwan Guoyu and hé in
  // Mainland Putonghua. These right-hand contexts make the deterministic
  // character override safe; the word-level pass below covers every other
  // standalone conjunction without changing 和平、溫和 or 和麵.
  rule('和家人|和朋友|和同學|和同事|和老師|和學生|和大家|和我們|和你們|和他們|和她們', 0, 'hàn', 'hé'),
  rule('和麵|和面', 0, 'huò', 'huó'), rule('傍晚', 0, 'bāng', 'bàng'),
  rule('嘵咋|晓咋', 1, 'zhà', 'zǎ'), rule('咋呼', 0, 'zé', 'zhā'),
  rule('勝任|胜任', 0, 'shēng', 'shèng'), rule('老撾|老挝', 1, 'zhuā', 'wō'),
  rule('品質|品质', 1, 'zhí', 'zhì'), rule('弛緩|弛缓', 0, 'shǐ', 'chí'),
  rule('肉燥', 1, 'sào', 'zào'),
  rule('女巫', 1, 'wū', 'wū'), rule('海參崴|海参崴', 2, 'wēi', 'wǎi'),
  rule('崴腳|崴脚', 0, 'wēi', 'wǎi'), rule('古玩|珍玩', 1, 'wán', 'wán'),
  rule('玩世不恭', 0, 'wán', 'wán'),
  rule('通緝|通缉', 1, 'qì', 'jī'),
  rule('緝麻|缉麻|緝拿歸案|缉拿归案', 0, 'qì', 'jī'),
  rule('戕害', 0, 'qiáng', 'qiāng'), rule('朝鮮|朝鲜', 1, 'xiān', 'xiǎn'),
  rule('一會|一会|一會兒|一会儿', 1, 'huǐ', 'huì'),
  rule('大乘佛教|上乘', 1, 'shèng', 'chéng'), rule('口吃', 1, 'jí', 'chī'),
  rule('車轍|车辙', 1, 'chè', 'zhé'), rule('南轅北轍|南辕北辙', 3, 'chè', 'zhé'),
  rule('包括', 1, 'guā', 'kuò'), rule('括號|括号', 0, 'guā', 'kuò'),
]

const CROSS_STRAIT_RULES: Rule[] = [
  ...PHRASE_RULES.map((entry) => ({ ...entry, scope: 'phrase' as const })),
  ...CHARACTER_RULES.map((entry) => ({ ...entry, scope: 'phrase' as const })),
  ...POLYPHONE_RULES.map((entry) => ({ ...entry, scope: 'phrase' as const })),
]

// Shared readings from the teacher's 2026-10-15 workbook. These guards are
// lexical, not character-wide: 女巫/巫術 and 勝任/勝利 must stay distinct.
// MOE confirms 俄 é (è is obsolete), 模範 mó fàn, 暖和 nuǎn huo:
// https://dict.revised.moe.edu.tw/dictView.jsp?ID=10266
// https://dict.concised.moe.edu.tw/dictView.jsp?ID=3656
// https://dict.concised.moe.edu.tw/dictView.jsp?ID=12986
const SHARED_READING_RULES: RuleSpec[] = [
  rule('俄羅斯|俄罗斯', 0, 'é', 'é'),
  rule('模範|模范', 0, 'mó', 'mó'),
  rule('和平', 0, 'hé', 'hé'),
  rule('附和|應和|应和', 1, 'hè', 'hè'),
  rule('和牌', 0, 'hú', 'hú'),
  rule('暖和', 1, 'huo', 'huo'),
  rule('咋舌', 0, 'zé', 'zé'), rule('咋了', 0, 'zǎ', 'zǎ'),
  rule('依山傍水', 2, 'bàng', 'bàng'),
  rule('勝利|胜利', 0, 'shèng', 'shèng'),
  rule('人質|人质', 1, 'zhì', 'zhì'),
  rule('鬆弛|松弛', 1, 'chí', 'chí'),
  rule('乾燥|干燥', 1, 'zào', 'zào'),
  rule('巫術|巫术', 0, 'wū', 'wū'),
  rule('玩笑|玩耍', 0, 'wán', 'wán'),
  rule('方法', 1, 'fǎ', 'fǎ'), rule('法律', 0, 'fǎ', 'fǎ'),
  rule('搜括', 1, 'guā', 'kuò'),
  rule('乘車|乘车|乘法', 0, 'chéng', 'chéng'),
  rule('吃飯|吃饭', 0, 'chī', 'chī'),
  rule('沒轍|没辙', 1, 'zhé', 'zhé'),
]

export function usesMainlandStandard(accent: MandarinAccent | null) {
  return accent === 'putonghua'
}

export function regionalStandardInstruction(accent: MandarinAccent | null) {
  return usesMainlandStandard(accent)
    ? 'Use the official Mainland China Putonghua dictionary reading of every word, including region-specific initials, finals, tones, neutral tones and polyphonic-word choices. Realise connected-speech tone sandhi naturally: 一 and 不 change before the following tone, a non-final third tone rises before another third tone, and 七 and 八 keep qī and bā. When 和 is a standalone conjunction or preposition meaning “and / with”, pronounce it hé. Do not substitute Taiwan Guoyu readings.'
    : 'Use the official Taiwan Ministry of Education Guoyu dictionary reading of every word, including region-specific initials, finals, tones and polyphonic-word choices. Realise connected-speech tone sandhi naturally: 一、七、八、不 change before the following tone and a non-final third tone rises before another third tone. When 和 is a standalone conjunction or preposition meaning 「and / with」, pronounce it hàn. Do not substitute Mainland Putonghua readings.'
}

function matchingRules(text: string, accent: MandarinAccent | null) {
  const rules = usesMainlandStandard(accent)
    ? CROSS_STRAIT_RULES
    : [
      ...CROSS_STRAIT_RULES,
      ...TAIWAN_COMMON_MISREADING_RULES.map((entry) => ({
        ...entry, mainland: entry.taiwan, scope: 'phrase' as const,
      })),
    ]
  const allRules: Rule[] = [
    ...rules,
    ...SHARED_READING_RULES.map((entry) => ({ ...entry, scope: 'phrase' as const, preserveSpeechText: true })),
  ]
  return allRules.flatMap((entry) => {
    if (entry.scope === 'phrase') {
      return entry.terms.filter((term) => text.includes(term)).map((term) => ({ ...entry, term }))
    }
    const characters = new Set(entry.terms.flatMap((term) => entry.offsets.map((offset) => [...term][offset])))
    return [...characters].filter((character) => text.includes(character)).map((character) => ({
      ...entry, term: character, offsets: [0],
    }))
  })
}

type PronunciationTarget = { reading: string; term: string; width: number }

function pronunciationTargets(text: string, accent: MandarinAccent | null, huayu: boolean) {
  const characters = [...text]
  const targets = new Map<number, PronunciationTarget>()
  const mainland = usesMainlandStandard(accent)
  const { protectedHe } = heContextIndexes(text)
  for (const entry of matchingRules(text, accent)) {
    let from = 0
    while (from < text.length) {
      const found = text.indexOf(entry.term, from)
      if (found < 0) break
      const start = [...text.slice(0, found)].length
      for (const offset of entry.offsets) {
        targets.set(start + offset, { reading: mainland ? entry.mainland : entry.taiwan, term: entry.term, width: [...entry.term].length })
      }
      from = found + entry.term.length
    }
  }
  characters.forEach((character, index) => {
    if (character === '和' && !protectedHe.has(index)) targets.set(index, { reading: mainland ? 'hé' : 'hàn', term: character, width: 1 })
  })
  if (!huayu || mainland) return targets
  // Start with the longest exact match at each position. A shorter lexical
  // item must not displace the context that established a longer item's sound.
  for (let start = 0; start < characters.length; start += 1) {
    for (let width = Math.min(MAX_HUAYU_TERM_LENGTH, characters.length - start); width >= 2; width -= 1) {
      const term = characters.slice(start, start + width).join('')
      const wholeWord = HUAYU_DICTIONARY_READINGS.get(term)
      if (!wholeWord) continue
      wholeWord.split(' ').forEach((reading, offset) => {
        const index = start + offset
        if ((targets.get(index)?.width ?? 0) <= width) targets.set(index, { reading, term, width })
      })
      break
    }
  }
  return targets
}

export function regionalPronunciationInstruction(text: string, accent: MandarinAccent | null, huayu = false) {
  const characters = [...text]
  const details = [...pronunciationTargets(text, accent, huayu)].map(([index, target]) =>
    `In 「${target.term}」, pronounce 「${characters[index]}」 as ${target.reading}.`)
  const standard = huayu && !usesMainlandStandard(accent)
    ? 'Use current teaching readings from the Taiwan Ministry of Education Concised Mandarin Chinese Dictionary. These are citation readings; in connected speech apply natural tone sandhi, including 一、不 and third tones. Keep 一 at its citation tone in ordinals and digit sequences. 七 and 八 ordinarily keep qī and bā. In rapid speech, 一 or 不 between repeated verbs may be light.'
    : regionalStandardInstruction(accent)
  return details.length ? `${standard} Mandatory lexical readings for this text: ${[...new Set(details)].join(' ')}` : standard
}

export function huayuReadAloudInstruction(reference: string, accent: MandarinAccent) {
  return [
    regionalPronunciationInstruction(reference.replace(/\p{Variation_Selector}/gu, ''), accent, true),
    'Use the selected model accent for instructional comparison. Treat regular connected-speech sandhi and accepted lexical variants as valid. Describe an error only with audible evidence from the recording; the reference describes expected readings and is not a transcript of what the learner said.',
  ].join('\n')
}

// Gemini's style prompt is not a phoneme contract. It can repeat the requested
// pinyin in metadata and still fall back to its Mainland lexicon when it sees
// the original polyphonic character. The learner-facing transcript must remain
// untouched, but an unambiguous homophone in the private speech copy makes the
// audible syllable deterministic. Keep this list deliberately small: a
// surrogate is warranted only after the model has demonstrably ignored a
// regional reading, because changing too many characters can flatten phrasing.
const SPEECH_SURROGATES: Record<string, string> = {
  hàn: '漢',
  xìng: '姓',
  fǎ: '髮',
  zhàn: '站',
  zàn: '讚',
}

// 和 is a standalone conjunction in far more sentences than a phrase table can
// enumerate. Protect its common lexical compounds first, then the remaining 和
// can safely follow the selected regional standard.
const NON_CONJUNCTION_HE_TERMS = [
  '和平', '和氣', '和气', '和善', '和睦', '和諧', '和谐', '和解', '和談', '和谈',
  '和約', '和约', '和好', '和尚', '和服', '和風', '和风', '和室', '和食', '和歌',
  '和棋', '和牌', '和聲', '和声', '和弦', '和音', '和麵', '和面', '和稀泥', '攪和', '搅和',
  '暖和', '附和', '應和', '应和', '唱和', '曲高和寡', '共和', '講和', '讲和',
  '媾和', '求和', '議和', '议和', '緩和', '缓和', '調和', '调和', '中和',
  '飽和', '饱和', '柔和', '溫和', '温和', '親和', '亲和', '祥和', '隨和',
  '随和', '不和', '違和', '违和', '和煦', '和藹', '和蔼', '和悅', '和悦',
  '和美', '和順', '和顺', '和樂', '和乐', '和衷共濟', '和衷共济',
  '和顏悅色', '和颜悦色', '和盤托出', '和盘托出', '大和', '和子', '永和',
]

function heContextIndexes(text: string) {
  const protectedHe = new Set<number>()
  const forcedHe = new Set<number>()
  for (const term of NON_CONJUNCTION_HE_TERMS) {
    let from = 0
    while (from <= text.length) {
      const found = text.indexOf(term, from)
      if (found < 0) break
      const start = [...text.slice(0, found)].length
      ;[...term].forEach((character, offset) => {
        if (character === '和') protectedHe.add(start + offset)
      })
      from = found + term.length
    }
  }
  // Place and road names are open-ended proper nouns, so a finite compound
  // list can never cover them. The suffix supplies enough context to protect
  // 得和路、福和路 and future names without protecting a neighbouring 和 used
  // as “and”.
  for (const match of text.matchAll(/[\p{Script=Han}]{1,4}和(?:路|街|巷|大道)/gu)) {
    const start = [...text.slice(0, match.index || 0)].length
    const offset = [...match[0]].map((character, index) => character === '和' ? index : -1)
      .filter((index) => index >= 0).at(-1)
    if (offset !== undefined) {
      protectedHe.add(start + offset)
      forcedHe.add(start + offset)
    }
  }
  for (const term of ['中和', '永和']) {
    let from = 0
    while (from <= text.length) {
      const found = text.indexOf(term, from)
      if (found < 0) break
      forcedHe.add([...text.slice(0, found)].length + 1)
      from = found + term.length
    }
  }
  return { protectedHe, forcedHe }
}

export function regionalSpeechText(text: string, accent: MandarinAccent | null) {
  const characters = [...text]
  const mainland = usesMainlandStandard(accent)
  const { protectedHe, forcedHe } = heContextIndexes(text)
  // The private copy may use a homophone to give the TTS engine a phoneme
  // contract. This never changes the transcript shown to learners.
  forcedHe.forEach((index) => { characters[index] = '河' })

  for (const entry of matchingRules(text, accent)) {
    let from = 0
    while (from <= text.length) {
      const found = text.indexOf(entry.term, from)
      if (found < 0) break
      const start = [...text.slice(0, found)].length
      for (const offset of entry.offsets) {
        const reading = mainland ? entry.mainland : entry.taiwan
        const surrogate = entry.preserveSpeechText ? undefined : SPEECH_SURROGATES[reading]
        if (surrogate) characters[start + offset] = surrogate
      }
      from = found + entry.term.length
    }
  }

  if (!mainland) {
    characters.forEach((character, index) => {
      if (character === '和' && !protectedHe.has(index)) characters[index] = SPEECH_SURROGATES.hàn
    })
  }
  return characters.join('')
}

export function applyRegionalPinyin(text: string, syllables: string[], accent: MandarinAccent | null, huayu = false) {
  const output = [...syllables]
  for (const [index, target] of pronunciationTargets(text, accent, huayu)) output[index] = target.reading
  return applyCharacterSandhi(text, output, accent, huayu)
}

function markedToneOffsets(value: string) {
  const output: Array<{ at: number; tone: number }> = []
  for (let at = 0; at < value.length; at += 1) {
    const marked = MARKED_VOWELS[value[at].toLocaleLowerCase()]
    if (marked) output.push({ at, tone: marked[1] })
  }
  return output
}

function changeMarkedVowel(value: string, at: number, tone: number) {
  const character = value[at]
  const marked = MARKED_VOWELS[character.toLocaleLowerCase()]
  if (!marked) return value
  const replacement = VOWEL_MARKS[marked[0]][tone] || marked[0]
  const cased = character === character.toLocaleUpperCase() ? replacement.toLocaleUpperCase() : replacement
  return `${value.slice(0, at)}${cased}${value.slice(at + 1)}`
}

function applyWordSandhi<T extends { text: string; pinyin: string }>(input: T[], accent: MandarinAccent | null, huayu: boolean): T[] {
  const words = input.map((word) => ({ ...word }))
  const nextTone = (wordIndex: number, after: number) => {
    const own = markedToneOffsets(words[wordIndex].pinyin).find((mark) => mark.at > after)
    if (own) return own.tone
    for (let index = wordIndex + 1; index < words.length; index += 1) {
      if (PHRASE_BREAK.test(words[index].text)) return 5
      const first = markedToneOffsets(words[index].pinyin)[0]
      if (first) return first.tone
    }
    return 5
  }

  for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
    const word = words[wordIndex]
    let searchFrom = 0
    for (let characterIndex = 0; characterIndex < [...word.text].length; characterIndex += 1) {
      const character = [...word.text][characterIndex]
      const candidates = SANDHI_BASES[character]
      if (!candidates) continue
      const lower = word.pinyin.toLocaleLowerCase()
      const found = candidates
        .map((candidate) => ({ candidate, at: lower.indexOf(candidate, searchFrom) }))
        .filter((match) => match.at >= 0)
        .sort((left, right) => left.at - right.at)[0]
      if (!found) continue
      const original = word.pinyin.slice(found.at, found.at + found.candidate.length)
      const previous = [...word.text][characterIndex - 1] ?? [...(words[wordIndex - 1]?.text ?? '')].at(-1)
      const following = [...word.text][characterIndex + 1] ?? [...(words[wordIndex + 1]?.text ?? '')][0]
      const repeatedVerb = (character === '一' || huayu && character === '不') && previous && previous === following
      const wanted = huayu && character === '一' && keepsYi(previous, following) ? 1
        : repeatedVerb ? 5 : sandhiTone(character, nextTone(wordIndex, found.at + found.candidate.length - 1), accent, huayu)
      if (wanted) {
        const replacement = withTone(original, wanted)
        word.pinyin = `${word.pinyin.slice(0, found.at)}${replacement}${word.pinyin.slice(found.at + found.candidate.length)}`
      }
      searchFrom = found.at + found.candidate.length
    }
  }

  // First settle groups within each orthographic word. Across word boundaries,
  // bridge only adjacent one-character words: longer words form their own
  // prosodic group, and flattening 展覽館很好 into one five-syllable chain would
  // be less accurate than preserving the segmentation the language model gave.
  for (const word of words) {
    const marks = markedToneOffsets(word.pinyin)
    for (let index = 0; index < marks.length - 1; index += 1) {
      if (marks[index].tone === 3 && marks[index + 1].tone === 3) {
        word.pinyin = changeMarkedVowel(word.pinyin, marks[index].at, 2)
      }
    }
  }
  for (let index = 0; index < words.length - 1; index += 1) {
    if (PHRASE_BREAK.test(words[index].text) || PHRASE_BREAK.test(words[index + 1].text)) continue
    if ([...words[index].text].length !== 1 || [...words[index + 1].text].length !== 1) continue
    const current = markedToneOffsets(words[index].pinyin)
    const following = markedToneOffsets(words[index + 1].pinyin)
    const last = current[current.length - 1]
    const first = following[0]
    if (last?.tone === 3 && first?.tone === 3) words[index].pinyin = changeMarkedVowel(words[index].pinyin, last.at, 2)
  }
  return words.map((word, index) => word.pinyin === input[index].pinyin ? input[index] : word as T)
}

// 正詞法 output already tells us where a word begins and ends. That makes the
// regional reading of standalone 和 deterministic without guessing from the
// neighbouring characters: 和 is one word when it means and/with, but part of
// 和平、溫和、和尚 or 和麵 in its other senses.
// Try exact syllable alignment. A prefix like fā in fāng or yì at the
// wrong character position must never be edited as though it were a syllable.
function alignPinyin(pinyin: string, count: number): string[] | null {
  const parts = pinyin.normalize('NFC').split(/[\s'’]+/u)
  if (parts.some(part => !part) || parts.length > count) return null
  const memo = new Map<string, string[][]>()
  const split = (partIndex: number, start: number, left: number): string[][] => {
    if (partIndex === parts.length) return left === 0 ? [[]] : []
    if (left <= 0) return []
    const key = `${partIndex}:${start}:${left}`
    const cached = memo.get(key)
    if (cached) return cached
    const part = parts[partIndex]
    const matches: string[][] = []
    for (let end = start + 1; end <= Math.min(part.length, start + 6); end += 1) {
      const candidate = part.slice(start, end)
      if (markedToneOffsets(candidate).length > 1 || !pinyinToBopomofo(candidate)) continue
      // A/o/e starts need an apostrophe in a joined spelling.
      if (start > 0 && /^[aāáǎàoōóǒòeēéěè]/iu.test(candidate)) continue
      const rest = end === part.length ? split(partIndex + 1, 0, left - 1) : split(partIndex, end, left - 1)
      for (const tail of rest) {
        matches.push([candidate, ...tail])
        if (matches.length === 2) break
      }
      if (matches.length === 2) break
    }
    memo.set(key, matches)
    return matches
  }
  const matches = split(0, 0, count)
  return matches.length === 1 ? matches[0] : null
}

function spellPinyin(syllables: string[], original: string) {
  const joined = syllables.map((syllable, index) => index > 0 && /^[aāáǎàoōóǒòeēéěè]/iu.test(syllable)
    ? `'${syllable}` : syllable).join('')
  return /^\p{Lu}/u.test(original) ? joined[0].toUpperCase() + joined.slice(1) : joined
}

export function applyRegionalWordPinyin<T extends { text: string; pinyin: string }>(text: string, words: T[], accent: MandarinAccent | null, applySandhi = true, huayu = false): T[] {
  const targets = pronunciationTargets(text, accent, huayu)
  const { protectedHe } = heContextIndexes(text)
  const mainland = usesMainlandStandard(accent)
  let cursor = 0
  const regional = words.map((word) => {
    const length = [...word.text].length
    const start = cursor
    cursor += length
    if (word.text === '和' && !protectedHe.has(start)) {
      targets.set(start, { reading: mainland ? 'hé' : 'hàn', term: word.text, width: 1 })
    }
    const readings = Array.from({ length }, (_, offset) => targets.get(start + offset)?.reading)
    if (!readings.some(Boolean)) return word
    const original = readings.every(Boolean) ? [] : alignPinyin(word.pinyin, length)
    if (!original) return word
    const pinyin = spellPinyin(readings.map((reading, index) => reading ?? original[index]), word.pinyin)
    return pinyin === word.pinyin ? word : { ...word, pinyin }
  })
  return applySandhi ? applyWordSandhi(regional, accent, huayu) : regional
}

export function regionalPinyinOverrides(text: string, accent: MandarinAccent | null, huayu = false) {
  if (huayu) return new Map([...pronunciationTargets(text, accent, true)].map(([index, target]) => [index, target.reading]))
  const blank = [...text].map(() => '')
  return new Map(applyRegionalPinyin(text, blank, accent)
    .map((reading, at) => [at, reading] as const)
    .filter((entry) => Boolean(entry[1])))
}

// An IVS selects an existing glyph; it cannot invent a missing pronunciation.
// Report missing variants rather than silently displaying the default Taiwan
// glyph for an explicitly requested Mainland reading (e.g. 熟 shú).
export function unavailableRegionalBopomofoReadings(
  text: string,
  accent: MandarinAccent | null,
  readingsBy: ReadonlyMap<number, readonly string[]>,
  huayu = false,
) {
  const characters = [...text]
  return [...regionalPinyinOverrides(text, accent, huayu)].flatMap(([at, pinyin]) => {
    const character = characters[at]
    const candidates = readingsBy.get(character.codePointAt(0) as number) || []
    return candidates.includes(pinyinToBopomofo(pinyin)) ? [] : [{ at, character, pinyin }]
  })
}

const INITIALS: Array<[string, string]> = [
  ['zh', 'ㄓ'], ['ch', 'ㄔ'], ['sh', 'ㄕ'],
  ['b', 'ㄅ'], ['p', 'ㄆ'], ['m', 'ㄇ'], ['f', 'ㄈ'],
  ['d', 'ㄉ'], ['t', 'ㄊ'], ['n', 'ㄋ'], ['l', 'ㄌ'],
  ['g', 'ㄍ'], ['k', 'ㄎ'], ['h', 'ㄏ'],
  ['j', 'ㄐ'], ['q', 'ㄑ'], ['x', 'ㄒ'],
  ['r', 'ㄖ'], ['z', 'ㄗ'], ['c', 'ㄘ'], ['s', 'ㄙ'],
]

const FINALS: Record<string, string> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ',
  i: 'ㄧ', ia: 'ㄧㄚ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iu: 'ㄧㄡ',
  ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ',
  u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ',
  uan: 'ㄨㄢ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ong: 'ㄨㄥ',
  'ü': 'ㄩ', 'üe': 'ㄩㄝ', 'üan': 'ㄩㄢ', 'ün': 'ㄩㄣ',
}

const TONE_MARKS: Record<string, [string, string]> = {
  ā: ['a', ''], á: ['a', 'ˊ'], ǎ: ['a', 'ˇ'], à: ['a', 'ˋ'],
  ē: ['e', ''], é: ['e', 'ˊ'], ě: ['e', 'ˇ'], è: ['e', 'ˋ'],
  ī: ['i', ''], í: ['i', 'ˊ'], ǐ: ['i', 'ˇ'], ì: ['i', 'ˋ'],
  ō: ['o', ''], ó: ['o', 'ˊ'], ǒ: ['o', 'ˇ'], ò: ['o', 'ˋ'],
  ū: ['u', ''], ú: ['u', 'ˊ'], ǔ: ['u', 'ˇ'], ù: ['u', 'ˋ'],
  ǖ: ['ü', ''], ǘ: ['ü', 'ˊ'], ǚ: ['ü', 'ˇ'], ǜ: ['ü', 'ˋ'],
}

// The font's candidate list is Bopomofo, while the shared regional standard is
// written in Hanyu Pinyin. Converting only the mandated reading lets the server
// select the exact glyph instead of hoping the model honours an instruction.
export function pinyinToBopomofo(value: string) {
  let tone = '˙'
  let plain = ''
  for (const character of value.toLowerCase()) {
    const marked = TONE_MARKS[character]
    if (marked) {
      plain += marked[0]
      tone = marked[1]
    } else plain += character === 'v' ? 'ü' : character
  }

  if (plain.startsWith('y')) {
    const rest = plain.slice(1)
    const yFinals: Record<string, string> = {
      i: 'i', a: 'ia', e: 'ie', ai: 'iai', ao: 'iao', ou: 'iu', an: 'ian', in: 'in',
      ang: 'iang', ing: 'ing', ong: 'iong', u: 'ü', ue: 'üe', uan: 'üan', un: 'ün',
    }
    plain = yFinals[rest] || `i${rest}`
  } else if (plain.startsWith('w')) {
    const rest = plain.slice(1)
    const wFinals: Record<string, string> = {
      u: 'u', a: 'ua', o: 'uo', ai: 'uai', ei: 'ui', an: 'uan', en: 'un', ang: 'uang', eng: 'ong',
    }
    plain = wFinals[rest] || `u${rest}`
  }

  const initial = INITIALS.find(([key]) => plain.startsWith(key))
  const initialKey = initial?.[0] || ''
  let final = plain.slice(initialKey.length)
  if (['j', 'q', 'x'].includes(initialKey) && final.startsWith('u')) final = `ü${final.slice(1)}`
  if (['zh', 'ch', 'sh', 'r', 'z', 'c', 's'].includes(initialKey) && final === 'i') final = ''
  const apical = ['zh', 'ch', 'sh', 'r', 'z', 'c', 's'].includes(initialKey) && /^[zcsr]h?i$/u.test(plain)
  const vowel = FINALS[final] || (final === 'iai' ? 'ㄧㄞ' : '')
  if (!vowel && !apical) return ''
  const body = `${initial?.[1] || ''}${vowel}`
  return tone === '˙' ? `${tone}${body}` : `${body}${tone}`
}
