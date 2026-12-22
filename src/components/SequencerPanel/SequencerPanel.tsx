import { Component, createRef } from 'react'

import type { ArpSequence, MelodicSequence, Sequence, StepState } from '../../engine/sequencer.ts'
import type { ArpMode } from '../../schema/grooves.ts'
import type { VoiceSpec } from '../../schema/sound.ts'
import { voiceTypes } from '../../types/voices/index.ts'
import { copyText } from '../../ui/clipboard.ts'
import { t } from '../../ui/labels.ts'
import { melodyRows } from '../../ui/melody.ts'
import { classes, type Moment } from '../../ui/moment.ts'
import PanelHead from '../PanelHead/PanelHead.tsx'
import PianoRoll, { TOOLS, type Tool } from '../PianoRoll/PianoRoll.tsx'
import SmallButton from '../SmallButton/SmallButton.tsx'
import StepEditor from '../StepEditor/StepEditor.tsx'
import StepGrid, { sizeText } from '../StepGrid/StepGrid.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'

// Панель секвенсора голоса: шаги текущей секвенции, курсор играющего шага,
// правка кликом и копирование текста секвенций.
//
// Вкладки: у баса и арпеджио — секвенции по секциям, у хэтов — дорожки
// (закрытые, открытые), у лида и acid — варианты мелодии. Шаги правит
// StepEditor, мелодии и аккорды — PianoRoll; у арпеджио ниже — режим.
// Открыта играющая вкладка; клик по вкладке или любая правка закрепляет
// её, клик по закреплённой вкладке снова включает слежение.
//
// Правки живут до перезагрузки. «копировать» кладёт в буфер текст всех
// редактируемых секвенций в записи патча — его можно перенести в патч.

// Строки высоты, если ни патч, ни описание типа их не задают: октава,
// квинта, корень и все высоты, что встречаются в секвенции
const DEFAULT_ROWS = [12, 7, 0]
const COPIED_TIME = 1600

// Вкладка: секвенция целиком или один вариант мелодии
type View = { key: string; label: string } & (
  | { sequence: Exclude<Sequence, MelodicSequence>; variant: null }
  | { sequence: MelodicSequence; variant: number }
)

function viewsOf(sequence: Sequence, _: number, all: Sequence[]): View[] {
  if (sequence.kind === 'melodic') {
    // Мелодия одна на весь трек — хватает имени варианта, иначе надо сказать,
    // откуда она: секция, а если секций несколько — грув (секции есть в шапке)
    const alone = all.length === 1
    const single = sequence.variantLabels.length === 1
    const place = sequence.phases.length === 1 ? sequence.title : sequence.groove

    return sequence.variantLabels.map((own, variant) => {
      const label = alone ? (own ?? t('sequencer.variant', { n: variant + 1 })) : single ? (own ?? sequence.title) : `${place} · ${own ?? variant + 1}`
      return { key: `${sequence.id}#${variant}`, label, sequence, variant }
    })
  }
  const lane = sequence.lane ? `${t(`lanes.${sequence.lane}`)} · ` : ''
  return [{ key: sequence.id, label: lane + sequence.title, sequence, variant: null }]
}

function lengthOf({ sequence, variant }: View): number {
  return variant === null ? sequence.pattern.length : sequence.pattern.lengths[variant]!
}

function metaOf(view: View): string {
  const { sequence } = view
  const size = sizeText(lengthOf(view))
  if (sequence.kind !== 'melodic') return t('sequencer.meta', { size, groove: sequence.groove })

  const { cycle, select } = sequence.pattern
  const order = cycle
    ? t('sequencer.inOrder', { order: cycle.map((i) => i + 1).join('→') })
    : select
      ? t('sequencer.selectedBy', { select })
      : ''
  return [size, sequence.title, order].filter(Boolean).join(' · ')
}

type Props = { shell: TileShell; voice: string; spec: VoiceSpec; onClose(): void }

type State = {
  // Какая вкладка открыта: закреплённая кликом или играющая
  pinned: string | null
  shown: string | null
  tool: Tool
  // Надпись на кнопке копирования сразу после клика
  copied: string | null
  // Правка меняет паттерн на месте — счётчик просит React перерисовать
  version: number
}

export default class SequencerPanel extends Component<Props, State> {
  engine = this.props.shell.engine
  views = this.engine.sequencer.sequences.filter((s) => s.voice === this.props.voice).flatMap(viewsOf)

