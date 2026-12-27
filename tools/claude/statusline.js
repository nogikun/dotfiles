// Claude Code の statusLine。stdin で受け取った JSON から 2 行を出力する。
//   フォルダー名  ブランチ名* +追加行 -削除行      (* は未コミットの変更あり)
//   main | モデル名 effort | ctx バー 使用率 | 5h 使用率 →回復時刻 | 7d 使用率 →回復日
// 使用率は 0% = 緑 → 50% = 黄 → 100% = 赤 で色付けする。
// 端末の幅が 80 桁未満のときは、バーと回復時刻を省く。
const { spawnSync } = require('child_process');
const path = require('path');

const paint = (code, s) => `\x1b[${code}m${s}\x1b[0m`;
const dim = (s) => paint(2, s);

const heat = (v, s) => {
  const t = Math.min(Math.max(v / 100, 0), 1);
  const r = Math.round(Math.min(255, 510 * t));
  const g = Math.round(Math.min(255, 510 * (1 - t)));
  return paint(`38;2;${r};${g};0`, s);
};

const pct = (v) => (v == null ? dim('-') : heat(v, `${Math.round(v)}%`));

const bar = (v) => {
  const n = Math.min(Math.max(Math.round((v || 0) / 10), 0), 10);
  return heat(v || 0, '█'.repeat(n)) + dim('░'.repeat(10 - n));
};

// 24 時間以内なら 18:30、それより先なら 1/2 の形にする
const resetAt = (sec) => {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  const text = d - Date.now() < 86400e3
    ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
    : `${d.getMonth() + 1}/${d.getDate()}`;
  return ' ' + dim('→' + text);
};

// ブランチ名と変更の有無。git がない・リポジトリ外・時間切れなら空にする
const gitInfo = (cwd) => {
  const r = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v2', '--branch'], {
    cwd, encoding: 'utf8', timeout: 1000, windowsHide: true,
  });
  if (r.status !== 0) return '';
  const lines = r.stdout.trim().split('\n');
  const header = (key) => lines.find((l) => l.startsWith(`# branch.${key} `))?.split(' ')[2] || '';
  const head = header('head');
  const name = head === '(detached)' ? header('oid').slice(0, 7) : head;
  return paint(35, name) + (lines.some((l) => !l.startsWith('#')) ? paint(33, '*') : '');
};

let input = '';
process.stdin.on('data', (d) => (input += d)).on('end', () => {
  const j = JSON.parse(input);
  const wide = (Number(process.env.COLUMNS) || 80) >= 80;
  const cwd = j.workspace?.current_dir || j.cwd || process.cwd();
  const added = j.cost?.total_lines_added || 0;
  const removed = j.cost?.total_lines_removed || 0;
  const ctx = j.context_window?.used_percentage;

  const limit = (label, w) => `${label} ${pct(w?.used_percentage)}${wide ? resetAt(w?.resets_at) : ''}`;

  const where = [
    paint(36, path.basename(cwd) || cwd),
    gitInfo(cwd),
    added || removed ? `${paint(32, `+${added}`)} ${paint(31, `-${removed}`)}` : '',
  ];
  // 先頭の main は、mods/agent-tree がこの行を見つけて開閉できるようにするための目印でもある
  const usage = [
    'main',
    [(j.model?.display_name || '').replace(/\s*\(.*?\)/g, ''), j.effort?.level && dim(j.effort.level)]
      .filter(Boolean).join(' '),
    `ctx ${wide ? bar(ctx) + ' ' : ''}${pct(ctx)}`,
    limit('5h', j.rate_limits?.five_hour),
    limit('7d', j.rate_limits?.seven_day),
  ];

  console.log(where.filter(Boolean).join('  '));
  console.log(usage.filter(Boolean).join(dim(' | ')));
});
