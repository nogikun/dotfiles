"""ツール選択の画面を、本物の端末 (Windows は ConPTY) でキーを送って確かめる。

  python3 scripts/select_tools_test.py          偽の brew / winget で、選んだものだけが渡るかを調べる
  python3 scripts/select_tools_test.py real     本物のセットアップを最後まで動かす。ツールが入るので CI 用

Windows では pip install pywinpty が必要。
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WINDOWS = os.name == "nt"
sys.stdout.reconfigure(encoding="utf-8")


class Terminal:
    """コマンドを端末の中で動かし、出力を裏で読み続ける。"""

    def __init__(self, cmd, env):
        self.out = ""
        if WINDOWS:
            from winpty import PtyProcess

            self.proc = PtyProcess.spawn(cmd, env=env, dimensions=(50, 120))
        else:
            import pty

            self.fd, child = pty.openpty()
            self.proc = subprocess.Popen(cmd, env=env, stdin=child, stdout=child, stderr=child, start_new_session=True)
            os.close(child)
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        while True:
            try:
                data = self.proc.read(4096) if WINDOWS else os.read(self.fd, 4096).decode("utf-8", "replace")
            except (EOFError, OSError):
                return
            if not data and not WINDOWS:
                return
            self.out += data

    def wait_for(self, text, timeout):
        end = time.time() + timeout
        while text not in self.out:
            if time.time() > end or self.exit_code() is not None:
                raise AssertionError(f"{text!r} が表示されません:\n{self.text()[-3000:]}")
            time.sleep(0.03)
        time.sleep(0.3)

    def send(self, keys):
        self.proc.write(keys) if WINDOWS else os.write(self.fd, keys.encode())
        time.sleep(0.1)

    def exit_code(self):
        if WINDOWS:
            return None if self.proc.isalive() else self.proc.exitstatus
        return self.proc.poll()

    def finish(self, timeout):
        end = time.time() + timeout
        while self.exit_code() is None:
            if time.time() > end:
                raise AssertionError(f"終わりません:\n{self.text()[-3000:]}")
            time.sleep(0.05)
        time.sleep(0.2)
        return self.exit_code()

    def text(self):
        return re.sub(r"\x1b\[[?0-9;]*[a-zA-Z]|\x1b\][^\x07]*\x07", "", self.out)


UP, DOWN, SPACE, ENTER = "\x1b[A", "\x1b[B", " ", "\r"


def keys_test():
    d = tempfile.mkdtemp()
    log = os.path.join(d, "log")

    def fake(name, body):
        path = os.path.join(d, name)
        with open(path, "w", newline="") as f:
            f.write(body)
        os.chmod(path, 0o755)

    if WINDOWS:
        tools = ["BurntSushi.ripgrep.MSVC", "charmbracelet.glow", "Gitleaks.Gitleaks", "JanDeDobbeleer.OhMyPosh"]
        installed = "".join(f'if "%3"=="{i}" exit /b 0\r\n' for i in ["Git.Git", "GitHub.cli", "Task.Task"])
        fake("winget.cmd", f'@echo off\r\nif "%1"=="install" goto install\r\n{installed}exit /b 1\r\n:install\r\n>>"{log}" echo %3\r\nexit /b 0\r\n')
        env = {**os.environ, "PATH": d + os.pathsep + os.environ["PATH"]}
        cmd = ["pwsh", "-NoProfile", "-File", os.path.join(ROOT, "windows", "select-tools.ps1")]
    else:
        tools = ["fzf", "bat", "eza", "gitleaks"]
        for name in ["stow", "fd", "direnv", "node"]:
            fake(name, "#!/bin/sh\n")
        fake("brew", f'#!/bin/sh\n[ -n "$HOMEBREW_NO_ASK" ] || exit 9\nshift\nfor a; do echo "$a" >> "{log}"; done\n')
        env = {"PATH": f"{d}:/usr/bin:/bin", "HOME": d, "TERM": "xterm-256color", "LANG": "en_US.UTF-8"}
        cmd = ["/bin/bash", os.path.join(ROOT, "scripts", "select-tools.sh")]

    cases = [
        ("Enter だけなら、すべて入る", [ENTER], tools),
        ("先頭を外す", [SPACE, ENTER], tools[1:]),
        ("下に動いて外す", [DOWN, SPACE, ENTER], tools[:1] + tools[2:]),
        ("上に動くと末尾に回る", [UP, SPACE, ENTER], tools[:-1]),
        ("末尾から下で先頭に回る", [DOWN] * 4 + [SPACE, ENTER], tools[1:]),
        ("2回押すと元に戻る", [SPACE, SPACE, ENTER], tools),
        ("すべて外すと、何も入れない", [SPACE, DOWN] * 4 + [ENTER], []),
        ("ほかのキーは無視する", ["x", "1", ENTER], tools),
    ]
    failed = 0
    for name, keys, want in cases:
        open(log, "w").close()
        t = Terminal(cmd, env)
        t.wait_for(tools[-1], 60)
        for key in keys:
            t.send(key)
        code = t.finish(30)
        with open(log) as f:
            got = f.read().split()
        ok = code == 0 and got == want
        failed += not ok
        print("ok  " if ok else "FAIL", name, got, "" if ok else f"exit={code}\n{t.text()[-1500:]}")
    if WINDOWS:
        open(log, "w").close()
        t = Terminal(cmd, env)
        t.wait_for(tools[-1], 60)
        t.send("\x03")
        code = t.finish(30)
        with open(log) as f:
            ok = code != 0 and not f.read()
        failed += not ok
        print("ok  " if ok else "FAIL", "Ctrl+C で、何も入れずに止まる", "" if ok else f"exit={code}\n{t.text()[-1500:]}")
    else:
        open(log, "w").close()
        t = Terminal(cmd, env)
        t.wait_for(tools[-1], 60)
        t.send("\x1b" + ENTER)
        code = t.finish(30)
        with open(log) as f:
            ok = code == 0 and f.read().split() == tools
        failed += not ok
        print("ok  " if ok else "FAIL", "Esc の直後の Enter でも確定する")
        open(log, "w").close()
        r = subprocess.run(cmd, env=env, stdin=subprocess.DEVNULL, capture_output=True)
        with open(log) as f:
            ok = r.returncode == 0 and not f.read()
        failed += not ok
        print("ok  " if ok else "FAIL", "対話できない環境では、何も入れない")
        fake("brew", "#!/bin/sh\nexit 3\n")
        t = Terminal(cmd, env)
        t.wait_for(tools[-1], 60)
        t.send(ENTER)
        ok = t.finish(30) == 1 and "もう一度実行すると" in t.text()
        failed += not ok
        print("ok  " if ok else "FAIL", "brew が失敗したら、やり直し方を出して止まる")
    shutil.rmtree(d, ignore_errors=True)
    return failed


def real_test():
    env = dict(os.environ)
    if WINDOWS:
        t = Terminal(["pwsh", "-NoProfile", "-File", os.path.join(ROOT, "windows", "setup.ps1")], env)
        if not shutil.which("oh-my-posh"):
            t.wait_for("[y/N]", 60)
            t.send("y\r")
    else:
        # setup.sh は最後に $SHELL を開くので、すぐ終わるものに替える
        d = tempfile.mkdtemp()
        env["SHELL"] = os.path.join(d, "zsh")
        with open(env["SHELL"], "w") as f:
            f.write("#!/bin/sh\n")
        os.chmod(env["SHELL"], 0o755)
        t = Terminal(["/bin/bash", os.path.join(ROOT, "macos" if sys.platform == "darwin" else "linux", "setup.sh")], env)
    t.wait_for("Enter:", 300)
    t.send(ENTER)
    code = t.finish(600)
    print(t.text()[-6000:])
    return code


try:
    code = real_test() if sys.argv[1:] == ["real"] else keys_test()
except AssertionError as e:
    # CI の画面に、理由をそのまま出す
    if os.environ.get("GITHUB_ACTIONS"):
        print("::error::" + str(e).replace("%", "%25").replace("\r", "").replace("\n", "%0A"))
    raise
sys.exit(code)