  // Единый масштаб: ширина сетки — самая длинная вкладка, у коротких
  // вкладок справа пустое место, клетка всегда одного размера
  columns = Math.max(1, ...this.views.map(lengthOf))

  // Строки высоты (бас): из патча (voices.<id>.ui.rows) или описания типа
  pitchRows = this.props.spec.ui?.rows ?? voiceTypes[this.props.spec.type]?.ui?.rows ?? DEFAULT_ROWS

  // Строки пианоролла не меняются от правок, чтобы сетка не прыгала
  melodyRows = new Map(
    this.views.flatMap(({ sequence }) => (sequence.kind === 'melodic' ? [[sequence.id, melodyRows(sequence.pattern.sources, sequence.transpose)]] : []))
  )

  state: State = { pinned: null, shown: this.views[0]?.key ?? null, tool: 'note', copied: null, version: 0 }

  grid = createRef<StepGrid>()
  tabs = createRef<HTMLDivElement>()
  modes = createRef<HTMLDivElement>()
  playing: string | null = null
  copiedTimer: ReturnType<typeof setTimeout> | undefined

  componentDidMount() {
    this.revealTab()
  }

  componentDidUpdate(_: Props, { shown }: State) {
    if (shown !== this.state.shown) this.revealTab()
  }

  // Вкладок много — открытая встаёт в середину, чтобы были видны соседние.
  // Двигаем только ряд вкладок: scrollIntoView прокрутил бы и стену
  revealTab() {
    const tabs = this.tabs.current
    const tab = tabs?.querySelector<HTMLElement>('.is-selected')
    if (!tabs || !tab) return
    const [row, own] = [tabs.getBoundingClientRect(), tab.getBoundingClientRect()]
    // Стена может быть уменьшена, а прокрутка считается в исходных пикселях
    const scale = row.width / tabs.offsetWidth || 1
    tabs.scrollLeft += (own.left + own.width / 2 - row.left - row.width / 2) / scale
  }

  componentWillUnmount() {
    clearTimeout(this.copiedTimer)
  }

  // Какая вкладка звучит и на каком шаге
  playingAt(step: StepState | null): { key: string; position: number } | null {
    if (!step) return null

    for (const { key, sequence, variant } of this.views) {
      if (sequence.groove !== step.groove || !sequence.phases.includes(step.phaseId)) continue
      if (variant === null) return { key, position: step.step % sequence.pattern.length }

      const lane = step.lanes[sequence.laneKey]
      if (lane?.variant === variant) return { key, position: lane.position }
    }

    return null
  }

  draw({ step }: Moment) {
    const { pinned, shown } = this.state
    const playing = this.playingAt(step)
    const key = playing?.key ?? null

    if (key !== this.playing) {
      this.playing = key
      this.tabs.current?.querySelectorAll<HTMLElement>('[data-view]').forEach((tab) => tab.classList.toggle('is-playing', tab.dataset.view === key))
      if (!pinned && key && key !== shown) this.setState({ shown: key })
    }

    const visible = playing && key === shown
    this.grid.current?.setPlayhead(visible ? playing.position : null)

    const mode = visible ? step?.arpMode : null
    this.modes.current?.querySelectorAll<HTMLElement>('[data-mode]').forEach((button) => button.classList.toggle('is-sounding', button.dataset.mode === mode))
  }

  // После правки открытая вкладка закрепляется — иначе она уехала бы
  // за играющей секвенцией прямо во время работы
  refresh() {
    this.setState(({ version, pinned, shown }) => ({ version: version + 1, pinned: pinned ?? shown }))
  }

  handleTab(key: string) {
    // Клик по закреплённой вкладке снова включает слежение за играющей
    if (this.state.pinned === key) this.setState({ pinned: null, shown: this.playing ?? key })
    else this.setState({ pinned: key, shown: key })
  }

  handleMode(sequence: ArpSequence, mode: ArpMode | null) {
    this.engine.sequencer.setArpMode(sequence.id, mode)
    this.refresh()
  }

  handleReset(sequence: Sequence) {
    this.engine.sequencer.resetSequence(sequence.id)
    this.refresh()
  }

