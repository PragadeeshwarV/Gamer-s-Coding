from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

BASE_URL = os.getenv("TEST_WEB_URL", "http://localhost:5173")
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

VIEWPORTS = [
    ("desktop", 1440, 900),
    ("laptop", 1280, 720),
    ("tablet", 768, 1024),
    ("mobile_portrait", 390, 844),
    ("mobile_small", 360, 780),
    ("mobile_landscape", 844, 390),
]


def make_question_png(path: Path, text: str) -> None:
    img = Image.new("RGB", (980, 180), "white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 28)
    except Exception:
        font = ImageFont.load_default()
    draw.text((24, 55), text, fill="black", font=font)
    img.save(path, format="PNG")


def make_blank_png(path: Path) -> None:
    img = Image.new("RGB", (300, 120), (242, 242, 242))
    img.save(path, format="PNG")


def assert_no_horizontal_overflow(page, label: str) -> None:
    dims = page.evaluate(
        "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
    )
    assert dims["sw"] <= dims["iw"] + 2, f"{label} overflowed horizontally: scrollWidth={dims['sw']} > innerWidth={dims['iw']}"


def run_all() -> None:
    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl"],
        )

        # 1. Desktop E2E Functional Verification
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        context.add_init_script(
            "localStorage.setItem('gamers_coding_intro_history_v1', JSON.stringify({played:['orbital-emerald'],lastAt:Date.now(),visitCount:3}));"
        )
        page = context.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))

        page.goto(BASE_URL, wait_until="networkidle")
        skip_btn = page.get_by_role("button", name="Skip Intro")
        if skip_btn.is_visible():
            skip_btn.click()
        page.wait_for_timeout(800)

        assert_no_horizontal_overflow(page, "Desktop Home")
        assert page.get_by_text("What would you like to do today?").is_visible()

        # Verify Notes CRUD + Persistence + Removal of Progress & Achievements
        page.get_by_role("button", name="Notes & Glossary").first.click()
        page.wait_for_timeout(400)
        assert page.get_by_text("Progress & Achievements").count() == 0, "Progress & Achievements must be removed"
        assert page.get_by_text("Failed to fetch").count() == 0, "Notes should not fail to fetch"

        unique_title = "Playwright E2E Note"
        page.get_by_placeholder("Note title (e.g. Binary Tree Base Case)").fill(unique_title)
        page.get_by_placeholder("Write what you learned or want to remember...").fill("Verified persistent save across reload.")
        page.get_by_role("button", name="Save Note").click()
        page.get_by_text("Note saved permanently!").wait_for(timeout=8000)
        page.get_by_text(unique_title).first.wait_for(state="visible", timeout=5000)

        # Reload and confirm persistence
        page.reload(wait_until="networkidle")
        skip_btn = page.get_by_role("button", name="Skip Intro")
        if skip_btn.is_visible():
            skip_btn.click()
        page.wait_for_timeout(600)
        page.get_by_role("button", name="Notes & Glossary").first.click()
        page.get_by_text(unique_title).first.wait_for(state="visible", timeout=8000)

        # Edit then delete test note cleanly
        page.get_by_role("button", name="Edit note").first.click()
        page.get_by_role("button", name="Save Changes").click()
        page.get_by_text("Note changes saved!").wait_for(timeout=5000)
        page.get_by_role("button", name="Delete note").first.click()
        page.get_by_role("button", name="Delete", exact=True).click()
        page.get_by_text("Note deleted.").wait_for(timeout=5000)

        # Verify Challenges & Glossary tabs
        page.get_by_role("button", name="Challenges").click()
        page.wait_for_timeout(400)
        assert page.get_by_role("button", name="Load Fresh Challenges").is_visible()
        page.get_by_role("button", name="Load Fresh Challenges").click()
        page.wait_for_timeout(400)

        page.get_by_role("button", name="Glossary", exact=True).click()
        page.wait_for_timeout(400)
        assert page.get_by_text("Variable").first.is_visible()
        page.get_by_role("button", name="OOP", exact=True).click()
        page.wait_for_timeout(300)
        assert page.get_by_text("Constructor").first.is_visible()

        # Verify Screenshot Upload -> 8-Step Progressive Teaching (and unclear image guard)
        page.get_by_role("button", name="Understand a Question").first.click()
        page.wait_for_timeout(400)
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
            clear_img = Path(tmpdir) / "two_sum.png"
            blurry_img = Path(tmpdir) / "blank.png"
            make_question_png(clear_img, "Given nums = [2, 7, 11, 15], target = 9 return indices adding to target.")
            make_blank_png(blurry_img)

            # First upload unclear image -> must warn cleanly without inventing details
            page.locator('input[type="file"]').set_input_files(str(blurry_img))
            page.get_by_text("This screenshot is unclear", exact=False).first.wait_for(state="visible", timeout=12000)

            # Now upload clear coding question screenshot
            page.locator('input[type="file"]').set_input_files(str(clear_img))
            page.get_by_text("Teaching Step 1 of 8").wait_for(timeout=12000)
            assert page.get_by_text("Step 1 — Understand the Question").is_visible()
            # Ensure Steps 2 & 8 are NOT shown simultaneously
            assert page.get_by_text("Step 8 — Check Understanding").count() == 0
            page.get_by_role("button", name="Next Step: Input").click()
            page.wait_for_timeout(200)
            assert page.get_by_text("Step 2 — Identify the Input").is_visible()

        # Verify Get App 3D Download Hub
        page.get_by_role("button", name="Get App").first.click()
        page.get_by_text("Get Gamer's Coding Everywhere").wait_for(state="visible", timeout=8000)
        assert page.get_by_role("button", name="Use on Web").is_visible()
        assert_no_horizontal_overflow(page, "Desktop Get App")

        context.close()

        # 2. Multi-Viewport Responsive Checks (Laptop, Tablet, Mobile Portrait, Small Mobile, Mobile Landscape)
        for vp_name, width, height in VIEWPORTS:
            vp_ctx = browser.new_context(viewport={"width": width, "height": height})
            vp_ctx.add_init_script(
                "localStorage.setItem('gamers_coding_intro_history_v1', JSON.stringify({played:['orbital-emerald'],lastAt:Date.now(),visitCount:3}));"
            )
            vp_page = vp_ctx.new_page()
            vp_page.goto(BASE_URL, wait_until="networkidle")
            skip_btn = vp_page.get_by_role("button", name="Skip Intro")
            if skip_btn.is_visible():
                skip_btn.click()
            vp_page.wait_for_timeout(500)
            assert_no_horizontal_overflow(vp_page, f"{vp_name} Home")

            for nav_label in ["Learn Anything", "Understand My Code", "Understand a Question", "Notes & Glossary", "Get App"]:
                if width < 1024:
                    vp_page.get_by_role("button", name="Toggle navigation menu").click()
                    vp_page.wait_for_timeout(150)
                vp_page.get_by_role("button", name=nav_label).first.click()
                vp_page.wait_for_timeout(450)
                assert_no_horizontal_overflow(vp_page, f"{vp_name} {nav_label}")

            vp_ctx.close()

        browser.close()

    assert not page_errors, f"Uncaught page errors: {page_errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    print("PLAYWRIGHT_E2E_AND_RESPONSIVE_ALL_PASSED")


if __name__ == "__main__":
    run_all()
