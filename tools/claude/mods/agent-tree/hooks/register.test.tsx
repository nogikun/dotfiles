import { expect, mock, test } from 'claude-code/testing'

const agent = (id: string, status: string, more: object = {}) => ({
  id, status, type: 'Explore', description: `task ${id}`, label: '', kind: 'local_agent',
  taskStatus: 'running', startTime: 0, cwd: '/', hasRow: true, tokenSamples: [], model: 'claude-opus-5-6',
  lastRequest: { at: 0, model: 'claude-opus-5-6', effort: 'medium' },
  tokenCount: id === 'a' ? 170000 : 24000, contextWindowSize: 200000, ...more,
})
const D = '\x1b[2m | \x1b[0m'
const LINE = `main${D}Opus 5.6 \x1b[2mmedium\x1b[0m${D}ctx \x1b[38;2;255;163;0m███████\x1b[0m\x1b[2m░░░\x1b[0m \x1b[38;2;255;163;0m68%\x1b[0m${D}5h 13%${D}7d 7%`
const FULL = LINE.replace('5h 13%', '5h 13% \x1b[2m→20:10\x1b[0m').replace('7d 7%', '7d 7% \x1b[2m→12/30\x1b[0m')
const site = (component: string, props: object, surface = 'terminal') => ({
  plugin: 'agent-tree', component, surface, ...(component === 'AgentRow' ? { requestId: (props as { id: string }).id } : {}),
  viewport: { columns: 200, rows: 50 }, props,
}) as never
const status = (text: string | null) => site('StatusLine', { text, isManaged: false, isWorking: true, maxRows: 5, columns: 200 })
const hint = (isWorking = true, surface = 'terminal') => site('PromptHint', { isDraft: false, isWorking, hint: 'esc' }, surface)
const row = (one: object, surface = 'terminal') => site('AgentRow', { ...one, rowIds: ['a', 'b'], isHidden: false, columns: 150 }, surface)
type Found = { text: string }
type Ui = {
  find: (q: object) => Promise<Found | undefined>
  findAll: (q: object) => Promise<Found[]>
  press: (q: object) => Promise<unknown>
  unmount: () => Promise<void>
}
// 行ごとの文字列。行の先頭はボタンで、残りは Text
const linesOf = async (ui: Ui) => {
  const lines: string[] = []
  for (const { type, text } of (await ui.findAll({})) as (Found & { type: string })[]) {
    if (type === 'Button') lines.push(text)
    else if (type === 'Text' && lines.length > 0 && text !== lines[lines.length - 1]) lines[lines.length - 1] += text
  }
  return lines
}
const cells = (s: string) => [...s].reduce((n, c) => n + (/[\u2e80-\uffdc]/.test(c) ? 2 : 1), 0)

