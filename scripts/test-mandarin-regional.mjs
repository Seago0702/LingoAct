import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyRegionalPinyin, applyRegionalWordPinyin, pinyinToBopomofo,
  regionalPronunciationInstruction, regionalSpeechText,
  unavailableRegionalBopomofoReadings,
} from '../supabase/functions/_shared/mandarin-pronunciation.ts'
import { buildVoicePlan } from '../supabase/functions/_shared/listening.ts'

const accents = ['standard_guoyu', 'taiwanese', 'putonghua']
const word = (text, pinyin, accent) => applyRegionalWordPinyin(text, [{ text, pinyin }], accent)[0].pinyin

test('workbook additions use current teaching dictionary readings in pinyin, Bopomofo and voice instructions', () => {
  for (const accent of accents) {
    const familiar = accent === 'putonghua' ? 'shú' : 'shóu'
    assert.equal(word('熟悉', 'shúxī', accent), familiar + 'xī')
    assert.equal(word('熟悉', 'shóuxī', accent), familiar + 'xī')
    for (const [text, wrong, expected] of [
      ['俄羅斯', 'èluósī', 'éluósī'], ['俄罗斯', 'Èluósī', 'Éluósī'],
      ['模範', 'múfàn', 'mófàn'], ['模范', 'Múfàn', 'Mófàn'],
      ['暖和', 'nuǎnhé', 'nuǎnhuo'], ['和牌', 'hépái', 'húpái'],
    ]) assert.equal(word(text, wrong, accent), expected, `${accent}: ${text}`)
    const instruction = regionalPronunciationInstruction('熟悉模範俄羅斯暖和和牌', accent)
    for (const value of [familiar, 'mó', 'é', 'huo', 'hú']) assert.ok(instruction.includes(`as ${value}.`), value)
    assert.ok(!instruction.includes('as è.'))
    const voice = buildVoicePlan('passage', 'zh-tw', accent, [], [], '熟悉模範俄羅斯').instruction
    assert.ok(voice.includes(`as ${familiar}.`))
  }
  assert.equal(pinyinToBopomofo('shóu'), 'ㄕㄡˊ')
  assert.equal(pinyinToBopomofo('shú'), 'ㄕㄨˊ')
  assert.equal(pinyinToBopomofo('é'), 'ㄜˊ')
  assert.equal(pinyinToBopomofo('mó'), 'ㄇㄛˊ')
  assert.equal(pinyinToBopomofo('huo'), '˙ㄏㄨㄛ')
})

test('a Taiwan-only font cannot silently show shóu for Mainland shú', () => {
  const readings = new Map([['熟'.codePointAt(0), ['ㄕㄡˊ']]])
  for (const accent of ['standard_guoyu', 'taiwanese']) {
    assert.deepEqual(unavailableRegionalBopomofoReadings('熟悉', accent, readings), [])
  }
  assert.deepEqual(unavailableRegionalBopomofoReadings('熟悉', 'putonghua', readings), [{ at: 0, character: '熟', pinyin: 'shú' }])
  readings.set('熟'.codePointAt(0), ['ㄕㄡˊ', 'ㄕㄨˊ'])
  assert.deepEqual(unavailableRegionalBopomofoReadings('熟悉', 'putonghua', readings), [])
})

test('shared readings stay phrase-scoped and do not erase genuine regional contrasts', () => {
  for (const accent of accents) {
    const taiwan = accent !== 'putonghua'
    for (const [contrast, same, offset, tw, cn, common] of [
      ['勝任', '勝利', 0, 'shēng', 'shèng', 'shèng'],
      ['品質', '人質', 1, 'zhí', 'zhì', 'zhì'],
      ['弛緩', '鬆弛', 0, 'shǐ', 'chí', 'chí'],
      ['女巫', '巫術', 1, 'wū', 'wū', 'wū'],
      ['古玩', '玩笑', 1, 'wán', 'wán', 'wán'],
      ['車轍', '沒轍', 1, 'chè', 'zhé', 'zhé'],
    ]) {
      assert.equal(applyRegionalPinyin(contrast, ['', ''], accent)[offset], taiwan ? tw : cn)
      const instruction = regionalPronunciationInstruction(same, accent)
      assert.ok(instruction.includes(`as ${common}.`), same)
    }
    assert.deepEqual(applyRegionalPinyin('熟練', ['shú', 'liàn'], accent), ['shú', 'liàn'])
    const source = '方法法律模範俄羅斯暖和和牌'
    assert.equal(regionalSpeechText(source, accent), source, 'Shared guards must not introduce speech homophones')
  }
})

test('split compounds containing 和 preserve neutral and lexical readings while conjunctions retain their accent', () => {
  const text = '我和你和牌暖和附和和平'
  const input = [...text].map(text => ({ text, pinyin: text === '和' ? 'hé' : '' }))
  for (const accent of accents) {
    const words = applyRegionalWordPinyin(text, input, accent)
    assert.deepEqual(words.filter(w => w.text === '和').map(w => w.pinyin), [
      accent === 'putonghua' ? 'hé' : 'hàn', 'hú', 'huo', 'hè', 'hé',
    ])
    const chars = applyRegionalPinyin(text, [...text].map(() => ''), accent)
    assert.deepEqual(chars.filter((_, index) => [...text][index] === '和'), words.filter(w => w.text === '和').map(w => w.pinyin))
  }
})

