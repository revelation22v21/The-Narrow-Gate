#!/usr/bin/env python3
"""Capture crisp desktop screenshots (home, article, books) of all 7 mockups."""
import glob
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
MOCKUPS_DIR = ROOT / "mockups"
SHOTS_DIR = MOCKUPS_DIR / "screenshots"
SHOTS_DIR.mkdir(parents=True, exist_ok=True)

MOCKUPS = [
    ("01-scholarly-library", "01-scholarly-library.html"),
    ("02-modern-editorial", "02-modern-editorial.html"),
    ("03-minimal-reader", "03-minimal-reader.html"),
    ("04-parallel-concordance", "04-parallel-concordance.html"),
    ("05-nocturne-dark", "05-nocturne-dark.html"),
    ("06-swiss-index", "06-swiss-index.html"),
    ("07-warm-heritage-codex", "07-warm-heritage-codex.html"),
]

VIEWS = ["home", "article", "books"]


def find_chromium():
    patterns = [
        str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"),
        str(Path.home() / ".cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell"),
        "/snap/bin/chromium",
        "/usr/bin/chromium-browser",
    ]
    for pat in patterns:
        matches = sorted(glob.glob(pat), reverse=True)
        for m in matches:
            if Path(m).is_file():
                return m
    return None


def main():
    exe = find_chromium()
    print(f"Using browser executable: {exe or '(default)'}")
    errors = []
    with sync_playwright() as p:
        launch_kwargs = {"headless": True}
        if exe:
            launch_kwargs["executable_path"] = exe
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            device_scale_factor=1,
        )
        page = context.new_page()

        for slug, filename in MOCKUPS:
            file_path = MOCKUPS_DIR / filename
            if not file_path.exists():
                errors.append(f"MISSING FILE: {file_path}")
                continue
            for view in VIEWS:
                page_errors = []
                console_errors = []

                def on_page_error(err):
                    page_errors.append(str(err))

                def on_console(msg):
                    if msg.type == "error":
                        console_errors.append(msg.text)

                page.on("pageerror", on_page_error)
                page.on("console", on_console)

                url = f"{file_path.as_uri()}#{view}"
                page.goto(url, wait_until="networkidle", timeout=30000)
                page.evaluate("document.fonts ? document.fonts.ready : Promise.resolve()")
                page.wait_for_timeout(350)
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_timeout(100)

                out_path = SHOTS_DIR / f"{slug}-{view}.png"
                page.screenshot(path=str(out_path), full_page=False)

                page.remove_listener("pageerror", on_page_error)
                page.remove_listener("console", on_console)

                status = "OK"
                if page_errors or console_errors:
                    status = f"ERR(page={len(page_errors)}, console={len(console_errors)})"
                    errors.append(f"{slug}#{view}: {page_errors} {console_errors}")
                size_kb = out_path.stat().st_size // 1024
                print(f"{slug} #{view:<7} -> {out_path.name} ({size_kb} KB) [{status}]")

        browser.close()

    if errors:
        print("\nWARNINGS/ERRORS:")
        for e in errors:
            print(" -", e)
    else:
        print("\nAll 21 screenshots captured with 0 page/console errors!")


if __name__ == "__main__":
    main()