test('main opens and closes the rows, and every row has the same format', async ($, on) => {
  const clock = mock.clock(on)
  let list = [
    agent('a', 'running'),
    agent('b', 'completed', { description: '日本語の調査' }),
    agent('c', 'running', { parentId: 'a' }),
    agent('d', 'completed', { hasRow: false }),
  ]
  let shown: string | null = ''
  const hidden: Record<string, unknown> = {}
  const finish: (() => void)[] = []
  on('agent.list', () => ({ value: list }) as never)
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', async () => {
    await new Promise<void>(done => finish.push(done))
    return { result: 'kept' } as never
  })
  on('ui.render', { component: 'StatusLine' }, ($, e) => {
    shown = e.props.text
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('ui.render', { component: 'PromptHint' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine hint</Text>
  })
  on('ui.render', { component: 'AgentRow' }, ($, e) => {
    hidden[`${e.surface}:${e.props.id}`] = e.props.isHidden
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const mount = async (target: never) => (await $.ui.mount(target)) as unknown as Ui
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  // PromptHint が描けるようになるまで、statusLine の行は消さない
  const top = await mount(status(`dir\n${LINE}\n`))
  expect(shown).toMatch(/^dir\nmain/)
  await clock.advance(1000)
  expect(shown).toBe('dir')

  const main = await mount(hint())
  const a = await mount(row(list[0]!))
  // 標準の一覧は隠し、同じ部品の中に列を揃えて描く
  expect(hidden['terminal:a']).toBe(true)
  expect((await main.find({ key: 'main' }))?.text).toMatch(/^▾ main +$/)
  expect(await main.find({ type: 'Text', text: /engine hint/ })).toBeDefined()
  const at = () => linesOf(main)
  let lines = await at()
  expect(lines).toHaveLength(4)
  expect(lines[0]).toMatch(/^▾ main +\| Opus 5\.6 medium \| ctx ███████░░░ 68%  \| 5h 13% \| 7d 7% \| 考え中/)
  expect(lines[1]).toMatch(/^└ Explore: task a +\| Opus 5\.6 medium \| ctx █{9}░ 85%  \| 考え中/)
  expect(lines[2]).toMatch(/^ {2}└ Explore: task c +\| Opus 5\.6 medium \| ctx █░{9} 12%  \| 考え中/)
  expect(lines[3]).toMatch(/^└ Explore: 日本語の調査 +\| Opus 5\.6 medium \| ctx █░{9} 12%  \| 完了 1s/)
  for (const mark of ['| Opus', '| ctx', '%  | ']) {
    const places = lines.map(one => cells(one.slice(0, one.indexOf(mark))))
    if (new Set(places).size !== 1) throw new Error(`列がずれています: ${mark} ${places}`)
  }

  const mine = $.tool.call({ tool: 'Bash', command: 'npm test', description: 'テストを実行' })
  const child = $.tool.call({ tool: 'Read', file_path: '/x/README.md', agentId: 'a' } as never)
  await clock.advance(2000)
  lines = await at()
  expect(lines[0]).toMatch(/7d 7% \| 2s +テストを実行/)
  expect(lines[1]).toMatch(/85%  \| 2s +Read \/x\/README\.md/)

  await main.press({ key: 'main' })
  expect((await main.find({ key: 'main' }))?.text).toBe('▸ main (+3)')
  expect(await main.find({ type: 'Button', text: /└/ })).toBeUndefined()
  await main.press({ key: 'main' })
  expect(await main.findAll({ type: 'Button', text: /└/ })).toHaveLength(3)

  for (const done of finish) done()
  expect(((await mine) as { result: unknown }).result).toBe('kept')
  await child

  // 終わった子は 30 秒で消え、戻ってこない
  await clock.advance(26000)
  expect(await main.find({ type: 'Button', text: /日本語の調査/ })).toBeDefined()
  await clock.advance(5000)
  expect(await main.find({ type: 'Button', text: /日本語の調査/ })).toBeUndefined()
  await clock.advance(5000)
  expect(await main.findAll({ type: 'Button', text: /└/ })).toHaveLength(2)

  // 子がいなければ、開閉の印は出さない
  list = []
  await clock.advance(1000)
  expect((await main.find({ key: 'main' }))?.text).toBe('main')

  const desktop = await mount(row(agent('a', 'running'), 'desktop'))
  expect(hidden['desktop:a']).toBe(false)
  const other = await mount(hint(true, 'desktop'))
  expect(await other.find({ key: 'main' })).toBeUndefined()
  for (const ui of [top, main, a, desktop, other]) await ui.unmount()
})

test('a row opens its chat, and main goes back before it folds the rows', async ($, on) => {
  const clock = mock.clock(on)
  const views: unknown[] = []
  const toasts: unknown[] = []
  let answer: { deny?: string } = {}
  on('agent.list', () => ({ value: [agent('a', 'running'), agent('b', 'running')] }) as never)
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.view', (_, e) => {
    views.push(e.agentId)
    return { value: answer } as never
  })
  on('ui.toast', (_, e) => {
    toasts.push(JSON.stringify(e))
    return { value: undefined } as never
  })
  const band = (view: object) => site('AbovePrompt', { view, isWorking: false, maxRows: 5, bodyRows: 5, scroll: { top: 0 } })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const top = (await $.ui.mount(status(LINE))) as unknown as Ui
  await clock.advance(1000)
  const main = (await $.ui.mount(hint())) as unknown as Ui

  const colored = async () =>
    ((await main.findAll({ type: 'Text' })) as (Found & { props: { color?: string } })[])
      .filter(one => one.props.color === 'magenta')
      .map(one => one.text.trim())
  expect(await colored()).toEqual(['▾ main'])
  await main.press({ key: 'agent:b' })
  expect(views).toEqual(['b'])
  expect(await colored()).toEqual(['└ Explore: task b'])
  const inAgent = (await $.ui.mount(band({ agentId: 'b' }))) as unknown as Ui
  await main.press({ key: 'main' })
  expect(views).toEqual(['b', undefined])
  expect(await colored()).toEqual(['▾ main'])
  expect(await main.find({ key: 'agent:b' })).toBeDefined()
  await inAgent.unmount()

  const inMain = (await $.ui.mount(band({}))) as unknown as Ui
  await main.press({ key: 'main' })
  expect(views).toHaveLength(2)
  expect(await main.find({ key: 'agent:b' })).toBeUndefined()
  await main.press({ key: 'main' })

  // 標準の操作で切り替えたときも、次の確認で色が追いつく
  const switched = (await $.ui.mount(band({ agentId: 'a' }))) as unknown as Ui
  await clock.advance(1000)
  expect(await colored()).toEqual(['└ Explore: task a'])
  await switched.unmount()

  expect(toasts).toHaveLength(0)
  answer = { deny: 'gone' }
  await main.press({ key: 'agent:a' })
  expect(toasts).toHaveLength(1)
  expect(toasts[0]).toMatch(/gone/)
  for (const ui of [inMain, main, top]) await ui.unmount()
})

