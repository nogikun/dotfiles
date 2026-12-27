// Claude Code の設定を、このリポジトリと ~/.claude/settings.json の間で同期する。
// macOS / Linux / Windows 共通:
//   node tools/claude/setup.js          リポジトリ → この PC (statusLine と mods/ も設定する)
//   node tools/claude/setup.js --save   この PC → リポジトリ (SHARED の項目だけ)
// 同じ項目はコピー元を優先し、コピー元にない項目は残す。そのため、項目の削除は同期されない。
const fs = require('fs');
const os = require('os');
const path = require('path');

// 公開リポジトリに保存してよい項目。env, hooks, permissions, autoMode などの
// 秘密情報や PC 固有の値を含みうるものと、PC ごとに変える model は入れない
const SHARED = [
  'modelSettings', 'agentPushNotifEnabled', 'enabledPlugins', 'extraKnownMarketplaces',
  'theme', 'tui', 'editorMode', 'viewMode', 'verbose', 'prefersReducedMotion',
  'spinnerVerbs', 'spinnerTipsEnabled', 'syntaxHighlightingDisabled', 'showTurnDuration', 'timeFormat',
];

const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const settingsFile = path.join(configDir, 'settings.json');
const sharedFile = path.join(__dirname, 'settings.json');
// Windows でも bash / cmd どちらから実行されても通るよう、スラッシュ区切りの絶対パスにする
const script = path.join(__dirname, 'statusline.js').replace(/\\/g, '/');

// 読めない JSON なら例外で止まり、どちらのファイルも書き換えない
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

// オブジェクトは 1 段だけマージし、片方にしかないプラグインなどを残す
const merge = (to, from) => {
  for (const key of SHARED) {
    const value = from[key];
    if (value === undefined) continue;
    to[key] = value && typeof value === 'object' && !Array.isArray(value) ? { ...to[key], ...value } : value;
  }
  return to;
};

// 認証情報やこの PC のパスを含みうるマーケットプレイスは、公開リポジトリに保存しない
const isPublicSource = ({ source: s } = {}) => {
  if (!s || s.headers) return false;
  if (s.source === 'github') return true;
  return s.source === 'git' && /^https:\/\/[^/@?#]+\/[^@?#]*$/.test(s.url);
};

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--save')) {
  console.error('使い方: node tools/claude/setup.js [--save]');
  process.exit(1);
}

if (args.includes('--save')) {
  const local = read(settingsFile);
  // 自作のスキルは https://github.com/nogikun/skills で管理する
  delete local.extraKnownMarketplaces?.nogikun;
  for (const id of Object.keys(local.enabledPlugins || {})) if (id.endsWith('@nogikun')) delete local.enabledPlugins[id];
  const markets = Object.entries(local.extraKnownMarketplaces || {});
  local.extraKnownMarketplaces = Object.fromEntries(markets.filter(([, market]) => isPublicSource(market)));
  for (const [name, market] of markets) {
    if (isPublicSource(market)) continue;
    for (const id of Object.keys(local.enabledPlugins || {})) if (id.endsWith(`@${name}`)) delete local.enabledPlugins[id];
    console.warn(`⚠️ マーケットプレイス ${name} とそのプラグインは公開できない可能性があるため、保存しません。`);
  }
  write(sharedFile, merge(read(sharedFile), local));
  console.log(`💾 ${settingsFile} -> ${sharedFile}`);
  console.log('   git diff で、公開してよい内容か、古い値に戻った項目がないかを確認してからコミットしてください。');
} else {
  const settings = merge(fs.existsSync(settingsFile) ? read(settingsFile) : {}, read(sharedFile));
  // ほかのツールが設定した statusLine は、連携が切れないように残す
  const current = settings.statusLine?.command;
  const keepStatusLine = Boolean(current) && !/[\\/]tools[\\/]claude[\\/]statusline\.js"?$/.test(current);
  if (!keepStatusLine) settings.statusLine = { type: 'command', command: `node "${script}"` };
  // mods/ の各 mod を読み込ませる。ほかで追加されたフォルダーは残し、
  // 以前この処理が登録したもの (移動前の場所や、消した mod) は入れ直す
  const modsDir = path.join(__dirname, 'mods');
  const mods = (fs.existsSync(modsDir) ? fs.readdirSync(modsDir) : [])
    .map((name) => path.join(modsDir, name))
    .filter((dir) => fs.existsSync(path.join(dir, '.claude-plugin', 'plugin.json')));
  const loaded = (settings.env?.CLAUDE_CODE_PLUGIN_DIRS || '').split(path.delimiter)
    .filter((dir) => dir && !/[\\/]tools[\\/]claude[\\/]mods[\\/][^\\/]+[\\/]?$/.test(dir));
  settings.env = {
    ...settings.env,
    CLAUDE_CODE_PLUGIN_DIRS: [...new Set([...loaded, ...mods])].join(path.delimiter),
  };
  fs.mkdirSync(configDir, { recursive: true });
  if (fs.existsSync(settingsFile)) fs.copyFileSync(settingsFile, `${settingsFile}.bak`);
  write(settingsFile, settings);
  console.log(`🔗 Claude Code settings -> ${settingsFile}`);
  if (keepStatusLine) console.warn(`⚠️ 既存の statusLine を残しました: ${current}\n   置き換えるには、${settingsFile} の statusLine を消して再実行してください。`);
  else console.log(`🔗 Claude Code statusLine -> ${script}`);
  console.log(`🔗 Claude Code mods -> ${modsDir}`);
}
