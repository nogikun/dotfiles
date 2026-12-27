---
name: claude-settings
description: この dotfiles で管理している Claude Code の設定 (プラグイン、テーマ、statusLine) を、この PC に適用する、この PC の変更を dotfiles に保存してほかの PC と共有する、statusLine の見た目を改善する。「Claude の設定を適用して」「設定を同期して」「この設定をほかの PC でも使いたい」「今の設定を保存して」「statusLine を変えて」と言われたときに使う。
---

# Claude Code の設定の同期

コマンドはリポジトリのルートで実行する。node が必要。

| ファイル | 役割 |
| --- | --- |
| `tools/claude/settings.json` | PC 間で共有する設定 |
| `tools/claude/statusline.js` | statusLine の表示。各 PC が直接参照する |
| `tools/claude/mods/` | Claude Code の画面を拡張する mod。`agent-tree` は、今の作業とサブエージェントごとの使用率をプロンプトの下に出す |
| `tools/claude/setup.js` | 同期スクリプト。共有する項目は `SHARED` で決まる |

依頼の内容から、適用・保存・statusLine の改善のどれかを選ぶ。「同期して」だけで、この PC に未保存の変更があるか分からないときは、先に下の「違いを見る」を行い、どちらを優先するかユーザーに確認する。

## 違いを見る

どちらのファイルも書き換えずに、項目ごとの違いを出す。

```sh
node -e 'const fs=require("fs"),p=require("path"),r=f=>JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")),a=r("tools/claude/settings.json"),b=r(p.join(process.env.CLAUDE_CONFIG_DIR||p.join(require("os").homedir(),".claude"),"settings.json"));for(const k of ["theme","tui",...Object.keys(a)])if(JSON.stringify(a[k])!==JSON.stringify(b[k]))console.log(k,{repo:a[k],pc:b[k]})'
```

## 適用する (dotfiles → この PC)

1. `git status -sb` を見る。main 以外のブランチにいるか未コミットの変更があれば、切り替えたり消したりせず、ユーザーに伝える。
2. `git pull --ff-only`
3. 「違いを見る」を実行する。この PC だけの変更が上書きされるなら、適用する前にユーザーに確認する。
4. `node tools/claude/setup.js` を実行する。元の設定は `~/.claude/settings.json.bak` に残る (次の実行で上書きされる)。
5. 変わった項目を報告する。プラグインや mod が増えたときは、Claude Code の再起動が必要なことも伝える。

statusLine はこのリポジトリのファイルを直接参照するので、`statusline.js` がないブランチに切り替えると表示されなくなる。

## 保存する (この PC → dotfiles)

1. `git pull --ff-only` で最新にする。ここで引数なしの `setup.js` は実行しない。保存したい変更がリポジトリの値で上書きされる。
2. `node tools/claude/setup.js --save`
3. `git diff tools/claude/settings.json` を読む。
   - ユーザーが意図していない項目が古い値に戻っていたら、その項目だけリポジトリ側の値に直す。
   - このリポジトリは公開されている。トークン、社内の URL、個人情報があれば保存をやめて伝える。
4. 差分を見せ、コミットと push はユーザーの了承を得てから行う。
5. ほかの PC では「適用する」を行うように伝える。

共有したい項目が保存されないときは、`setup.js` の `SHARED` に追加する。`env`、`hooks`、`permissions`、`autoMode` は、秘密情報や PC 固有の値を含みうるので追加しない。`model` は PC ごとに決め、`nogikun` のプラグインは nogikun/skills で管理するので、どちらも共有しない。

プラグインの削除は同期されない。使うのをやめるときは、`enabledPlugins` の値を `false` にする。

## statusLine を改善する

1. `tools/claude/statusline.js` を編集する。使えるデータは https://code.claude.com/docs/en/statusline で確認する。値は存在しないことも `null` のこともある。
2. データがある場合とない場合の両方で、エラーにならないことを確かめる。

   ```sh
   echo '{"model":{"display_name":"Opus"},"effort":{"level":"high"},"context_window":{"used_percentage":42},"rate_limits":{"five_hour":{"used_percentage":90,"resets_at":1893456000}}}' | node tools/claude/statusline.js
   echo '{}' | node tools/claude/statusline.js
   ```

3. 表示のたびに実行されるので、通信や重い処理は入れない。
4. この PC には次の表示更新から反映される。ほかの PC には、コミットして push したものを `git pull` すれば届く。
