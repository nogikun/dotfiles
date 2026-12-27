// このリポジトリの settings.json を ~/.claude/settings.json に反映し、statusLine を statusline.js に向ける。
// 同じキーはリポジトリ側を優先し、リポジトリにないキー (hooks, permissions など) はそのまま残す。
// リポジトリから消した項目は ~/.claude 側からは消えない。
// macOS / Linux / Windows 共通: node tools/claude/setup.js
const fs = require('fs');
const os = require('os');
const path = require('path');

const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const settingsFile = path.join(configDir, 'settings.json');
// Windows でも bash / cmd どちらから実行されても通るよう、スラッシュ区切りの絶対パスにする
const script = path.join(__dirname, 'statusline.js').replace(/\\/g, '/');

let settings = {};
if (fs.existsSync(settingsFile)) {
  // 読めない JSON なら例外で止まり、settings.json は書き換えない
  settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8').replace(/^﻿/, ''));
}

const managed = JSON.parse(fs.readFileSync(path.join(__dirname, 'settings.json'), 'utf8'));
for (const [key, value] of Object.entries(managed)) {
  // オブジェクトは 1 段だけマージし、この PC だけのプラグインなどを残す
  settings[key] = value && typeof value === 'object' && !Array.isArray(value)
    ? { ...settings[key], ...value }
    : value;
}

settings.statusLine = { type: 'command', command: `node "${script}"` };

fs.mkdirSync(configDir, { recursive: true });
fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
console.log(`🔗 Claude Code settings -> ${settingsFile}`);
console.log(`🔗 Claude Code statusLine -> ${script}`);
