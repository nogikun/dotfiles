#!/usr/bin/env node
// 使い方は security/README.md
//   node security/check.mjs staged                     コミット直前の内容を検査
//   node security/check.mjs files                      HEAD のファイルだけを検査（CI用）
//   node security/check.mjs all                        HEAD と、基準点より後の全コミットを検査
//   node security/check.mjs record [--out DIR] [REF..] 評価を記録し、前回との比較レポートを作る
// 見つけた値そのものは表示しない（CIのログは公開されるため）。
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = join(HERE, '..', '.gitleaks.toml');
const IN_CI = process.env.GITHUB_ACTIONS === 'true';
// 個人のdotfilesで意味がある項目だけ。外した項目と理由は README を参照。
const REQUIRED = ['Binary-Artifacts', 'Dangerous-Workflow', 'Token-Permissions', 'Vulnerabilities'];
const ADVISORY = ['Pinned-Dependencies', 'License', 'Security-Policy'];
const CHECKS = [...REQUIRED, ...ADVISORY];
const NOREPLY = /(@users\.noreply\.github\.com|^noreply@github\.com)$/i;

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.error?.code === 'ENOENT') throw new Error(`${cmd} が見つかりません。security/README.md の「準備」を参照してください。`);
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args[0]} が失敗しました (exit ${r.status})\n${r.stderr}`);
  return r.stdout;
}
const git = (...a) => run('git', a).trim();
const lines = (s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const tmp = mkdtempSync(join(tmpdir(), 'dotsec-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
let seq = 0;
let words = []; // 禁止語

// ref を省くと、いまのインデックス（コミットされる内容）を書き出す。サブモジュールの中身は含まない。
function exportTree(ref) {
  const dir = join(tmp, `tree${++seq}`);
  mkdirSync(dir);
  const env = { ...process.env };
  if (ref) {
    env.GIT_INDEX_FILE = join(tmp, `index${seq}`);
    run('git', ['read-tree', ref], { env });
  }
  // リンクは、リンク先のパスを書いた普通のファイルとして出す。リンク先に入った名前や値も検査するため。
  run('git', ['-c', 'core.symlinks=false', 'checkout-index', '-a', `--prefix=${dir.replaceAll('\\', '/')}/`], { env });
  for (const path of files(dir)) {
    const b = readFileSync(path);
    const le = b[0] === 0xff && b[1] === 0xfe;
    // Windows PowerShell が書くUTF-16は、そのままではgitleaksが読めない。
    if (le || (b[0] === 0xfe && b[1] === 0xff)) {
      const even = b.subarray(0, b.length & ~1);
      writeFileSync(path, (le ? even : even.swap16()).toString('utf16le').slice(1));
    }
  }
  return dir;
}

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath ?? e.path, e.name));
}

function gitleaks(args, cwd) {
  const out = join(tmp, `leaks${++seq}.json`);
  run('gitleaks', [...args, '--config', CONFIG, '--redact=100', '--no-banner', '--exit-code', '0', '-f', 'json', '-r', out], { cwd });
  return JSON.parse(readFileSync(out, 'utf8')).map((f) => ({
    rule: f.RuleID, where: `${f.Commit ? `${f.Commit.slice(0, 7)} ` : ''}${place(f.File)}:${f.StartLine}`,
  }));
}

// 本名など、公開の設定ファイルに書けない語。.git の中かCIのsecretに置く。
function denylist() {
  const file = git('rev-parse', '--git-path', 'info/pii-denylist');
  return lines(`${process.env.PII_DENYLIST ?? ''}\n${existsSync(file) ? readFileSync(file, 'utf8') : ''}`).map((w) => w.toLowerCase());
}
const hits = (text) => words.some((w) => text.toLowerCase().includes(w));
// ファイル名そのものが、禁止語、メール、キーを含むことがある。
const place = (name) => (hits(name) || /@|[0-9a-f]{8}-[0-9a-f]{4}-/i.test(name) ? '（伏せたファイル名）' : name);

function scanTree(dir) {
  const found = gitleaks(['dir', '.'], dir);
  // これがあると、検出が黙って消える。例外は理由を書ける .gitleaks.toml に置く。
  if (existsSync(join(dir, '.gitleaksignore'))) found.push({ rule: 'gitleaksignore', where: '.gitleaksignore は使えません' });
  if (words.length) {
    for (const path of files(dir)) {
      const name = relative(dir, path);
      if (hits(name)) found.push({ rule: 'personal-denylist', where: '（ファイル名）' });
      readFileSync(path, 'utf8').split('\n').forEach((l, i) => {
        if (hits(l)) found.push({ rule: 'personal-denylist', where: `${place(name)}:${i + 1}` });
      });
    }
  }
  return found;
}

// 基準点より後のコミット。途中で消した値、コミット文、作者のメールも対象にする。
function scanCommits(ref) {
  if (git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('履歴が一部しかありません。git fetch --unshallow を実行してください。');
  const known = lines(readFileSync(join(HERE, 'baseline.txt'), 'utf8')).filter((l) => !l.startsWith('#'))
    .filter((sha) => spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`]).status === 0);
  const range = [ref, ...(known.length ? ['--not', ...known] : [])];
  const commits = lines(git('rev-list', ...range));
  if (!commits.length) return { count: 0, found: [] };
  // マージは親ごとに差分が出るので、同じ検出をまとめる。
  const found = [...new Map(gitleaks(['git', '.', `--log-opts=-m --text ${range.join(' ')}`]).map((f) => [`${f.rule} ${f.where}`, f])).values()];
  const messages = join(tmp, `messages${++seq}`);
  mkdirSync(messages);
  for (const c of commits) {
    const id = c.slice(0, 7);
    const mails = lines(git('show', '-s', '--format=%ae%n%ce', c));
    if (mails.some((m) => !NOREPLY.test(m))) found.push({ rule: 'personal-commit-email', where: `${id}（作者またはコミッター）` });
    writeFileSync(join(messages, id), git('show', '-s', '--format=%B', c));
    if (!words.length) continue;
    // 消した行は対象にしない。対象にすると、直したコミットが検出され続ける。
    const added = git('show', '-m', '--text', '--format=', c).split('\n').filter((l) => /^(\+|rename to )/.test(l)).join('\n');
    if (hits(`${git('show', '-s', '--format=%an%n%cn%n%B', c)}\n${added}`)) found.push({ rule: 'personal-denylist', where: id });
  }
  found.push(...gitleaks(['dir', '.'], messages).map((f) => ({ ...f, where: `${f.where}（コミット文の行）` })));
  return { count: commits.length, found };
}

