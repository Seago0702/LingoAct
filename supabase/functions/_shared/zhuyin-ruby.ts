export const ZHUYIN_RUBY_SCHEME = 'zhuyin-ruby'

export function isBopomofoReading(reading: unknown): reading is string {
  return typeof reading === 'string' && /^˙?[\p{Script=Bopomofo}]+[ˊˇˋ˙]?$/u.test(reading)
}

// The array is tied to the unmarked text in Unicode code points. It is safe
// to render even on devices that do not have the packaged IVS font.
export function parseZhuyinRuby(annotation: string, text: string): string[] | null {
  if (!annotation.startsWith('{')) return null
  try {
    const parsed = JSON.parse(annotation)
    const characters = [...text]
    if (parsed?.scheme !== ZHUYIN_RUBY_SCHEME || !Array.isArray(parsed.readings) || parsed.readings.length !== characters.length) return null
    return parsed.readings.every((reading: unknown, index: number) =>
      reading === '' || /\p{Script=Han}/u.test(characters[index]) && isBopomofoReading(reading))
      ? parsed.readings : null
  } catch {
    return null
  }
}
