#!/usr/bin/env python3
"""Push this project to Pras454/warrantyvault via the GitHub Contents API
(through the registered connector helper; no token handled here).
Prerequisite: the empty public repo must exist — the fine-grained PAT has
Contents+PR write but cannot create repositories (403 verified 2026-12-12).
"""
import base64, json, os, subprocess, sys, tempfile

ROOT = os.path.join(os.path.dirname(__file__), "..")
HELPER = os.path.expanduser("~/workspace/custom-connectors/custom.github/bin/gh.py")
REPO = "Pras454/warrantyvault"
FILES = ["README.md", "index.html", "package.json", ".gitignore",
         "contracts/WarrantyVault.sol", "contracts/MockUSDG.sol",
         "scripts/compile.js", "scripts/deploy.js", "scripts/make_video.py",
         "scripts/push_github.py", "test/warrantyvault.test.js",
         "docs/SUBMISSION.md", "docs/demo.mp4"]

def call(method, path, body=None):
    args = [HELPER, method, path]
    tmp = None
    if body is not None:
        fd, tmp = tempfile.mkstemp(suffix=".json"); os.write(fd, json.dumps(body).encode()); os.close(fd)
        args.append("@" + tmp)
    try:
        out = subprocess.run(args, capture_output=True, text=True, timeout=120).stdout
    finally:
        if tmp: os.unlink(tmp)
    return json.loads(out.rsplit("\nHTTP", 1)[0]) if out.strip() else {}

for rel in FILES:
    data = open(os.path.join(ROOT, rel), "rb").read()
    body = {"message": f"Add {rel}", "content": base64.b64encode(data).decode()}
    existing = call("GET", f"/repos/{REPO}/contents/{rel}")
    if isinstance(existing, dict) and existing.get("sha"):
        body["sha"] = existing["sha"]
    res = call("PUT", f"/repos/{REPO}/contents/{rel}", body)
    ok = isinstance(res, dict) and "content" in res
    print(("OK  " if ok else "FAIL"), rel, "" if ok else str(res)[:200])
    if not ok: sys.exit(1)
print("pushed to https://github.com/" + REPO)
