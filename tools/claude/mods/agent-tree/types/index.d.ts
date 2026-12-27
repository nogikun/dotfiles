export type Row = {
  id: string
  parentId?: string
  name: string
  model: string
  effort: string
  status: string
  /** 終わるまでにかかった秒数。動いている間は 0 */
  seconds: number
  /** 終わったのを見つけた時刻 */
  doneAt?: number
  /** 終わってしばらくたち、もう表示しない */
  isGone?: true
  /** コンテキストの使用率 (0-100)。モデルが分からない間はない */
  percent?: number
}

/** 実行中のツール呼び出し */
export type Doing = { id: string; line: string; startedAt: number }

declare module 'claude-code' {
  interface PluginState {
    'agent-tree': {
      rows: Shaped<Row[]>
      /** エージェントの ID ごとの実行中のツール。メインは `main` */
      doing: Record<string, Doing[]>
      /** 経過時間を描き直すための現在時刻 */
      now: number
      /** statusline.js が出力した `main | ...` の行 */
      line: string
      isOpen: boolean
      /** 会話を表示中のエージェントの ID。メインは `main` */
      viewed: string
    }
  }
}
