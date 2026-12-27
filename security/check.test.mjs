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
  const run = (args, extra = {}, sub = '.') => new Promise((done) => {
    execFile(process.execPath, [CHECK, ...args], { cwd: join(dir, sub), env: { ...env, ...extra } }, (e, out, err) => done({ code: e ? e.code : 0, out: out + err }));
  });
  write('ok.zsh', 'export PATH="$HOME/bin:$PATH"\nssh git@github.com\n# /Users/<name>/ と user@example.com は見本\n');
  return { dir, git, write, commit, run };
}

describe('check.mjs', { concurrency: true }, () => {
test('問題のない内容は通る', async () => {
  const r = await repo().run(['staged']);
  assert.equal(r.code, 0, r.out);
});

const cases = {
  'uuid-credential': ['mcp.json', `{"args": ["${UUID}"]}`, UUID],
  'cli-key-argument': ['mcp.json', `{"args": [\n  "--key",\n  "${'abcd1234'.repeat(3)}"\n]}`, 'abcd1234'],
  'github-pat': ['a.sh', `T=${'ghp' + '_'}${'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5'}`, 'aB3dE5gH7'],
  'url-password': ['a.sh', `D=postgres://app:${'hunter' + '22'}@db/x`, 'hunter22'],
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
  for (const p of [`C:\\Users\\${'yamada'}\\x`, `C:\\\\Users\\\\${'yamada'}\\\\x`, `/mnt/c/Users/${'yamada'}/x`, `/home/${'yamada'}/x`,
    `/c/Users/${'yamada'}/x`, `/cygdrive/c/Users/${'yamada'}/x`, `\\\\wsl.localhost\\Ubuntu\\home\\${'yamada'}\\x`, `.claude/projects/-Users-${'yamada'}-dev`]) {
    const t = repo();
    t.write('a.txt', `x="${p}"`);
    assert.match((await t.run(['staged'])).out, /personal-home-path/, p);
  }
});

test('よくある無害な内容は止めない', async () => {
  const t = repo();
  t.write('a.txt', ['icon@' + '2x.png', 'ssh pi@' + 'raspberrypi.local', 'curl --key ~/.ssh/client-key', '/home/' + 'ubuntu/x', 'https://example.com:8080?to=a@' + 'b.example.com', '/Users/' + 'your-name/x',
    'add-users-to-group', `  "guid": "{${UUID}}",`, ''].join('\n'));
  const r = await t.run(['staged']);
  assert.equal(r.code, 0, r.out);
});

test('キーが次の行にあっても検出する', async () => {
  const v = 'abcd1234'.repeat(3);
  for (const text of [`args:\n  - --key\n  - ${v}\n`, `x --key \\\n  ${v}\n`, `['--key', '${v}']`]) {
    const t = repo();
    t.write('a.yml', text);
    assert.match((await t.run(['staged'])).out, /cli-key-argument/, text);
  }
});

test('下の階層から実行しても、全体を検査する', async () => {
  const t = repo();
  t.write('sub/x', '');
  t.write('a.json', `"${UUID}"`);
  assert.equal((await t.run(['staged'], {}, 'sub')).code, 1);
});

test('UTF-16のファイルと、リンク先のパスを検査する', async () => {
  const t = repo();
  t.write('le.ps1', Buffer.from(`\ufeff"${UUID}"`, 'utf16le'));
  t.write('be.ps1', Buffer.from(`\ufeff"${UUID}"`, 'utf16le').swap16());
  t.write('target', `/Users/${'yamada'}/x`);
  const sha = spawnSync('git', ['hash-object', '-w', 'target'], { cwd: t.dir, encoding: 'utf8' }).stdout.trim();
  t.git('rm', '-q', '--cached', 'target');
  t.git('update-index', '--add', '--cacheinfo', `120000,${sha},link`);
  const r = await t.run(['staged']);
  for (const f of ['le.ps1', 'be.ps1', 'link']) assert.ok(r.out.includes(`${f}:1`), `${f}\n${r.out}`);
});

test('マージ、バイナリ扱いのファイル、コミット文に入った値も履歴から検出する', async () => {
  const t = repo();
  t.commit();
  t.git('checkout', '-q', '-b', 'side');
  t.commit();
  t.git('checkout', '-q', 'main');
  t.commit();
  t.git('merge', '-q', '--no-commit', '--no-ff', 'side');
  t.write('merged.json', `"${UUID}"`);
  t.commit('merge');
  t.git('rm', '-q', '-f', 'merged.json');
  t.write('zero.dat', `\0\n"${UUID}"\n`);
  t.commit();
  t.git('rm', '-q', '-f', 'zero.dat');
  t.commit(`note ${UUID}`);
  const r = await t.run(['all']);
  for (const w of ['merged.json', 'zero.dat', 'コミット文']) assert.ok(r.out.includes(w), `${w}\n${r.out}`);
  assert.ok(!r.out.includes(UUID));
});

test('履歴が欠けた複製では、合格にしない', async () => {
  const t = repo();
  t.commit();
  t.commit();
  t.git('config', '--unset', 'core.hooksPath'); // gitは、フック設定のある複製元を拒む
  t.git('clone', '-q', '--depth', '1', `file://${t.dir.replaceAll('\\', '/')}`, 'shallow');
  assert.equal((await t.run(['all'], {}, 'shallow')).code, 2);
});

test('ファイル名に入った値は伏せ、検出を消す設定は止める', async () => {
  const t = repo();
  t.write(`${BAD_MAIL}.pem`, 'x');
  t.write('yamada.sh', `"${UUID}"`);
  t.write('.gitleaksignore', 'x:y:1\n');
  const r = await t.run(['staged'], { PII_DENYLIST: 'yamada' });
  for (const w of ['sensitive-file', 'uuid-credential', 'gitleaksignore']) assert.ok(r.out.includes(w), r.out);
  assert.ok(!r.out.includes(BAD_MAIL) && !/yamada/i.test(r.out), r.out);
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
  // CI用の files は、いまのファイルだけを見る
  assert.equal((await t.run(['files'])).code, 0);
  t.write('b.json', `"${UUID}"`);
  t.commit();
  assert.equal((await t.run(['files'])).code, 1);
  t.git('rm', '-q', '-f', 'b.json');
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

test('禁止語を消したコミットと、名前を直したコミットは検出しない', async () => {
  const t = repo();
  t.write('a.txt', 'by yamada\n');
  t.write('yamada.txt', 'x\n');
  t.commit();
  t.write('a.txt', 'by me\n');
  t.git('mv', 'yamada.txt', 'me.txt');
  t.commit();
  const r = await t.run(['all'], { PII_DENYLIST: 'yamada' });
  assert.equal(r.out.match(/personal-denylist/g).length, 1, r.out); // 入れたコミットだけ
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