// 手元のファイルだけで判定できる項目に限るので、トークンは要らない。
function scorecard(dir) {
  // Windows版 5.7.0 はワークフローを読めず「対象なし」と誤るので、使わない。
  if (process.platform === 'win32') return null;
  if (spawnSync('scorecard', ['version']).error) {
    if (IN_CI) throw new Error('scorecard が見つかりません。');
    return null;
  }
  const j = JSON.parse(run('scorecard', [`--local=${dir}`, `--checks=${CHECKS.join(',')}`, '--format=json']));
  const scores = Object.fromEntries(j.checks.map((c) => [c.name, c.score]));
  const missing = CHECKS.filter((c) => !(c in scores));
  if (missing.length) throw new Error(`scorecard が判定しなかった項目: ${missing.join(', ')}`);
  return { score: j.score, scores, version: j.scorecard.version };
}

function report(found) {
  for (const f of found) {
    console.log(`  ✗ ${f.rule}  ${f.where}`);
    if (IN_CI) console.log(`::error::${f.rule} ${f.where}`);
  }
}

function check(mode) {
  const staged = mode === 'staged';
  const dir = exportTree(staged ? undefined : 'HEAD');
  const found = scanTree(dir);
  if (staged) {
    const ids = [git('var', 'GIT_AUTHOR_IDENT'), git('var', 'GIT_COMMITTER_IDENT')];
    if (ids.some((i) => !NOREPLY.test(/<(.*)>/.exec(i)[1]))) {
      found.push({ rule: 'personal-commit-email', where: 'git config user.email が noreply ではありません' });
    }
  } else {
    if (mode === 'all') {
      const r = scanCommits('HEAD');
      console.log(`基準点より後のコミット: ${r.count}件を検査`);
      found.push(...r.found);
    }
    const sc = scorecard(dir);
    if (!sc) console.log('Scorecard: 未導入、またはWindowsのため省略（CIでは必ず実行）');
    else {
      for (const c of CHECKS) console.log(`Scorecard ${c}: ${sc.scores[c] < 0 ? '対象なし' : `${sc.scores[c]}/10`}${ADVISORY.includes(c) ? '（参考）' : ''}`);
      for (const c of REQUIRED) if (sc.scores[c] >= 0 && sc.scores[c] < 10) found.push({ rule: 'scorecard', where: `${c} が ${sc.scores[c]}/10` });
    }
  }
  console.log(`個人用の禁止語: ${words.length ? `${words.length}件を照合` : '未設定（本名などの単独の語は検出できません）'}`);
  report(found);
  console.log(found.length ? `NG: ${found.length}件。値は表示していません。直し方は security/README.md` : 'OK: 検出なし');
  return found.length ? 1 : 0;
}

