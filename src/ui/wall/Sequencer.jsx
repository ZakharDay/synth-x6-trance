import React, { Component } from 'react'

import { voiceTypes } from '../../types/voices/index.js'
import { t } from '../labels.ts'

// Плитка секвенсора голоса: шаги текущей секвенции, курсор играющего шага,
// правка кликом и копирование текста секвенций.
//
// Бас: вкладки — секвенции по фазам; строки — сдвиг ноты от корня аккорда
// в полутонах. Клик ставит ноту этой высоты, повторный клик убирает её.
// Ударные и арпеджио: строки — сила удара: X сильный, x обычный, o тихий;
// у арпеджио ниже — режим. Хэты: вкладки по дорожкам (закрытые, открытые).
// Пэд: одна строка аккорда — клик ставит аккорд, протяжка держит его.
// Лид и acid: вкладки — варианты мелодии; строки — ступени (у лида —
// имена нот). Клик по пустой клетке ставит ноту, протяжка вправо задаёт
// длину, клик по началу ноты убирает её, клик по хвосту укорачивает.
// Инструменты «акцент» и «глайд» переключают ^ и ~ у ноты.
// Открыта играющая вкладка; клик по вкладке или любая правка закрепляет
// её, клик по закреплённой вкладке снова включает слежение.
//
// Правки живут до перезагрузки. «копировать» кладёт в буфер текст всех
// редактируемых секвенций в записи патча — его можно перенести в патч.

