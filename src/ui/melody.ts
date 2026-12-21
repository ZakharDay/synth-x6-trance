// Правка мелодии: токены секвенции (ступень, ^ акцент, ~ глайд, - продлить,
// . пауза) и ноты на пианоролле. Без отрисовки. Функции правки меняют
// переданный массив, поэтому им дают копию.

const TOKEN = /^(-?\d+[#b]?)([\^~]*)$/

// Ступень и пометки ноты; пауза и продление — не ноты
function parseNote(token: string): { row: string; marks: string } {
  const [, row = '', marks = ''] = TOKEN.exec(token) ?? []
  return { row, marks }
}

export type Note = { start: number; length: number; row: string; accent: boolean; slide: boolean }

export function readNotes(tokens: string[]): Note[] {
  const notes: Note[] = []
  let current: Note | null = null

  tokens.forEach((token, i) => {
    if (token === '-') {
      if (current) current.length++
      return
    }
    if (token === '.') {
      current = null
      return
    }
    const { row, marks } = parseNote(token)
    current = { start: i, length: 1, row, accent: marks.includes('^'), slide: marks.includes('~') }
    notes.push(current)
  })

  return notes
}

// Ступень ноты, которая начинается на этом шаге
export function rowAt(tokens: string[], start: number): string {
  return parseNote(tokens[start]!).row
}

// Начало ноты, которая звучит на шаге index, или −1
export function noteStartAt(tokens: string[], index: number): number {
  for (let i = index; i >= 0; i--) {
    if (tokens[i] === '.') return -1
    if (tokens[i] !== '-') return i
  }
  return -1
}

// Хвост ноты после шага last становится паузой
function cutTail(tokens: string[], last: number) {
  for (let i = last + 1; i < tokens.length && tokens[i] === '-'; i++) tokens[i] = '.'
}

export function placeNote(tokens: string[], index: number, row: string) {
  tokens[index] = row
  cutTail(tokens, index)
}

export function removeNote(tokens: string[], start: number) {
  tokens[start] = '.'
  cutTail(tokens, start)
}

// Нота от start тянется до шага end включительно
export function stretchNote(tokens: string[], start: number, end: number) {
  for (let i = start + 1; i <= end; i++) tokens[i] = '-'
  cutTail(tokens, end)
}

export function toggleMark(tokens: string[], start: number, mark: '^' | '~') {
  const { row, marks } = parseNote(tokens[start]!)
  const next = marks.includes(mark) ? marks.replace(mark, '') : marks + mark
  tokens[start] = row + [...next].sort().join('')
}

// Строки пианоролла: все ступени от нижней до верхней по всем вариантам
// с запасом в ступень, плюс встретившиеся краски (1b, 3#)
export function melodyRows(variants: string[][], transpose: boolean): string[] {
  const rows = new Set<string>()
  let low = Infinity
  let high = -Infinity

  variants.forEach((tokens) => {
    readNotes(tokens).forEach(({ row }) => {
      rows.add(row)
      const degree = parseInt(row, 10)
      low = Math.min(low, degree)
      high = Math.max(high, degree)
    })
  })

  if (low === Infinity) {
    low = 0
    high = 7
  }

  const from = transpose ? Math.max(0, low - 1) : low - 1
  for (let degree = from; degree <= high + 1; degree++) rows.add(String(degree))

  const pitch = (row: string) => parseInt(row, 10) + (row.endsWith('#') ? 0.5 : row.endsWith('b') ? -0.5 : 0)
  return [...rows].sort((a, b) => pitch(b) - pitch(a))
}