const COLUMNS = ['recorded_at', 'label', 'commit', 'commit_date', 'secrets', 'personal', 'new_commits', 'new_commit_findings', 'score', ...CHECKS, 'tools'];
const LABEL = {
  secrets: '秘密情報（件）', personal: '個人情報（件）', new_commit_findings: '基準点より後のコミットの検出（件）', score: 'Scorecard 採用項目の総合点',
};
const COMPARED = ['secrets', 'personal', 'new_commit_findings', 'score', ...CHECKS];

function measure(ref) {
  const dir = exportTree(ref);
  const found = scanTree(dir);
  const personal = found.filter((f) => f.rule.startsWith('personal-')).length;
  const commits = scanCommits(ref);
  const sc = scorecard(dir);
  const short = git('rev-parse', '--short=7', `${ref}^{commit}`);
  return {
    recorded_at: `${new Date().toISOString().slice(0, 16)}Z`,
    label: ref === 'HEAD' ? short : ref.replace(/[^\w./-]/g, '_'),
    commit: short,
    commit_date: git('show', '-s', '--format=%cs', `${ref}^{commit}`),
    secrets: found.length - personal,
    personal,
    new_commits: commits.count,
    new_commit_findings: commits.count ? commits.found.length : '',
    score: sc?.score ?? '',
    ...Object.fromEntries(CHECKS.map((c) => [c, !sc || sc.scores[c] < 0 ? '' : sc.scores[c]])),
    // 道具やルールを変えると件数も変わるので、比較できる条件を残す。
    tools: `gitleaks-${run('gitleaks', ['version']).trim()}/rules-${git('hash-object', CONFIG).slice(0, 7)}${sc ? `/scorecard-${sc.version}` : ''}${words.length ? '/denylist' : ''}`,
  };
}

function change(key, a, b) {
  if (a === '' || b === '') return '比較なし';
  const d = Math.round((b - a) * 10) / 10;
  if (!d) return '変化なし';
  const lowerIsBetter = ['secrets', 'personal', 'new_commit_findings'].includes(key);
  return `${d > 0 ? '+' : ''}${d} ${(d < 0) === lowerIsBetter ? '改善' : '悪化'}`;
}

