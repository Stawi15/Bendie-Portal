"""Fast walk-through: the same visits as walkthrough.py, with each role (and the
responsive pass) in its own process, merged into one result.

    <venv>/bin/python docs/bendie-revamp/tools/walkthrough_fast.py --base http://localhost:3400 --shell v1 --out DIR

Point --base at a production server (`next build` + `next start`) for speed; a dev server
compiles each page on first visit. Read-only, TEST environment only (walkthrough.py checks).
"""
import argparse, json, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
PARTS = ["stawi_admin", "org_admin", "event_staff", "responsive"]

def run(base: str, shell: str, out: Path) -> Path:
    out = Path(out); parts_dir = out / ".parts"
    shutil.rmtree(out, ignore_errors=True); parts_dir.mkdir(parents=True)
    procs = []
    for part in PARTS:
        env = {**os.environ, "STUDIO_BASE_URL": base, "STUDIO_SHELL": shell,
               "WALKTHROUGH_OUT": str(parts_dir / part), "WALKTHROUGH_ROLES": part}
        log = open(parts_dir / f"{part}.log", "w")
        procs.append((part, subprocess.Popen([sys.executable, "-u", str(HERE / "walkthrough.py")], env=env, stdout=log, stderr=subprocess.STDOUT)))
    for part, p in procs:
        if p.wait() != 0:
            sys.exit(f"{shell}: part {part} failed (see {parts_dir / (part + '.log')})")
    results = []
    for part in PARTS:
        src = parts_dir / part
        results += json.loads((src / "data/walkthrough.json").read_text())["results"]
        if (src / "screenshots").exists():
            shutil.copytree(src / "screenshots", out / "screenshots", dirs_exist_ok=True)
    (out / "data").mkdir(exist_ok=True)
    (out / "data/walkthrough.json").write_text(json.dumps(
        {"generated": time.strftime("%Y-%m-%d"), "base": base, "environment": "TEST (synthetic data)", "shell": shell, "results": results}, indent=2))
    shutil.rmtree(parts_dir, ignore_errors=True)
    print(f"{shell}: {len(results)} page visits -> {out}")
    return out

if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--base", required=True); a.add_argument("--shell", default="v1", choices=["v1", "v2"]); a.add_argument("--out", required=True)
    args = a.parse_args(); t = time.time(); run(args.base, args.shell, Path(args.out)); print(f"took {int(time.time() - t)}s")
