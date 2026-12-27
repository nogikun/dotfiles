import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Doing, Row } from '../types'

const rows = atom({ plugin: 'agent-tree', key: 'rows' } as const, [], { shape: 'rows-3' })
const doing = atom({ plugin: 'agent-tree', key: 'doing' } as const, {})
const clock = atom({ plugin: 'agent-tree', key: 'now' } as const, 0)
const mainLine = atom({ plugin: 'agent-tree', key: 'line' } as const, '')
const isOpen = atom({ plugin: 'agent-tree', key: 'isOpen' } as const, true)
const viewed = atom({ plugin: 'agent-tree', key: 'viewed' } as const, 'main')

const MAIN = 'main'
const POLL_MS = 1000
const SCROLL_MS = 250
const WORK_WIDTH = 30
const MAX_ROWS = 8
const KEEP_DONE_MS = 30_000
// statusline.js の列の区切り
const SEPARATOR = '\x1b[2m | \x1b[0m'
// 表示中の会話の名前
const OPENED = { color: 'magenta', bold: true } as const
const ACTIVE = ['pending', 'running', 'waiting']
const WORD: Record<string, string> = { idle: '休止中', completed: '完了', failed: '失敗', killed: '停止' }

const modelWidthOf = (row: Row) => columns(row.model) + (row.effort === '' ? 0 : columns(row.effort) + 1)
const isActive = (row: Row) => ACTIVE.includes(row.status)
const oneLine = (s: string) => s.replace(/[\s\x00-\x1f\x7f-\x9f]+/g, ' ').trim()
const time = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60}s`)

const isWide = (c: string) =>
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u231a\u231b\u23e9-\u23f3\u26a1\u2705\u2728\u274c\u{1f300}-\u{1faff}\u{20000}-\u{3ffff}]/u.test(c)
const columns = (text: string) => [...text].reduce((n, c) => n + (isWide(c) ? 2 : 1), 0)

// 全角を 2 桁と数えて、width 桁に収まるように切る
const fit = (text: string, width: number) => {
  if (columns(text) <= width) return text
  let used = 0
  let out = ''
  for (const c of text) {
    used += isWide(c) ? 2 : 1
    if (used > width - 1) break
    out += c
  }
  return `${out}…`
}
const pad = (text: string, width: number) => text + ' '.repeat(Math.max(0, width - columns(text)))

// 電光掲示板: width 桁の窓を保ち、はみ出す文は 1 秒止めてから右から左へ流す
const marquee = (line: string, width: number, elapsed: number) => {
  // 流す文は、表示幅の 2 倍未満に抑える
  const text = fit(line, width * 2 - 1)
  if (columns(text) <= width) return pad(text, width)
  // 全角は 2 マス使い、後ろのマスを空文字にする
  const cells = [...`${text}   `].flatMap(c => (isWide(c) ? [c, ''] : [c]))
  const start = Math.floor(Math.max(0, elapsed - 1000) / SCROLL_MS) % cells.length
  const view = Array.from({ length: width }, (_, i) => cells[(start + i) % cells.length] ?? ' ')
  // 窓の端で半分に切れた全角は、空白にして桁をそろえる
  if (view[0] === '') view[0] = ' '
  if (isWide(view[width - 1] ?? '')) view[width - 1] = ' '
  return view.join('')
}

// 経過時間と、固定幅の作業内容
const describeWork = (calls: readonly Doing[], now: number, room: number) => {
  const latest = calls[calls.length - 1]
  if (latest === undefined) return '考え中'
  const elapsed = Math.max(0, now - latest.startedAt)
  const more = calls.length > 1 ? ` (+${calls.length - 1})` : ''
  const head = pad(`${time(Math.floor(elapsed / 1000))}${more}`, 6)
  return `${head} ${marquee(latest.line, Math.max(4, Math.min(WORK_WIDTH, room - columns(head) - 1)), elapsed)}`
}

// ツールに説明文があればそれを、なければツール名と対象を作業の要約にする
const summarize = (e: object) => {
  const input = e as Record<string, unknown>
  const pick = (keys: string[]) => keys.map(key => input[key]).find(value => typeof value === 'string' && value !== '')
  const text = pick(['description']) ?? `${input.tool} ${pick(['file_path', 'pattern', 'query', 'url', 'command']) ?? ''}`
  return oneLine(String(text).slice(0, 300))
}

// 以下 3 つは tools/claude/statusline.js の書式に合わせる
const heat = (percent: number) => {
  const t = Math.min(Math.max(percent / 100, 0), 1)
  const hex = (n: number) => Math.round(Math.min(255, n)).toString(16).padStart(2, '0')
  return `#${hex(510 * t)}${hex(510 * (1 - t))}00` as const
}
const modelName = (id = '') => {
  const [, family, major, minor] = /claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(id) ?? []
  if (family === undefined) return id
  return `${family[0]?.toUpperCase()}${family.slice(1)} ${major}${minor === undefined ? '' : `.${minor}`}`
}
const plain = (text: string) => text.replace(/\x1b\[[\d;]*m/g, '')
const isMainLine = (line: string) => plain(line).startsWith(`${MAIN} | `)

type Style = { dimColor?: true; color?: `#${string}` }
const segments = (line: string) => {
  let style: Style = {}
  return line.split(/(\x1b\[[\d;]*m)/).flatMap(part => {
    const code = /^\x1b\[([\d;]*)m$/.exec(part)?.[1]
    if (code === undefined) return part === '' ? [] : [{ text: part, style }]
    const rgb = /^38;2;(\d+);(\d+);(\d+)$/.exec(code)
    if (rgb) {
      style = { color: `#${rgb.slice(1).map(n => Number(n).toString(16).padStart(2, '0')).join('')}` }
    } else {
      style = code === '2' ? { dimColor: true } : {}
    }
    return []
  })
}

// 親のすぐ後ろに子が来る順に並べる。親が一覧にいない子は、main の直下に置く
const inTree = (list: readonly Row[]) => {
  const ids = new Set(list.map(row => row.id))
  const under = (id: string | undefined, depth: number): { row: Row; depth: number }[] =>
    list
      .filter(row => (row.parentId !== undefined && ids.has(row.parentId) ? row.parentId : undefined) === id)
      .flatMap(row => [{ row, depth }, ...under(row.id, depth + 1)])
  return under(undefined, 0)
}

export const register: Register = on => {
  // 描画中は $.state に書けないので、いったんここに置いて定期処理で移す
  let seenLine: string | undefined
  // 会話を表示中のサブエージェント。メインの会話なら undefined
  let viewing: string | undefined

  on('session.start', async ($, e, next) => {
    // 再読み込みをまたいだ呼び出しは終わりを受け取れないので、残さない
    await update($, doing, () => ({}))
    await $.command.register({ name: 'agent-tree', description: 'サブエージェントの一覧を開閉する' })
    $.clock.every(SCROLL_MS, async () => {
      if (Object.keys(await read($, doing)).length === 0) return
      const now = await $.clock.now()
      await update($, clock, () => now)
    })
    let isBusy = false
    $.clock.every(POLL_MS, async () => {
      if (isBusy) return
      isBusy = true
      try {
        const line = seenLine
        if (line !== undefined && line !== (await read($, mainLine))) await update($, mainLine, () => line)
        const view = viewing ?? MAIN
        if (view !== (await read($, viewed))) await update($, viewed, () => view)
        const now = await $.clock.now()
        const before = await read($, rows)
        const after = (await $.agent.list()).filter(agent => agent.hasRow).map((agent): Row => {
          const old = before.find(row => row.id === agent.id)
          const isDone = agent.status !== 'idle' && !ACTIVE.includes(agent.status)
          const doneAt = isDone ? (old?.doneAt ?? now) : undefined
          const effort = agent.lastRequest?.effort ?? agent.effort
          return {
            id: agent.id,
            ...(agent.parentId === undefined ? {} : { parentId: agent.parentId }),
            name: oneLine(`${agent.name ?? agent.type}: ${agent.description}`),
            model: fit(modelName(agent.model), 20),
            effort: effort === undefined ? '' : String(effort),
            status: agent.status,
            ...(doneAt === undefined ? {} : { doneAt }),
            ...(doneAt !== undefined && now - doneAt >= KEEP_DONE_MS ? { isGone: true as const } : {}),
            ...(agent.contextWindowSize
              ? { percent: Math.round((agent.tokenCount / agent.contextWindowSize) * 100) }
              : {}),
            seconds: !isDone
              ? 0
              : old?.doneAt !== undefined
                ? old.seconds
                : Math.max(0, Math.round((now - agent.startTime) / 1000)),
          }
        })
        if (JSON.stringify(before) !== JSON.stringify(after)) await update($, rows, () => after)
      } finally {
        isBusy = false
      }
    })
    return next(e)
  })

  // クリックが届かない端末のための代わりの操作
  on('command.run', { command: 'agent-tree' }, async $ => {
    await update($, isOpen, open => !open)
    return { text: (await read($, isOpen)) ? 'サブエージェントの一覧を開きました。' : 'サブエージェントの一覧を閉じました。' }
  })

  on('tool.call', async ($, e, next) => {
    const owner = e.agentId ?? MAIN
    const startedAt = await $.clock.now()
    const call: Doing = { id: e.tool_use_id, line: summarize(e), startedAt }
    // 表示だけのための更新なので、ツールの開始を待たせない
    void update($, clock, () => startedAt).catch(() => undefined)
    await update($, doing, all => ({ ...all, [owner]: [...(all[owner] ?? []), call] }))
    try {
      return await next(e)
    } finally {
      // 表示の片付けに失敗しても、ツールの結果はそのまま返す
      await update($, doing, all => {
        const { [owner]: calls = [], ...others } = all
        const rest = calls.filter(one => one.id !== call.id)
        return rest.length > 0 ? { ...others, [owner]: rest } : others
      }).catch(() => undefined)
    }
  })

  // 中断などで片付けが届かなかった分も、ターンの終わりに消す
  on('turn.complete', async ($, e, next) => {
    const owner = e.agentId ?? MAIN
    await update($, doing, all => {
      const { [owner]: _, ...others } = all
      return others
    })
    return next(e)
  })

  // statusLine はクリックを受け取れないので、`main | ...` の行だけを抜いて、すぐ下の PromptHint で描く
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const lines = (e.props.text ?? '').trimEnd().split('\n')
    seenLine = lines.find(isMainLine) ?? ''
    if (seenLine === '' || (await read($, mainLine)) === '') return next(e)
    return next({ ...e, props: { ...e.props, text: lines.filter(line => !isMainLine(line)).join('\n') } })
  })

  // PromptHint は表示中の会話を受け取れないので、ここで控える
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (e.surface === 'terminal') viewing = e.props.view.agentId
    return next(e)
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const line = await read($, mainLine)
    if (e.surface !== 'terminal' || line === '') return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const show = async (agentId?: string) => {
      const { deny } = await $.ui.view(agentId === undefined ? {} : { agentId })
      if (deny !== undefined) return $.ui.toast(`会話を開けません: ${deny}`)
      viewing = agentId
      await update($, viewed, () => agentId ?? MAIN)
    }
    const list = (await read($, rows)).filter(row => !row.isGone)
    const open = (await read($, isOpen)) && list.length > 0
    const running = await read($, doing)
    const now = await read($, clock)
    const current = await read($, viewed)
    const shown = open ? inTree(list).slice(0, MAX_ROWS) : []

    const label = list.length === 0 ? MAIN : open ? `▾ ${MAIN}` : `▸ ${MAIN} (+${list.length})`
    const [, model = '', ctx = '', ...allLimits] = line.split(SEPARATOR)
    // main の行にバーがなければ (狭い端末)、子の行もバーを省く
    const hasBar = /[█░]/.test(ctx)
    const ctxWidth = open ? (hasBar ? 19 : 8) : columns(plain(ctx))
    const modelWidth = Math.max(columns(plain(model)), ...shown.map(({ row }) => modelWidthOf(row)))
    // 左右の余白 4 桁を引いた幅。名前は、main の作業を出す場所が残るように縮める
    const width = (e.viewport?.columns ?? 80) - 4
    const others = modelWidth + ctxWidth + 6
    const widthOf = (cells: string[]) => cells.reduce((n, one) => n + columns(plain(one)) + 3, 0)
    // 今の作業が入らない幅では、回復時刻、5h と 7d の順に省く
    const minimum = (open ? 16 : columns(label)) + others + 3 + 18
    const limits =
      [allLimits, allLimits.map(one => one.replace(/ \x1b\[2m→[^\x1b]*\x1b\[0m/, ''))].find(
        cells => minimum + widthOf(cells) <= width,
      ) ?? []
    const limitsWidth = widthOf(limits)
    const nameWidth = Math.max(
      columns(label),
      Math.min(
        Math.max(16, Math.min(40, width - others - limitsWidth - WORK_WIDTH - 10)),
        Math.max(0, ...shown.map(({ row, depth }) => columns(row.name) + depth * 2 + 2)),
      ),
    )

    const bar = <Text dimColor>{' | '}</Text>
    const cell = (text: string, size: number) => [
      ...segments(text).map(part => <Text {...part.style}>{part.text}</Text>),
      <Text>{' '.repeat(Math.max(0, size - columns(plain(text))))}</Text>,
    ]
    const calls = running[MAIN] ?? []
    const mainRoom = width - nameWidth - others - limitsWidth - 3
    const isBusy = e.props.isWorking || calls.length > 0

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box>
          <Button key="main" plain onPress={() => (viewing === undefined ? update($, isOpen, value => !value) : show())}>
            <Text {...(list.length > 0 && current === MAIN ? OPENED : {})}>{pad(label, nameWidth)}</Text>
          </Button>
          {bar}
          {cell(model, modelWidth)}
          {bar}
          {cell(ctx, ctxWidth)}
          {limits.map(limit => [bar, cell(limit, 0)])}
          {isBusy && mainRoom >= 12 && bar}
          {isBusy && mainRoom >= 12 && <Text color="cyan">{describeWork(calls, now, mainRoom)}</Text>}
        </Box>
        {shown.map(({ row, depth }) => {
          const p = row.percent
          const filled = Math.min(10, Math.max(0, Math.round((p ?? 0) / 10)))
          const room = width - nameWidth - others - 3
          const work = isActive(row)
            ? describeWork(running[row.id] ?? [], now, room)
            : `${WORD[row.status] ?? row.status}${row.doneAt === undefined ? '' : ` ${time(row.seconds)}`}`
          return (
            <Box>
              <Button key={`agent:${row.id}`} plain onPress={() => show(row.id)}>
                <Text {...(current === row.id ? OPENED : {})}>
                  {pad(fit(`${'  '.repeat(depth)}└ ${row.name}`, nameWidth), nameWidth)}
                </Text>
              </Button>
              {bar}
              <Text>{row.model}</Text>
              <Text dimColor>{pad(row.effort && ` ${row.effort}`, modelWidth - columns(row.model))}</Text>
              {bar}
              <Text>{'ctx '}</Text>
              {hasBar && <Text color={heat(p ?? 0)}>{'█'.repeat(filled)}</Text>}
              {hasBar && <Text dimColor>{`${'░'.repeat(10 - filled)} `}</Text>}
              <Text {...(p === undefined ? { dimColor: true } : { color: heat(p) })}>
                {(p === undefined ? '-' : `${p}%`).padEnd(4)}
              </Text>
              {room >= 12 && bar}
              {room >= 12 && (
                <Text color={row.status === 'failed' ? 'red' : isActive(row) ? 'cyan' : 'gray'}>{work}</Text>
              )}
            </Box>
          )
        })}
        {open && list.length > shown.length && <Text dimColor>{`  ほか ${list.length - shown.length} 件`}</Text>}
      </Box>
    )
  })

  // 標準のエージェント一覧は上の表示と重複するので隠す
  on('ui.render', { component: 'AgentRow' }, async ($, e, next) =>
    e.surface === 'terminal' && (await read($, mainLine)) !== ''
      ? next({ ...e, props: { ...e.props, isHidden: true } })
      : next(e),
  )
}