test('Huayu uses verified lexical readings and rules scoped to the matching character positions', () => {
  const text = '方法、法律、依山傍水、女巫、液態、穴道。'
  const words = [
    { text: '方法', pinyin: 'Fāngfà' }, { text: '、', pinyin: '' },
    { text: '法律', pinyin: 'fàlǜ' }, { text: '、', pinyin: '' },
    { text: '依山傍水', pinyin: 'yīshānbāngshuǐ' }, { text: '、', pinyin: '' },
    { text: '女巫', pinyin: 'nǚwú' }, { text: '、', pinyin: '' },
    { text: '液態', pinyin: 'yìtài' }, { text: '、', pinyin: '' },
    { text: '穴道', pinyin: 'xuèdào' }, { text: '。', pinyin: '' },
  ]
  assert.deepEqual(applyRegionalWordPinyin(text, words, 'standard_guoyu', false, true)
    .filter(item => item.pinyin).map(item => item.pinyin), ['Fāngfǎ', 'fǎlǜ', 'yīshānbàngshuǐ', 'nǚwū', 'yètài', 'xuédào'])
  const audited = '銀行、旅行、著急、髮型、除夕'
  const pinyin = applyRegionalPinyin(audited, [...audited].map(() => ''), 'standard_guoyu', true)
  assert.deepEqual(pinyin.filter(Boolean), ['yín', 'háng', 'lǚ', 'xíng', 'zhāo', 'jí', 'fǎ', 'xíng', 'chú', 'xì'])
  assert.equal(pinyinToBopomofo(pinyin[1]), 'ㄏㄤˊ')
  assert.equal(pinyinToBopomofo(pinyin[4]), 'ㄒㄧㄥˊ')
  assert.ok(regionalPronunciationInstruction(audited, 'standard_guoyu', true).includes('In 「除夕」, pronounce 「夕」 as xì.'))
  assert.ok(!regionalPronunciationInstruction(audited, 'putonghua', true).includes('In 「除夕」'))
  assert.ok(!regionalPronunciationInstruction(audited, 'standard_guoyu').includes('In 「除夕」'))
})

test('Huayu preserves ordinal and digit readings, with modern 七 and 八 and connected 不', () => {
  const text = '第一，一二三，七歲，八歲，去不去。'
  const readings = ['dì','yī','','yī','èr','sān','','qī','suì','','bā','suì','','qù','bù','qù','']
  assert.deepEqual(applyRegionalPinyin(text, readings, 'standard_guoyu', true), [
    'dì','yī','','yī','èr','sān','','qī','suì','','bā','suì','','qù','bu','qù','',
  ])
})

test('Huayu listening and assessment receive the same lexical reading without changing the transcript', async () => {
  const { buildVoicePlan, contentHash } = await import('../supabase/functions/_shared/listening.ts')
  const { huayuReadAloudInstruction } = await import('../supabase/functions/_shared/mandarin-pronunciation.ts')
  const { huayuGrammarUsage } = await import('../supabase/functions/_shared/huayu-context-rules.ts')
  const source = '銀行依山傍水。'
  const plan = buildVoicePlan('passage', 'zh-tw', 'standard_guoyu', [], [], source, undefined, true)
  assert.equal(plan.speechText, source)
  for (const line of ['In 「銀行」, pronounce 「行」 as háng.', 'In 「依山傍水」, pronounce 「傍」 as bàng.']) {
    assert.ok(plan.instruction.includes(line))
    assert.ok(huayuReadAloudInstruction(source, 'standard_guoyu').includes(line))
  }
  const args = [source, 'zh-tw', 'standard_guoyu', 'passage', [], [], undefined]
  assert.notEqual(await contentHash(...args, true), await contentHash(...args, false))
  assert.match(huayuGrammarUsage('只有......才......'), /不可缺少/)
  assert.equal(huayuGrammarUsage('English: present perfect'), '')
})

test('font-independent Bopomofo is validated against the original Han text', async () => {
  const { parseZhuyinRuby, ZHUYIN_RUBY_SCHEME } = await import('../supabase/functions/_shared/zhuyin-ruby.ts')
  const readings = ['ㄒㄩㄝˊ', 'ㄉㄠˋ', '']
  const encode = (value) => JSON.stringify({ scheme: ZHUYIN_RUBY_SCHEME, readings: value })
  assert.deepEqual(parseZhuyinRuby(encode(readings), '穴道。'), readings)
  assert.deepEqual(parseZhuyinRuby(encode(['ㄒㄩㄝˊ', '˙ㄉㄜ']), '穴的'), ['ㄒㄩㄝˊ', '˙ㄉㄜ'])
  assert.equal(parseZhuyinRuby(encode(readings), '穴道'), null)
  assert.equal(parseZhuyinRuby(encode(readings), '穴a。'), null)
  assert.equal(parseZhuyinRuby(encode(['xué', 'ㄉㄠˋ', '']), '穴道。'), null)
})