function markdown(rows) {
  const show = (v) => (v === '' || v === undefined ? '-' : v);
  const now = rows.at(-1);
  const prev = rows.at(-2);
  const recent = rows.slice(-20);
  const chart = (title, key, max) => {
    const r = recent.filter((x) => x[key] !== '');
    if (r.length < 2) return [];
    return ['```mermaid', 'xychart-beta', `  title "${title}"`, `  x-axis [${r.map((x) => `"${x.label}"`).join(', ')}]`,
      `  y-axis "${title}" 0 --> ${max ?? Math.max(1, ...r.map((x) => +x[key]))}`, `  line [${r.map((x) => x[key]).join(', ')}]`, '```', ''];
  };
  const out = ['# セキュリティ評価の推移', '', `最新: \`${now.label}\`（${now.recorded_at}）。全記録は [history.csv](history.csv)。`, '',
    '## 前回との差', ''];
  if (!prev) out.push('まだ1回分だけです。次回の記録から差を表示します。', '');
  else {
    if (prev.tools !== now.tools) out.push('> 検査の道具かルールが前回と違います。件数の差は、中身の変化とは限りません。', '');
  }
  out.push(`| 項目 | 前回${prev ? ` \`${prev.label}\`` : ''} | 今回 \`${now.label}\` | 変化 |`, '|---|---|---|---|');
  for (const k of COMPARED) out.push(`| ${LABEL[k] ?? k} | ${show(prev?.[k])} | ${show(now[k])} | ${prev ? change(k, prev[k], now[k]) : '-'} |`);
  out.push('', '`-` は対象なし、または未測定です。', '', '## 推移（直近20回）', '',
    ...chart('Scorecard score', 'score', 10), ...chart('Secrets', 'secrets'), ...chart('Personal data', 'personal'),
    '| 記録日時 | 対象 | コミット日 | 秘密情報 | 個人情報 | 新しいコミットの検出 | 総合点 |', '|---|---|---|---|---|---|---|',
    ...recent.toReversed().map((r) => `| ${r.recorded_at} | \`${r.label}\` | ${r.commit_date} | ${r.secrets} | ${r.personal} | ${show(r.new_commit_findings)} | ${show(r.score)} |`), '');
  return out.join('\n');
}

function record(args) {
  let out = 'security-report';
  const refs = [];
  while (args.length) {
    const a = args.shift();
    if (a === '--out') out = args.shift();
    else if (a.startsWith('-')) throw new Error(`使えない指定です: ${a}`);
    else refs.push(a);
  }
  if (!out) throw new Error('--out の後に保存先を指定してください。');
  out = resolve(START, out);
  mkdirSync(out, { recursive: true });
  const csv = join(out, 'history.csv');
  let rows = [];
  if (existsSync(csv)) {
    const [head, ...body] = lines(readFileSync(csv, 'utf8')).map((l) => l.split(','));
    rows = body.map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[head.indexOf(c)] ?? ''])));
  }
  for (const ref of refs.length ? refs : ['HEAD']) rows.push(measure(ref));
  writeFileSync(csv, `${[COLUMNS, ...rows.map((r) => COLUMNS.map((c) => r[c]))].map((r) => r.join(',')).join('\n')}\n`);
  const md = markdown(rows);
  writeFileSync(join(out, 'REPORT.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(`${join(out, 'REPORT.md')} と history.csv を更新しました（全${rows.length}回）。`);
  return 0;
}

const START = process.cwd();
const [mode, ...rest] = process.argv.slice(2);
try {
  // 下の階層から実行しても、リポジトリ全体を検査する。
  process.chdir(git('rev-parse', '--show-toplevel'));
  words = denylist();
  if (['staged', 'files', 'all'].includes(mode)) process.exitCode = check(mode);
  else if (mode === 'record') process.exitCode = record(rest);
  else throw new Error('使い方: node security/check.mjs staged | files | all | record [--out DIR] [REF...]');
} catch (e) {
  console.error(`検査を完了できませんでした: ${e.message}`);
  process.exitCode = 2;
}
