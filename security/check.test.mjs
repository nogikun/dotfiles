// 実行: node --test security/check.test.mjs
// 偽の値は実行時に組み立てる。そのまま書くと、このファイル自体が検出される。
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CHECK = join(dirname(fileURLToPath(import.meta.url)), 'check.mjs');
const OK_MAIL = '1+dev@users.noreply.github.com';
const BAD_MAIL = ['taro', 'school.ac.jp'].join('@');
const UUID = ['3f2b8c1d', '9a4e', '4c7b', '8d21', '5e6f7a8b9c0d'].join('-');
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'dotsec-test-'));
  dirs.push(dir);
  // フックやCIから呼ばれたときの設定を持ち込まない。
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|GITHUB_|HISTORY_REF|PII_)/.test(k)));
  const git = (...a) => {
    const r = spawnSync('git', a, { cwd: dir, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'dev');
  git('config', 'user.email', OK_MAIL);
  git('config', 'core.autocrlf', 'false');
  git('config', 'core.hooksPath', '.no-hooks');
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
    git('add', '-A', '-f');
  };
  const commit = (m = 'x') => git('commit', '-q', '--allow-empty', '-m', m);
  const run = (args, extra = {}) => new Promise((done) => {
    execFile(process.execPath, [CHECK, ...args], { cwd: dir, env: { ...env, ...extra } }, (e, out, err) => done({ code: e ? e.code : 0, out: out + err }));
  });
  write('ok.zsh', 'export PATH="$HOME/bin:$PATH"\nssh git@github.com\n# /Users/<name>/ と user@example.com は見本\n');
  return { dir, git, write, commit, run };
}

describe('check.mjs', { concurrency: 4 }, () => {
test('問題のない内容は通る', async () => {
  const r = await repo().run(['staged']);
  assert.equal(r.code, 0, r.out);
});

const cases = {
  'uuid-credential': ['mcp.json', `{"args": ["${UUID}"]}`, UUID],
  'cli-key-argument': ['mcp.json', `{"args": [\n  "--key",\n  "${'abcd1234'.repeat(3)}"\n]}`, 'abcd1234'],
  'github-pat': ['a.sh', `T=${'ghp' + '_'}${'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5'}`, 'aB3dE5gH7'],
  'personal-home-path': ['.zshrc', `export PATH="/Users/${'yamada' + 'taro'}/bin:$PATH"`, 'yamadataro'],
  'personal-email': ['a.txt', BAD_MAIL, BAD_MAIL],
  'personal-phone-jp': ['a.txt', `tel ${['090', '1234', '5678'].join('-')}`, '1234-5678'],
  'personal-postal-jp': ['a.txt', `${'〒'}100-${'0001'}`, '100-0001'],
  'sensitive-file': ['macos/wezterm/.config/gh/hosts.yml', 'github.com:\n', null],
};
for (const [rule, [file, text, secret]] of Object.entries(cases)) {
  test(`${rule} を検出し、値は表示しない`, async () => {
    const t = repo();
    t.write(file, text);
    const r = await t.run(['staged']);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(rule));
    if (secret) assert.ok(!r.out.includes(secret), '値が出力に含まれている');
  });
}

test('Windows、WSL、Linux のホームも検出する', async () => {
  for (const p of [`C:\\Users\\${'yamada'}\\x`, `C:\\\\Users\\\\${'yamada'}\\\\x`, `/mnt/c/Users/${'yamada'}/x`, `/home/${'yamada'}/x`]) {
    const t = repo();
    t.write('a.txt', `x="${p}"`);
    assert.match((await t.run(['staged'])).out, /personal-home-path/, p);
  }
});

test('noreply でないメールのコミットを止める', async () => {
  const t = repo();
  t.git('config', 'user.email', BAD_MAIL);
  const r = await t.run(['staged']);
  assert.equal(r.code, 1);
  assert.match(r.out, /personal-commit-email/);
  assert.ok(!r.out.includes(BAD_MAIL));
});

test('後のコミットで消した値と、過去の作者メールを履歴から検出する', async () => {
  const t = repo();
  t.write('a.json', `"${UUID}"`);
  t.commit();
  t.git('rm', '-q', '-f', 'a.json');
  t.git('config', 'user.email', BAD_MAIL);
  t.commit();
  const r = await t.run(['all']);
  assert.equal(r.code, 1);
  assert.match(r.out, /uuid-credential {2}[0-9a-f]{7} a\.json/);
  assert.match(r.out, /personal-commit-email/);
  assert.ok(!r.out.includes(UUID) && !r.out.includes(BAD_MAIL));
});

test('禁止語を内容、ファイル名、コミット文から検出し、語は表示しない', async () => {
  const t = repo();
  t.write('Yamada.txt', 'by YAMADA');
  t.commit('from yamada');
  const r = await t.run(['all'], { PII_DENYLIST: '\nyamada\n' });
  assert.equal(r.code, 1);
  assert.equal(r.out.match(/personal-denylist/g).length, 3, r.out);
  assert.ok(!/yamada/i.test(r.out));
});

test('記録を追記し、前回との差を出す', async () => {
  const t = repo();
  t.write('a.json', `"${UUID}"`);
  t.commit();
  t.git('tag', 'before');
  t.git('rm', '-q', '-f', 'a.json');
  t.commit();
  assert.equal((await t.run(['record', '--out', 'r', 'before'])).code, 0);
  const r = await t.run(['record', '--out', 'r', 'HEAD']);
  assert.equal(r.code, 0, r.out);
  const csv = readFileSync(join(t.dir, 'r/history.csv'), 'utf8');
  assert.equal(csv.trim().split('\n').length, 3);
  const md = readFileSync(join(t.dir, 'r/REPORT.md'), 'utf8');
  assert.match(md, /秘密情報（件） \| 1 \| 0 \| -1 改善/);
  assert.ok(!(csv + md).includes(UUID));
});

test('道具がなければ、合格にせずエラーで止める', async () => {
  const t = repo();
  const r = await t.run(['staged'], { PATH: '', Path: '' });
  assert.equal(r.code, 2, r.out);
});
});
