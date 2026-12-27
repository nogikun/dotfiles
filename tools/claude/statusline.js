// Claude Code の statusLine。stdin で受け取った JSON から 2 行を出力する。
//   この PC のプロンプトの1行目 *  +追加行 -削除行      (* は未コミットの変更あり)
//   main | モデル名 effort | ctx バー 使用率 | 5h 使用率 →回復時刻 | 7d 使用率 →回復日
// 使用率は 0% = 緑 → 50% = 黄 → 100% = 赤 で色付けする。
// プロンプトは、macOS / Linux では Oh My Zsh、Windows では oh-my-posh のテーマから作る。
// 取得できないときは、パスとブランチを [~/dotfiles] (main) の形で出す (Nerd Font がない環境も考え、アイコンは付けない)。
// 端末の幅が 80 桁未満のときは、バーと回復時刻を省く。
const { spawnSync } = require('child_process');
const os = require('os');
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

const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 1000, windowsHide: true });
  return r.status === 0 ? r.stdout : '';
};

// プロンプトの最初の行から、次の行につなぐ罫線を除いたもの
const promptLine = (cwd) => {
  const theme = process.env.POSH_THEME || path.join(__dirname, '../../windows/ohmyposh/heapbytes-mac.omp.json');
  const out = process.platform === 'win32'
    ? run('oh-my-posh', ['print', 'primary', '--config', theme, '--shell', 'uni', '--pwd', cwd, '--escape=false'], cwd)
    : run('zsh', ['-f', path.join(__dirname, 'prompt.zsh')], cwd);
  const line = out.split(/\r?\n/).find((l) => l.replace(/\x1b\[[0-9;]*m/g, '').trim()) || '';
  return line.replace(/[╭┌][─╴]*/, '').trim();
};

const shortPath = (dir) => {
  const rest = path.relative(os.homedir(), dir);
  if (rest === '') return '~';
  return rest.startsWith('..') || path.isAbsolute(rest) ? dir : `~${path.sep}${rest}`;
};

// ブランチ名と変更の有無。git がない・リポジトリ外・時間切れなら空にする
const gitInfo = (cwd) => {
  const lines = run('git', ['--no-optional-locks', 'status', '--porcelain=v2', '--branch'], cwd).trim().split('\n');
  const header = (key) => lines.find((l) => l.startsWith(`# branch.${key} `))?.split(' ')[2] || '';
  const head = header('head');
  return {
    branch: head === '(detached)' ? header('oid').slice(0, 7) : head,
    dirty: lines.some((l) => l && !l.startsWith('#')),
  };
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

  const git = gitInfo(cwd);
  const where = [
    promptLine(cwd) || `[${paint(34, shortPath(cwd))}]${git.branch && ` (${paint(35, git.branch)})`}`,
    git.dirty && paint(33, '*'),
    added || removed ? ` ${paint(32, `+${added}`)} ${paint(31, `-${removed}`)}` : '',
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

  console.log(where.filter(Boolean).join(' '));
  console.log(usage.filter(Boolean).join(dim(' | ')));
});
