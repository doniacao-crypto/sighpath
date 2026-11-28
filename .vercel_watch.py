"""Wait for the Vercel login to land, then deploy the web app.

Run in the background while the operator enters the device code: the moment the CLI has
written its credentials, this deploys the app and records the production URL.
"""
import json
import subprocess
import sys
import time
from pathlib import Path

AUTH_FILE = Path.home() / "AppData/Roaming/com.vercel.cli/auth.json"
LOG = Path(__file__).parent / ".vercel-deploy.log"
WEB_DIR = Path(__file__).parent / "web"
DEADLINE = time.time() + 15 * 60


def log(message: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {message}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")


def credentials_present() -> bool:
    return AUTH_FILE.exists()


def deploy() -> int:
    log("credentials found - deploying")
    result = subprocess.run(
        ["vercel", "--prod", "--yes", "--name", "sightpath"],
        cwd=str(WEB_DIR),
        capture_output=True,
        text=True,
    )
    log(f"vercel exited with {result.returncode}")
    for stream in (result.stdout, result.stderr):
        if stream:
            for line in stream.splitlines():
                if line.strip():
                    log(line.rstrip())
    return result.returncode


def main() -> int:
    LOG.write_text("", encoding="utf-8")
    log("waiting for the Vercel credentials")
    while time.time() < DEADLINE:
        if credentials_present():
            return deploy()
        time.sleep(5)
    log("no credentials within the window")
    return 1


if __name__ == "__main__":
    sys.exit(main())