  handleCopy = async () => {
    const ok = await copyText(this.engine.sequencer.exportSequences())
    this.setState({ copied: t(ok ? 'sequencer.copied' : 'sequencer.copyFailed') })
    clearTimeout(this.copiedTimer)
    this.copiedTimer = setTimeout(() => this.setState({ copied: null }), COPIED_TIME)
  }

  renderGrid({ key, sequence, variant }: View) {
    const { sequencer } = this.engine
    const { columns, grid } = this
    const { tool } = this.state

    if (variant !== null) {
      const rows = this.melodyRows.get(sequence.id)!.map((row) => ({ row, label: sequence.noteName(row) ?? row }))
      return (
        <PianoRoll
          key={key}
          gridRef={grid}
          tokens={sequence.pattern.sources[variant]!}
          rows={rows}
          columns={columns}
          tool={tool}
          onChange={(tokens) => {
            sequencer.setVariantTokens(sequence.id, variant, tokens)
            this.refresh()
          }}
        />
      )
    }

    // Аккорд — одна строка: x (взять) правится как нота «0»
    if (sequence.kind === 'chord') {
      return (
        <PianoRoll
          key={key}
          gridRef={grid}
          tokens={sequence.pattern.source.map((char) => (char === 'x' ? '0' : char))}
          rows={[{ row: '0', label: t('sequencer.chordRow') }]}
          columns={columns}
          tool="note"
          onChange={(tokens) => {
            sequencer.setChordSteps(sequence.id, tokens.map((token) => (/^\d/.test(token) ? 'x' : token)))
            this.refresh()
          }}
        />
      )
    }

    return (
      <StepEditor
        key={key}
        gridRef={grid}
        sequence={sequence}
        columns={columns}
        pitchRows={this.pitchRows}
        onStep={(index, step) => {
          sequencer.setStep(sequence.id, index, step)
          this.refresh()
        }}
      />
    )
  }

  renderModes(sequence: ArpSequence) {
    const { modeOverride, select } = sequence.pattern

    return (
      <div className="modes" ref={this.modes}>
        {[null, ...sequence.modes].map((mode) => (
          <SmallButton key={mode ?? 'auto'} data-mode={mode ?? ''} selected={modeOverride === mode} onClick={() => this.handleMode(sequence, mode)}>
            {mode ? t(`arpModes.${mode}`) : t('arpModes.auto', { select: select ?? '—' })}
          </SmallButton>
        ))}
      </div>
    )
  }

  renderTabs() {
    const { shown, pinned } = this.state

    return (
      <div className="tabs" ref={this.tabs}>
        {this.views.map(({ key, label, sequence, variant }) => (
          <SmallButton
            key={key}
            data-view={key}
            className={classes(
              'tab',
              key === pinned && 'is-pinned',
              key === this.playing && 'is-playing',
              variant === null && this.engine.sequencer.isEdited(sequence.id) && 'is-edited'
            )}
            selected={key === shown}
            title={t(key === pinned ? 'sequencer.pinned' : 'sequencer.pin')}
            onClick={() => this.handleTab(key)}
          >
            {label}
          </SmallButton>
        ))}
      </div>
    )
  }

  renderActions(sequence: Sequence) {
    const { tool, copied } = this.state

    return (
      <>
        {sequence.kind === 'melodic' &&
          TOOLS.map((id) => (
            <SmallButton key={id} selected={tool === id} onClick={() => this.setState({ tool: id })}>
              {t(`sequencer.${id}`)}
            </SmallButton>
          ))}
        {this.engine.sequencer.isEdited(sequence.id) && (
          <SmallButton outlined onClick={() => this.handleReset(sequence)}>
            {t('sequencer.reset')}
          </SmallButton>
        )}
        <SmallButton outlined onClick={this.handleCopy}>
          {copied ?? t('sequencer.copy')}
        </SmallButton>
      </>
    )
  }

  render() {
    const { shell, spec, onClose } = this.props
    const view = this.views.find(({ key }) => key === this.state.shown)
    if (!view) return null

    const { sequence } = view

    return (
      <Tile {...shell} className="SequencerPanel panel">
        <PanelHead name={t('sequencer.title', { name: spec.name })} meta={metaOf(view)} actions={this.renderActions(sequence)} onClose={onClose}>
          {this.renderTabs()}
        </PanelHead>
        {this.renderGrid(view)}
        {sequence.kind === 'arp' && this.renderModes(sequence)}
      </Tile>
    )
  }
}
