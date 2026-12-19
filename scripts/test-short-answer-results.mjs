import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('AI short answers are visible in the teacher review while grading is pending', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CustomQuizResult, QuizAnswerEditor } = await vite.ssrLoadModule('/src/components/CustomQuizResult.tsx')
    const { PresenterLocaleContext } = await vite.ssrLoadModule('/src/lib/presenterI18n.ts')
    const text = '我會帶雨傘，因為今天可能下雨。'
    const studentName = '測試學生小林'
    const reference = '僅供教師查閱的參考答案'
    const render = ({ itemType = 'short_answer', status = 'grading', withSubmission = true, anonymousEnabled = true } = {}) =>
      renderToStaticMarkup(createElement(PresenterLocaleContext.Provider, { value: 'zh-TW' },
        createElement(QuizAnswerEditor, {
          anonymousEnabled,
          showAnswers: false,
          writing: false,
          draftAnswers: {},
          results: {
            items: [{ id: 'q1', type: itemType, prompt_text: '你今天會帶什麼？', points: 5, options: [] }],
            attempts: withSubmission ? [{ id: 'attempt', status, participant_name: studentName }] : [],
            answers: withSubmission ? [{ attempt_id: 'attempt', item_id: 'q1', answer_text: text, score: status === 'graded' ? 5 : null }] : [],
            keys: [{ item_id: 'q1', accepted_answers: [reference] }],
          },
        })))

    const pending = render()
    assert.match(pending, /<details open=""><summary>[^<]*1[^<]*<\/summary>/)
    assert.ok(pending.includes(text))
    assert.ok(!pending.includes(studentName))
    assert.ok(!pending.includes(reference))
    assert.ok(render({ anonymousEnabled: false }).includes(studentName))
    assert.match(render({ status: 'graded' }), /<details open="">/)
    assert.doesNotMatch(render({ withSubmission: false }), /<details open="">/)
    const previousQuiz = renderToStaticMarkup(createElement(CustomQuizResult, {
      question: { id: 'current-question' },
      results: { quiz: { question_id: 'previous-question', title: text } },
    }))
    assert.match(previousQuiz, /正在載入自訂測驗/)
    assert.ok(!previousQuiz.includes(text))
    assert.doesNotMatch(render({ itemType: 'fill_blank' }), /<details open="">/)
  } finally {
    await vite.close()
  }
})