test('long work scrolls right to left in a fixed width, cut under twice of it', async ($, on) => {
  const clock = mock.clock(on)
  let finish = () => {}
  on('agent.list', () => ({ value: [] }) as never)
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', async () => {
    await new Promise<void>(done => (finish = done))
    return { result: {} }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const top = (await $.ui.mount(status(LINE))) as unknown as Ui
  await clock.advance(1000)
  const main = (await $.ui.mount(hint())) as unknown as Ui
  const run = $.tool.call({ tool: 'Bash', command: `echo 日本語の長い説明文 ${'abcdefghij'.repeat(10)} END` })
  await clock.advance(1000)
  let seen = ''
  for (let i = 0; i < 70; i += 1) {
    const view = (await main.find({ type: 'Text', text: /^\d+s / }))!.text.slice(7)
    expect(cells(view)).toBe(30)
    seen += view
    await clock.advance(250)
  }
  expect(seen).toMatch(/^Bash echo 日本語/)
  expect(seen).toMatch(/…   Bash/)
  expect(seen).not.toMatch(/END/)
  finish()
  await run
  await main.unmount()
  await top.unmount()
})

test('no width hides the work or overflows, and stale values go away', async ($, on) => {
  const clock = mock.clock(on)
  const long = { description: 'とても長い名前のサブエージェントの作業内容の説明' }
  on('agent.list', () => ({ value: [agent('a', 'running', long), agent('b', 'completed', long)] }) as never)
  on('command.register', () => ({ value: { command: 'agent-tree' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer ?? '' }) as never)
  // 中断されて、終わりが届かないツール
  on('tool.call', () => new Promise<never>(() => {}))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  let top = (await $.ui.mount(status(FULL))) as unknown as Ui
  await clock.advance(1000)
  void $.tool.call({ tool: 'Bash', command: 'x'.repeat(200) })
  void $.tool.call({ tool: 'Bash', command: 'y'.repeat(200), agentId: 'a' } as never)
  await clock.advance(3000)

  // statusline.js は 80 桁未満で、バーと回復時刻を省く
  const NARROW = LINE.replace(/\x1b\[[\d;]*m█+\x1b\[0m\x1b\[2m░+\x1b\[0m /, '')
  for (const [isOpen, from, to, text] of [
    [true, 80, 200, FULL],
    [false, 80, 200, FULL],
    [false, 64, 79, NARROW],
    [true, 64, 79, NARROW],
  ] as const) {
    await top.unmount()
    top = (await $.ui.mount(status(text))) as unknown as Ui
    await clock.advance(1000)
    for (let width: number = from; width <= to; width += 1) {
      const ui = (await $.ui.mount({ ...(hint() as object), viewport: { columns: width, rows: 50 } } as never)) as unknown as Ui
      const lines = await linesOf(ui)
      if (lines.length !== (isOpen ? 3 : 1)) throw new Error(`${width}: 行数 ${lines.length}`)
      for (const one of lines) {
        if (cells(one) > width - 4) throw new Error(`${width}: ${cells(one)} 桁 ${one}`)
      }
      if (!/\d+s +\S/.test(lines[0]!)) throw new Error(`${width}: 作業が出ない ${lines[0]}`)
      if (width === to && to === (isOpen ? 200 : 79)) await ui.press({ key: 'main' })
      await ui.unmount()
    }
  }

  const ui = (await $.ui.mount(hint())) as unknown as Ui
  await $.turn.complete({ turnId: 't', reason: 'aborted', answer: '' } as never)
  expect(await ui.find({ type: 'Text', text: /考え中/ })).toBeDefined()
  await top.unmount()
  top = (await $.ui.mount(status(null))) as unknown as Ui
  await clock.advance(1000)
  expect(await ui.find({ key: 'main' })).toBeUndefined()
  await ui.unmount()
  await top.unmount()
})
