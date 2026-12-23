#!/usr/bin/env node
// 使い方は security/README.md
//   node security/check.mjs staged                     コミット直前の内容を検査
//   node security/check.mjs all                        HEAD と、基準点より後の全コミットを検査
//   node security/check.mjs record [--out DIR] [REF..] 評価を記録し、前回との比較レポートを作る
// 見つけた値そのものは表示しない（CIのログは公開されるため）。
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = join(HERE, '..', '.gitleaks.toml');
const IN_CI = process.env.GITHUB_ACTIONS === 'true';
// 個人のdotfilesで意味がある項目だけ。外した項目と理由は README を参照。
const REQUIRED = ['Binary-Artifacts', 'Dangerous-Workflow', 'Pinned-Dependencies', 'Token-Permissions', 'Vulnerabilities'];
const ADVISORY = ['License', 'Security-Policy'];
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

// ref を省くと、いまのインデックス（コミットされる内容）を書き出す。サブモジュールの中身は含まない。
function exportTree(ref) {
  const dir = join(tmp, `tree${++seq}`);
  mkdirSync(dir);
  const env = { ...process.env };
  if (ref) {
    env.GIT_INDEX_FILE = join(tmp, `index${seq}`);
    run('git', ['read-tree', ref], { env });
  }
  run('git', ['checkout-index', '-a', `--prefix=${dir.replaceAll('\\', '/')}/`], { env });
  return dir;
}

function gitleaks(args, cwd) {
  const out = join(tmp, `leaks${++seq}.json`);
  run('gitleaks', [...args, '--config', CONFIG, '--redact=100', '--no-banner', '--exit-code', '0', '-f', 'json', '-r', out], { cwd });
  return JSON.parse(readFileSync(out, 'utf8')).map((f) => ({
    rule: f.RuleID, where: `${f.Commit ? `${f.Commit.slice(0, 7)} ` : ''}${f.File}:${f.StartLine}`,
  }));
}

// 本名など、公開の設定ファイルに書けない語。.git の中かCIのsecretに置く。
function denylist() {
  const file = git('rev-parse', '--git-path', 'info/pii-denylist');
  return lines(`${process.env.PII_DENYLIST ?? ''}\n${existsSync(file) ? readFileSync(file, 'utf8') : ''}`).map((w) => w.toLowerCase());
}
const hits = (text, words) => words.some((w) => text.toLowerCase().includes(w));

function scanTree(dir, words) {
  const found = gitleaks(['dir', '.'], dir);
  if (words.length) {
    for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!e.isFile()) continue;
      const path = join(e.parentPath ?? e.path, e.name);
      const name = relative(dir, path);
      if (hits(name, words)) found.push({ rule: 'personal-denylist', where: '（ファイル名）' });
      readFileSync(path, 'utf8').split('\n').forEach((l, i) => {
        if (hits(l, words)) found.push({ rule: 'personal-denylist', where: `${hits(name, words) ? '（伏せたファイル名）' : name}:${i + 1}` });
      });
    }
  }
  return found;
}

// 基準点より後のコミット。途中で消した値も、作者のメールも対象にする。
function scanCommits(ref, words) {
  const known = lines(readFileSync(join(HERE, 'baseline.txt'), 'utf8')).filter((l) => !l.startsWith('#'))
    .filter((sha) => spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`]).status === 0);
  const range = [ref, ...(known.length ? ['--not', ...known] : [])];
  const commits = lines(git('rev-list', ...range));
  if (!commits.length) return { count: 0, found: [] };
  const found = gitleaks(['git', '.', `--log-opts=${range.join(' ')}`], git('rev-parse', '--show-toplevel'));
  for (const c of commits) {
    const id = c.slice(0, 7);
    const mails = lines(git('show', '-s', '--format=%ae%n%ce', c));
    if (mails.some((m) => !NOREPLY.test(m))) found.push({ rule: 'personal-commit-email', where: `${id}（作者またはコミッター）` });
    if (words.length && hits(git('show', '--format=%an%n%cn%n%B', c), words)) found.push({ rule: 'personal-denylist', where: id });
  }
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
  return { score: j.score, scores };
}

function report(found) {
  for (const f of found) {
    console.log(`  ✗ ${f.rule}  ${f.where}`);
    if (IN_CI) console.log(`::error::${f.rule} ${f.where}`);
  }
}

function check(mode) {
  const words = denylist();
  const staged = mode === 'staged';
  const dir = exportTree(staged ? undefined : 'HEAD');
  const found = scanTree(dir, words);
  if (staged) {
    const ids = [git('var', 'GIT_AUTHOR_IDENT'), git('var', 'GIT_COMMITTER_IDENT')];
    if (ids.some((i) => !NOREPLY.test(/<(.*)>/.exec(i)[1]))) {
      found.push({ rule: 'personal-commit-email', where: 'git config user.email が noreply ではありません' });
    }
  } else {
    // PRではGitHubが作る仮のマージではなく、PR側の先端を見る。
    const r = scanCommits(process.env.HISTORY_REF || 'HEAD', words);
    console.log(`基準点より後のコミット: ${r.count}件を検査`);
    found.push(...r.found);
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

function measure(ref, words) {
  const dir = exportTree(ref);
  const found = scanTree(dir, words);
  const personal = found.filter((f) => f.rule.startsWith('personal-')).length;
  const commits = scanCommits(ref, words);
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
    tools: `gitleaks-${run('gitleaks', ['version']).trim()}/rules-${git('hash-object', CONFIG).slice(0, 7)}${words.length ? '/denylist' : ''}`,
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
    else refs.push(a);
  }
  if (!out) throw new Error('--out の後に保存先を指定してください。');
  mkdirSync(out, { recursive: true });
  const csv = join(out, 'history.csv');
  let rows = [];
  if (existsSync(csv)) {
    const [head, ...body] = lines(readFileSync(csv, 'utf8')).map((l) => l.split(','));
    rows = body.map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[head.indexOf(c)] ?? ''])));
  }
  const words = denylist();
  for (const ref of refs.length ? refs : ['HEAD']) rows.push(measure(ref, words));
  writeFileSync(csv, `${[COLUMNS, ...rows.map((r) => COLUMNS.map((c) => r[c]))].map((r) => r.join(',')).join('\n')}\n`);
  const md = markdown(rows);
  writeFileSync(join(out, 'REPORT.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(`${join(out, 'REPORT.md')} と history.csv を更新しました（全${rows.length}回）。`);
  return 0;
}

const [mode, ...rest] = process.argv.slice(2);
try {
  if (mode === 'staged' || mode === 'all') process.exitCode = check(mode);
  else if (mode === 'record') process.exitCode = record(rest);
  else throw new Error('使い方: node security/check.mjs staged | all | record [--out DIR] [REF...]');
} catch (e) {
  console.error(`検査を完了できませんでした: ${e.message}`);
  process.exitCode = 2;
}
