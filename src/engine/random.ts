// Детерминированная случайность: одна и та же сущность с одним seed
// проживает одну и ту же ночь. Это важно для отладки и сравнения патчей.

// Хэш строки в 32-битное число (FNV-1a)
function hashString(string: string): number {
  let hash = 0x811c9dc5

  for (let i = 0; i < string.length; i++) {
    hash ^= string.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

// Перемешивание целого числа (финализатор murmur3)
function mix(value: number): number {
  let h = value >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

// Генератор mulberry32: возвращает функцию, выдающую числа 0…1
function createRandom(seed: number): () => number {
  let state = seed >>> 0

  return function random() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Случайное число 0…1 как чистая функция от (seed, индекс):
// не требует состояния, поэтому годится для значения в любой момент времени
function hash01(seed: number, index: number): number {
  return mix(seed ^ mix(index + 0x9e3779b9)) / 4294967296
}

function seedFor(seed: number, name: string): number {
  return mix((seed >>> 0) ^ hashString(name))
}

export { hashString, createRandom, hash01, seedFor }
