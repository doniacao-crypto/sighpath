"""Check a deployed SightPath URL: the page, the model and the MediaPipe runtime."""
import sys
from urllib.request import Request, urlopen

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://sightpath.vercel.app"


def fetch(path: str, expect: str) -> bool:
    url = f"{BASE}{path}"
    try:
        request = Request(url, headers={"User-Agent": "sightpath-smoke"})
        with urlopen(request, timeout=30) as response:
            body = response.read()
            status = response.status
    except Exception as error:  # noqa: BLE001 - the report is the point
        print(f"FAIL {path}: {error}")
        return False

    ok = status == 200 and expect.encode() in body
    print(f"{'OK  ' if ok else 'FAIL'} {path} ({status}, {len(body)} bytes)")
    return ok


def main() -> int:
    results = [
        fetch("/", "SightPath"),
        fetch("/models/face_landmarker.task", "mediapipe"),
        fetch("/wasm/vision_wasm_internal.js", "vision_wasm_internal"),
    ]
    print("RESULT:", "PASS" if all(results) else "FAIL")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
