#!/usr/bin/env python3
"""Capture crisp desktop screenshots (home, article, books) of all 14 mockups-v2."""
import glob
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
MOCKUPS_DIR = ROOT / "mockups-v2"
SHOTS_DIR = MOCKUPS_DIR / "screenshots"
SHOTS_DIR.mkdir(parents=True, exist_ok=True)

MOCKUPS = [
    "paper-01-pivot-cream",
    "paper-02-warm-vellum",
    "paper-03-cotton-press",
    "paper-04-eink-linen",
    "paper-05-pivot-native-geist",
    "paper-06-sage-rag-spectral",
    "paper-07-parchment-garamond",
    "dark-01-pivot-lit",
    "dark-02-pivot-ink",
    "dark-03-pivot-slate",
    "dark-04-pivot-mono-hyperlegible",
    "dark-05-pivot-native-geist",
    "dark-06-obsidian-sage-spectral",
    "dark-07-candlelight-espresso",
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

        for slug in MOCKUPS:
            file_path = MOCKUPS_DIR / f"{slug}.html"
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
                page.wait_for_timeout(300)
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_timeout(80)

                out_path = SHOTS_DIR / f"{slug}-{view}.png"
                page.screenshot(path=str(out_path), full_page=False)

                page.remove_listener("pageerror", on_page_error)
                page.remove_listener("console", on_console)

                status = "OK"
                if page_errors or console_errors:
                    status = f"ERR(page={len(page_errors)}, console={len(console_errors)})"
                    errors.append(f"{slug}#{view}: {page_errors} {console_errors}")
                size_kb = out_path.stat().st_size // 1024
                print(f"{slug:<34} #{view:<7} -> {size_kb:>3} KB [{status}]")

        browser.close()

    if errors:
        print("\nWARNINGS/ERRORS:")
        for e in errors:
            print(" -", e)
    else:
        print(f"\nAll {len(MOCKUPS) * len(VIEWS)} screenshots captured with 0 page/console errors!")


if __name__ == "__main__":
    main()