// Строки высоты, если ни патч, ни описание типа их не задают: октава,
// квинта, корень и все высоты, что встречаются в секвенции
const DEFAULT_ROWS = [12, 7, 0]
const VELOCITY_ROWS = [
  { label: 'X', velocity: 1 },
  { label: 'x', velocity: 0.75 },
  { label: 'o', velocity: 0.45 }
]
// Инструменты правки мелодии; подписи — sequencer.note / accent / slide
const TOOLS = ['note', 'accent', 'slide']
const TOKEN = /^(-?\d+[#b]?)([\^~]*)$/

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Нет доступа к буферу — копируем через скрытое поле
    const area = document.createElement('textarea')
    area.value = text
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

// Мелодия: токены → ноты { start, length, row, accent, slide }
function readNotes(tokens) {
  const notes = []
  let current = null

  tokens.forEach((token, i) => {
    if (token === '-') {
      if (current) current.length++
      return
    }
    if (token === '.') {
      current = null
      return
    }
    const [, row, marks] = TOKEN.exec(token)
    current = { start: i, length: 1, row, accent: marks.includes('^'), slide: marks.includes('~') }
    notes.push(current)
  })

  return notes
}

// Начало ноты, которая звучит на шаге index, или −1
function noteStartAt(tokens, index) {
  for (let i = index; i >= 0; i--) {
    if (tokens[i] === '.') return -1
    if (tokens[i] !== '-') return i
  }
  return -1
}

// Хвост ноты после шага last становится паузой
function cutTail(tokens, last) {
  for (let i = last + 1; i < tokens.length && tokens[i] === '-'; i++) tokens[i] = '.'
}

function placeNote(tokens, index, row) {
  tokens[index] = row
  cutTail(tokens, index)
}

function removeNote(tokens, start) {
  tokens[start] = '.'
  cutTail(tokens, start)
}

// Нота от start тянется до шага end включительно
function stretchNote(tokens, start, end) {
  for (let i = start + 1; i <= end; i++) tokens[i] = '-'
  cutTail(tokens, end)
}

function toggleMark(tokens, start, mark) {
  const [, row, marks] = TOKEN.exec(tokens[start])
  const next = marks.includes(mark) ? marks.replace(mark, '') : marks + mark
  tokens[start] = row + [...next].sort().join('')
}

export default class SequencerTile extends Component {
  constructor(props) {
    super(props)

    const { engine, voice } = props
    this.sequences = engine.sequencer.sequences.filter((s) => s.voice === voice)

    // Строки высоты (бас): из патча (voices.<id>.ui.rows) или описания типа
    const voiceSpec = engine.patch.voices[voice]
    this.pitchRows = voiceSpec?.ui?.rows ?? voiceTypes[voiceSpec?.type]?.ui?.rows ?? DEFAULT_ROWS

    // Вкладки: у мелодии — варианты, у остальных — секвенции по фазам
    this.views = []
    this.sequences.forEach((sequence) => {
      if (sequence.kind === 'melodic') {
        sequence.variantLabels.forEach((own, variant) => {
          const label = own ?? t('sequencer.variant', { n: variant + 1 })
          this.views.push({ key: `${sequence.id}#${variant}`, sequence, variant, label })
        })
      } else {
        const lane = sequence.lane ? `${t(`lanes.${sequence.lane}`)} · ` : ''
        this.views.push({ key: sequence.id, sequence, variant: null, label: lane + sequence.title })
      }
    })

    // Единый масштаб: ширина сетки — самая длинная вкладка, у коротких
    // вкладок справа пустое место, клетка всегда одного размера
    this.scale = Math.max(1, ...this.views.map((view) => this.lengthOf(view)))

    this.rows = {}
    this.sequences.filter((s) => s.kind === 'melodic').forEach((s) => (this.rows[s.id] = this.melodicRows(s)))

    this.state = {
      // Какая вкладка открыта: закреплённая кликом или играющая
      pinned: null,
      shown: this.views[0]?.key ?? null,
      tool: 'note',
      copied: false,
      version: 0
    }

    this.playhead = React.createRef()
    this.tabs = React.createRef()
    this.modes = React.createRef()
    this.playing = null
    this.drag = null
  }

  componentDidMount() {
    window.addEventListener('pointerup', this.handlePointerUp)
  }

  componentWillUnmount() {
    clearTimeout(this.copiedTimer)
    window.removeEventListener('pointerup', this.handlePointerUp)
  }

  // Строки мелодии: все ступени от нижней до верхней по всем вариантам
  // с запасом в ступень, плюс встретившиеся краски (1b, 3#)
  melodicRows(sequence) {
    const rows = new Set()
    let low = Infinity
    let high = -Infinity

    sequence.pattern.sources.forEach((tokens) => {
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

    const from = sequence.transpose ? Math.max(0, low - 1) : low - 1
    for (let degree = from; degree <= high + 1; degree++) rows.add(String(degree))

    const pitch = (row) => parseInt(row, 10) + (row.endsWith('#') ? 0.5 : row.endsWith('b') ? -0.5 : 0)
    return [...rows].sort((a, b) => pitch(b) - pitch(a))
  }

  playingView(step) {
    if (!step) return null

    for (const view of this.views) {
      const { sequence, variant } = view
      if (sequence.groove !== step.groove || !sequence.phases.includes(step.phaseId)) continue
      if (variant === null) return { view, position: step.step % sequence.pattern.length }

      const lane = step.lanes?.[sequence.laneKey]
      if (lane && lane.variant === variant) return { view, position: lane.position }
    }

    return null
  }

  // Вызывается из цикла кадров стены: состояние секвенсера в слышимый момент
  tick(step) {
    const playing = this.playingView(step)
    const playingKey = playing?.view.key ?? null

    if (playingKey !== this.playing) {
      this.playing = playingKey
      this.tabs.current?.querySelectorAll('[data-view]').forEach((tab) => {
        tab.classList.toggle('is-playing', tab.dataset.view === playingKey)
      })
      if (!this.state.pinned && playingKey && playingKey !== this.state.shown && !this.drag) {
        this.setState({ shown: playingKey })
      }
    }

    const shown = this.views.find((view) => view.key === this.state.shown)
    const head = this.playhead.current

    if (head && shown) {
      const visible = playingKey === shown.key
      head.style.opacity = visible ? 1 : 0
      if (visible) head.style.left = `${(playing.position / this.scale) * 100}%`
    }

    if (this.modes.current) {
      const mode = playingKey && playingKey === shown?.key ? step.arpMode : null
      this.modes.current.querySelectorAll('[data-mode]').forEach((button) => {
        button.classList.toggle('is-sounding', button.dataset.mode === mode)
      })
    }
  }

  lengthOf(view) {
    const { pattern } = view.sequence
    return view.variant === null ? pattern.length : pattern.lengths[view.variant]
  }

  // После правки открытая вкладка закрепляется — иначе она уехала бы
  // за играющей секвенцией прямо во время работы
  refresh() {
    this.setState(({ version, pinned, shown }) => ({ version: version + 1, pinned: pinned ?? shown }))
  }

  handleTab = (key) => {
    // Клик по закреплённой вкладке снова включает слежение за играющей
    if (this.state.pinned === key) this.setState({ pinned: null, shown: this.playing ?? key })
    else this.setState({ pinned: key, shown: key })
  }

  // Бас и арпеджио: клик по клетке
  handleCell = (sequence, index, row) => {
    const { engine } = this.props
    const { pattern } = sequence
    const velocity = pattern.velocities[index]

    if (!sequence.pitched) {
      engine.sequencer.setStep(sequence.id, index, { velocity: velocity === row.velocity ? 0 : row.velocity })
    } else {
      const note = pattern.notes[index] ?? 0
      if (velocity && note === row) engine.sequencer.setStep(sequence.id, index, { velocity: 0 })
      else engine.sequencer.setStep(sequence.id, index, { velocity: velocity || 0.75, note: row })
    }

    this.refresh()
  }

  // Мелодия: нажатие на клетку
  handleMelodicDown = (e, view, index, row) => {
    e.preventDefault()
    const tokens = [...this.tokensOf(view)]
    const start = noteStartAt(tokens, index)
    const ownNote = start >= 0 && TOKEN.exec(tokens[start])[1] === row

    if (this.state.tool !== 'note') {
      if (!ownNote) return
      toggleMark(tokens, start, this.state.tool === 'accent' ? '^' : '~')
      this.commit(view, tokens)
      return
    }

    let anchor = index
    let removeOnUp = false

    if (ownNote && index === start) {
      // Клик по началу ноты убирает её, протяжка меняет длину
      anchor = start
      removeOnUp = true
    } else if (ownNote) {
      // Клик по хвосту укорачивает ноту до этого шага
      anchor = start
      stretchNote(tokens, start, index)
    } else {
      placeNote(tokens, index, row)
    }

    this.drag = { view, anchor, base: tokens, removeOnUp, moved: false }
    this.commit(view, tokens)
  }

  handleMelodicEnter = (view, index) => {
    const drag = this.drag
    if (!drag || drag.view.key !== view.key || index < drag.anchor) return

    drag.moved = true
    const tokens = [...drag.base]
    stretchNote(tokens, drag.anchor, index)
    this.commit(view, tokens)
  }

  handlePointerUp = () => {
    const drag = this.drag
    if (!drag) return
    this.drag = null

    if (drag.removeOnUp && !drag.moved) {
      const tokens = [...drag.base]
      removeNote(tokens, drag.anchor)
      this.commit(drag.view, tokens)
    }
  }

  // Токены вкладки для правки: мелодия как есть, аккорд — x как нота «0»
  tokensOf(view) {
    const { sequence, variant } = view
    if (sequence.kind === 'chord') return sequence.pattern.source.map((char) => (char === 'x' ? '0' : char))
    return sequence.pattern.sources[variant]
  }

  commit(view, tokens) {
    const { sequencer } = this.props.engine
    if (view.sequence.kind === 'chord') {
      sequencer.setChordSteps(view.sequence.id, tokens.map((token) => (/^\d/.test(token) ? 'x' : token)))
    } else {
      sequencer.setVariantTokens(view.sequence.id, view.variant, tokens)
    }
    this.refresh()
  }

  handleMode = (sequence, mode) => {
    this.props.engine.sequencer.setArpMode(sequence.id, mode)
    this.refresh()
  }

  handleReset = (sequence) => {
    this.props.engine.sequencer.resetSequence(sequence.id)
    this.refresh()
  }

  handleCopy = async () => {
    const ok = await copyText(this.props.engine.sequencer.exportSequences())
    this.setState({ copied: ok ? t('sequencer.copied') : t('sequencer.copyFailed') })
    clearTimeout(this.copiedTimer)
    this.copiedTimer = setTimeout(() => this.setState({ copied: false }), 1600)
  }

  renderStepGrid(sequence) {
    const { pattern } = sequence
    const isArp = !sequence.pitched
    const base = this.pitchRows
    const extra = isArp ? [] : Object.values(pattern.notes).filter((n) => !base.includes(n))
    const rows = isArp ? VELOCITY_ROWS : [...new Set([...base, ...extra])].sort((a, b) => b - a)
    const length = pattern.length

    return this.renderBody(
      rows.map((row) => (isArp ? row.label : row)),
      length,
      rows.flatMap((row, r) =>
        Array.from({ length }, (_, i) => {
          const velocity = pattern.velocities[i]
          const on = isArp ? velocity === row.velocity : velocity > 0 && (pattern.notes[i] ?? 0) === row

          return (
            <div
              key={`${r}:${i}`}
              className={this.cellClass(i, { 'is-on': on, 'is-accent': on && velocity >= 1 })}
              style={{ gridRow: r + 1, gridColumn: i + 1 }}
              onClick={() => this.handleCell(sequence, i, row)}
            />
          )
        })
      )
    )
  }

  renderMelodicGrid(view) {
    const { sequence } = view
    const chord = sequence.kind === 'chord'
    const tokens = this.tokensOf(view)
    const rows = chord ? ['0'] : this.rows[sequence.id]
    const length = tokens.length
    const notes = readNotes(tokens)

    // Что в каждой клетке: начало ноты, хвост, пусто
    const cells = new Map()
    notes.forEach((note) => {
      for (let i = 0; i < note.length; i++) cells.set(`${note.row}:${note.start + i}`, { note, head: i === 0 })
    })

    const labels = chord ? [t('sequencer.chordRow')] : rows.map((row) => sequence.noteName(row) ?? row)

    return this.renderBody(
      labels,
      length,
      rows.flatMap((row, r) =>
        Array.from({ length }, (_, i) => {
          const cell = cells.get(`${row}:${i}`)
          const note = cell?.note
          const last = note && i === note.start + note.length - 1

          return (
            <div
              key={`${r}:${i}`}
              className={this.cellClass(i, {
                'is-on': Boolean(cell?.head),
                'is-tie': Boolean(cell && !cell.head),
                'is-accent': Boolean(note?.accent),
                'is-slide': Boolean(note?.slide && last)
              })}
              style={{ gridRow: r + 1, gridColumn: i + 1 }}
              onPointerDown={(e) => this.handleMelodicDown(e, view, i, row)}
              onPointerEnter={() => this.handleMelodicEnter(view, i)}
            />
          )
        })
      ),
      true
    )
  }

  cellClass(i, flags) {
    return [
      'Seq__cell',
      i % 4 === 0 ? 'is-beat' : '',
      i % 16 === 0 && i > 0 ? 'is-bar' : '',
      ...Object.entries(flags).map(([name, on]) => (on ? name : ''))
    ]
      .filter(Boolean)
      .join(' ')
  }

  renderBody(labels, length, cells, wide = false) {
    return (
      <div className="Seq__body">
        <div className={`Seq__labels ${wide ? 'Seq__labels--wide' : ''}`}>
          {labels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div
          className="Seq__grid"
          style={{ gridTemplateColumns: `repeat(${this.scale}, 1fr)`, gridTemplateRows: `repeat(${labels.length}, 1fr)` }}
        >
          {cells}
          {length < this.scale && (
            <div className="Seq__rest" style={{ gridColumn: `${length + 1} / ${this.scale + 1}`, gridRow: `1 / ${labels.length + 1}` }}>
              <span>{t('sequencer.end', { size: length / 16 >= 1 ? t('wall.bars', { bars: length / 16 }) : `${length}/16` })}</span>
            </div>
          )}
          <div className="Seq__playhead" ref={this.playhead} style={{ width: `${100 / this.scale}%` }} />
        </div>
      </div>
    )
  }

  renderModes(sequence) {
    const current = sequence.pattern.modeOverride ?? null
    const modes = [null, ...sequence.modes]

    return (
      <div className="Seq__modes" ref={this.modes}>
        {modes.map((mode) => (
          <button
            type="button"
            key={mode ?? 'auto'}
            data-mode={mode ?? ''}
            className={`Seq__mode ${current === mode ? 'is-selected' : ''}`}
            onClick={() => this.handleMode(sequence, mode)}
          >
            {mode ? t(`arpModes.${mode}`) : t('arpModes.auto', { select: sequence.pattern.select ?? '—' })}
          </button>
        ))}
      </div>
    )
  }

  renderMeta(view) {
    const length = this.lengthOf(view)
    const bars = length / 16
    const size = bars >= 1 ? t('wall.bars', { bars }) : `${length}/16`
    const { sequence } = view

    if (sequence.kind !== 'melodic') return t('sequencer.meta', { size, groove: sequence.groove })

    const { pattern } = sequence
    const order = pattern.cycle
      ? t('sequencer.inOrder', { order: pattern.cycle.map((i) => i + 1).join('→') })
      : pattern.select
        ? t('sequencer.selectedBy', { select: pattern.select })
        : ''
    return t('sequencer.melodicMeta', { size, sections: sequence.title, order })
  }

  render() {
    const { engine, spec } = this.props
    const { shown, pinned, copied, tool } = this.state
    const view = this.views.find((v) => v.key === shown)

    if (!view) {
      return (
        <div className="Tile__head">
          <span className="Tile__name">{t('sequencer.title', { name: spec?.name })}</span>
          <span className="Tile__meta">{t('sequencer.empty')}</span>
        </div>
      )
    }

    const { sequence } = view
    const melodic = sequence.kind === 'melodic'
    const rolled = melodic || sequence.kind === 'chord'
    const edited = engine.sequencer.isEdited(sequence.id)

    return (
      <>
        <div className="Seq__head">
          <span className="Tile__name">{t('sequencer.title', { name: spec?.name })}</span>
          <span className="Tile__meta">{this.renderMeta(view)}</span>
          <div className="Seq__tabs" ref={this.tabs}>
            {this.views.map((v) => (
              <button
                type="button"
                key={v.key}
                data-view={v.key}
                className={[
                  'Seq__tab',
                  v.key === shown ? 'is-shown' : '',
                  v.key === pinned ? 'is-pinned' : '',
                  v.key === this.playing ? 'is-playing' : '',
                  v.variant === null && engine.sequencer.isEdited(v.sequence.id) ? 'is-edited' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={v.key === pinned ? t('sequencer.pinned') : t('sequencer.pin')}
                onClick={() => this.handleTab(v.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="Seq__actions">
            {melodic &&
              TOOLS.map((id) => (
                <button
                  type="button"
                  key={id}
                  className={`Seq__tool ${tool === id ? 'is-selected' : ''}`}
                  onClick={() => this.setState({ tool: id })}
                >
                  {t(`sequencer.${id}`)}
                </button>
              ))}
            {edited && (
              <button type="button" className="Seq__action" onClick={() => this.handleReset(sequence)}>
                {t('sequencer.reset')}
              </button>
            )}
            <button type="button" className="Seq__action" onClick={this.handleCopy}>
              {copied || t('sequencer.copy')}
            </button>
            {this.props.onClose && (
              <button type="button" className="Seq__action" title={t('sequencer.close')} onClick={this.props.onClose}>
                ×
              </button>
            )}
          </div>
        </div>
        {rolled ? this.renderMelodicGrid(view) : this.renderStepGrid(sequence)}
        {sequence.pattern.kind === 'arp' && this.renderModes(sequence)}
      </>
    )
  }
}
