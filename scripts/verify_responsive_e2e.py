"""Authenticated Playwright end-to-end + responsive/reduced-motion verification.

Runs against the live local web app (default http://127.0.0.1:5173, which must
proxy to the backend on http://127.0.0.1:8000). It creates a unique account,
exercises the core learning workspaces and Interview Studio, verifies persisted
data after a fresh launch (which intentionally forces re-authentication), checks
every major viewport for horizontal overflow, and runs a reduced-motion smoke.

Usage:
    python scripts/verify_responsive_e2e.py

Environment overrides:
    TEST_WEB_URL   Web app origin (default http://127.0.0.1:5173)
    CHROME_PATH    Chrome/Chromium executable path
"""

from __future__ import annotations

import os
import re
import tempfile
import time
import uuid
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import Page, TimeoutError as PWTimeout, sync_playwright

BASE_URL = os.getenv("TEST_WEB_URL", "http://127.0.0.1:5173").rstrip("/")
CHROME_PATH = os.getenv(
    "CHROME_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe"
)
TOPIC_PLACEHOLDER = (
    "Type any topic (e.g., Binary Trees, Artificial Intelligence, Networking, "
    "Databases, Python)..."
)

VIEWPORTS = [
    ("desktop", 1440, 900),
    ("laptop", 1280, 720),
    ("tablet", 768, 1024),
    ("mobile_portrait", 390, 844),
    ("mobile_small", 360, 780),
    ("mobile_landscape", 844, 390),
    ("mobile_tiny", 320, 568),
]

# (desktop label, mobile drawer label)
NAV_LABELS: dict[str, tuple[str, str]] = {
    "dashboard": ("Dashboard", "Dashboard"),
    "question": ("Understand Your Question", "Understand Your Question"),
    "code": ("Understand Your Code", "Understand Your Code"),
    "learn": ("Learn Anything", "Learn Anything"),
    "interview": ("Interview Studio", "Interview Studio"),
    "museum": ("Software Museum", "Software Museum"),
    "chat": ("Saved Learning / History", "Mayura Chat History"),
    "tools": ("Notes & Glossary", "Notes & Glossary"),
    "playground": ("Visual Coding Studio", "Visual Coding Studio"),
    "roadmaps": ("Roadmaps", "Roadmaps"),
    "battles": ("Coding Battles", "Coding Battles"),
    "offline": ("Offline Packs", "Offline Packs"),
    "download": ("Get App", "Get App"),
}

MOBILE_DRAWER_LABELS = [
    "Dashboard",
    "Understand Your Question",
    "Understand Your Code",
    "Learn Anything",
    "Interview Studio",
    "Software Museum",
    "Mayura Chat History",
    "Saved Learning / History",
    "Profile & Settings",
    "Notes & Glossary",
    "Visual Coding Studio",
    "Roadmaps",
    "Coding Battles",
    "Offline Packs",
    "Get App",
    "Exit",
]


def current_step(name: str) -> None:
    print(f"[E2E] {name}", flush=True)


def make_question_png(path: Path, text: str) -> None:
    img = Image.new("RGB", (1100, 200), "white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 30)
    except Exception:
        font = ImageFont.load_default()
    draw.text((24, 60), text, fill="black", font=font)
    img.save(path, format="PNG")


def make_blank_png(path: Path) -> None:
    img = Image.new("RGB", (300, 120), (242, 242, 242))
    img.save(path, format="PNG")


def visible_button(scope, name, exact: bool = True):
    buttons = scope.get_by_role("button", name=name, exact=exact)
    for i in range(buttons.count()):
        candidate = buttons.nth(i)
        if candidate.is_visible():
            return candidate
    raise AssertionError(f"No visible button named {name!r}")


def dismiss_intro_and_wait_auth(page: Page, expect_auth: bool = True) -> None:
    """Skip the opening cinematic if present and wait for the auth screen."""
    skip = page.locator('[data-skip-intro="true"]')
    opening_dialog = page.locator('[role="dialog"][aria-label*="Opening"]')
    auth_heading = page.get_by_role("heading", name="Sign In or Register")
    clicked = False
    deadline = time.monotonic() + 15

    while time.monotonic() < deadline:
        if skip.count() > 0 and skip.first.is_visible():
            skip.first.click()
            clicked = True
            break
        if not expect_auth:
            if opening_dialog.count() == 0:
                return
        elif auth_heading.count() > 0 and auth_heading.first.is_visible() and opening_dialog.count() == 0:
            return
        page.wait_for_timeout(100)

    if clicked:
        try:
            opening_dialog.wait_for(state="detached", timeout=6000)
        except PWTimeout:
            # Escape also closes the cinematic.
            page.keyboard.press("Escape")
            try:
                opening_dialog.wait_for(state="detached", timeout=3000)
            except PWTimeout:
                pass

    if expect_auth:
        auth_heading.wait_for(state="visible", timeout=15000)


def goto_auth_screen(page: Page) -> None:
    page.goto(BASE_URL, wait_until="domcontentloaded")
    dismiss_intro_and_wait_auth(page, expect_auth=True)


def reload_and_wait_auth(page: Page) -> None:
    page.reload(wait_until="domcontentloaded")
    dismiss_intro_and_wait_auth(page, expect_auth=True)


def fill_visible(page: Page, selector: str, value: str) -> None:
    loc = page.locator(f"{selector}:visible").first
    loc.wait_for(state="visible", timeout=12000)
    loc.fill(value)


def wait_login_form_stable(page: Page) -> None:
    page.locator('input[placeholder="Enter password"]:visible').wait_for(
        state="visible", timeout=12000
    )
    page.get_by_role("button", name="Sign In to Dashboard", exact=True).wait_for(
        state="visible", timeout=12000
    )
    # AnimatePresence exit animations can leave the previous form in the DOM briefly.
    page.wait_for_timeout(900)


def fill_registration_form(page: Page, full_name: str, email: str, password: str) -> None:
    fill_visible(page, 'input[placeholder="Your full name"]', full_name)
    fill_visible(page, 'input[placeholder="you@example.com"]', email)
    fill_visible(page, 'input[placeholder="8+ chars with letters and numbers"]', password)
    fill_visible(page, 'input[placeholder="Re-enter password"]', password)


def register_and_expect_notice(page: Page, full_name: str, email: str, password: str) -> None:
    page.get_by_role("button", name="Create Account", exact=True).click()
    page.locator('input[placeholder="Re-enter password"]:visible').wait_for(
        state="visible", timeout=10000
    )
    fill_registration_form(page, full_name, email, password)
    page.get_by_role("button", name="Create Account (then sign in)", exact=True).click()
    notice = page.get_by_text("Account created", exact=False).first
    notice.wait_for(state="visible", timeout=15000)
    wait_login_form_stable(page)
    # Registration must not auto-login or enter the workspace.
    assert page.get_by_role("heading", name="What would you like to do today?").count() == 0, (
        "Registration auto-logged in instead of requiring explicit sign-in"
    )
    assert page.get_by_role("button", name="Open notifications").count() == 0, (
        "Authenticated header appeared before explicit sign-in"
    )
    assert page.locator('input[placeholder="Enter password"]:visible').first.input_value() == "", (
        "Registration did not clear the password field before sign-in"
    )


def login_from_auth_screen(page: Page, email: str, password: str) -> None:
    wait_login_form_stable(page)
    fill_visible(page, 'input[placeholder="you@example.com"]', email)
    fill_visible(page, 'input[placeholder="Enter password"]', password)
    page.get_by_role("button", name="Sign In to Dashboard", exact=True).click()
    page.get_by_role("heading", name="What would you like to do today?").wait_for(
        state="visible", timeout=20000
    )


def reload_and_login(page: Page, email: str, password: str) -> None:
    reload_and_wait_auth(page)
    login_from_auth_screen(page, email, password)


def wait_view_ready(page: Page, view: str) -> None:
    page.set_default_timeout(20000)
    if view == "home":
        page.get_by_role("heading", name="What would you like to do today?").wait_for(
            state="visible", timeout=20000
        )
    elif view == "dashboard":
        page.get_by_role("heading", name=re.compile(r"^Welcome back,")).wait_for(
            state="visible", timeout=20000
        )
    elif view == "question":
        page.get_by_role("heading", name="Understand Any Coding Question Step by Step").wait_for(
            state="visible"
        )
    elif view == "code":
        page.get_by_role("button", name="Live Code Studio", exact=True).wait_for(state="visible")
    elif view == "learn":
        page.get_by_placeholder(TOPIC_PLACEHOLDER).wait_for(state="visible")
    elif view == "interview":
        page.get_by_role("heading", name="Adaptive Interview & Recruitment Studio").wait_for(
            state="visible"
        )
    elif view == "museum":
        page.get_by_role("heading", name="How Software Actually Works").wait_for(state="visible")
    elif view == "chat":
        page.locator('input[placeholder^="Ask Mayura anything"]').wait_for(state="visible")
    elif view == "tools":
        page.get_by_role("heading", name="Notes, Challenges & Glossary").wait_for(state="visible")
    elif view == "playground":
        page.get_by_role("heading", name="Code Playground").wait_for(state="visible")
    elif view == "roadmaps":
        page.get_by_role("heading", name="Learning Roadmaps (13 Paths)").wait_for(state="visible")
    elif view == "battles":
        page.get_by_role("heading", name="Coding Battle Arena").wait_for(state="visible")
    elif view == "offline":
        page.get_by_role("heading", name="Offline Learning & Sync Manager").wait_for(state="visible")
    elif view == "download":
        page.get_by_role("heading", name="Download Applications & Sync Across Platforms").wait_for(
            state="visible"
        )
    else:
        raise ValueError(f"Unknown view: {view}")


def nav_to(page: Page, view: str, width: int) -> None:
    if view == "home":
        page.locator("header button").first.click()
    else:
        label = NAV_LABELS[view][1 if width < 1024 else 0]
        header = page.locator("header")
        if width < 1024:
            toggle = page.get_by_role("button", name="Toggle navigation menu", exact=True)
            toggle.wait_for(state="visible", timeout=5000)
            toggle.click()
        btn = visible_button(header, label, exact=True)
        btn.click()
    wait_view_ready(page, view)
    page.wait_for_timeout(200)


def assert_no_horizontal_overflow(page: Page, label: str) -> None:
    dims = None
    for _ in range(8):
        dims = page.evaluate(
            """() => ({
                doc: document.documentElement.scrollWidth,
                body: document.body ? document.body.scrollWidth : 0,
                inner: window.innerWidth
            })"""
        )
        if dims["doc"] <= dims["inner"] + 2 and dims["body"] <= dims["inner"] + 2:
            return
        page.wait_for_timeout(250)
    raise AssertionError(
        f"{label} overflowed horizontally: document={dims['doc']}px body={dims['body']}px innerWidth={dims['inner']}px"
    )


def edit_monaco(page: Page, suffix: str) -> None:
    editor = page.locator(".monaco-editor").first
    editor.wait_for(state="visible", timeout=15000)
    editor.locator(".view-lines").click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type(suffix, delay=8)
    page.wait_for_timeout(350)


def run_notes_flow(page: Page, email: str, password: str, stamp: str) -> None:
    current_step("Notes CRUD, forced re-auth, duplicate-email guidance, challenges & glossary")
    nav_to(page, "tools", 1440)
    assert page.get_by_text("Progress & Achievements").count() == 0, (
        "Removed Progress & Achievements section reappeared"
    )
    assert page.get_by_text("Failed to fetch").count() == 0, "Notes failed to fetch"
    assert_no_horizontal_overflow(page, "Desktop Notes & Glossary")

    note_title = f"Playwright E2E Note {stamp}"
    page.get_by_placeholder("Note title (e.g. Binary Tree Base Case)").fill(note_title)
    page.get_by_placeholder("Write what you learned or want to remember...").fill(
        "Verified persistent save across a fresh launch."
    )
    page.get_by_role("button", name="Save Note", exact=True).click()
    page.get_by_text("Note saved permanently!").wait_for(state="visible", timeout=12000)
    page.get_by_text(note_title, exact=True).first.wait_for(state="visible", timeout=8000)

    # Fresh launch logs out existing sessions; duplicate registration must fail cleanly.
    reload_and_wait_auth(page)
    page.get_by_role("button", name="Create Account", exact=True).click()
    page.locator('input[placeholder="Re-enter password"]:visible').wait_for(
        state="visible", timeout=10000
    )
    fill_registration_form(page, "Duplicate Tester", email, password)
    page.get_by_role("button", name="Create Account (then sign in)", exact=True).click()
    duplicate = page.get_by_text("already exists", exact=False).first
    duplicate.wait_for(state="visible", timeout=15000)
    assert "Reset Password" in duplicate.inner_text(), (
        "Duplicate-email guidance did not point to Reset Password"
    )
    login_from_auth_screen(page, email, password)

    nav_to(page, "tools", 1440)
    page.get_by_text(note_title, exact=True).first.wait_for(state="visible", timeout=12000)
    page.get_by_role("button", name="Edit note").first.click()
    page.get_by_role("button", name="Save Changes", exact=True).click()
    page.get_by_text("Note changes saved!").wait_for(state="visible", timeout=8000)
    page.get_by_role("button", name="Delete note").first.click()
    page.get_by_role("button", name="Delete", exact=True).click()
    page.get_by_text("Note deleted.").wait_for(state="visible", timeout=8000)
    page.wait_for_timeout(300)
    assert page.get_by_text(note_title, exact=True).count() == 0, "Note was not removed"

    page.get_by_role("button", name="Challenges", exact=True).click()
    load_challenges = page.get_by_role("button", name="Load Fresh Challenges", exact=True)
    load_challenges.wait_for(state="visible", timeout=10000)
    with page.expect_response(
        lambda r: "/api/challenges" in r.url and r.request.method == "GET", timeout=15000
    ) as challenges_res:
        load_challenges.click()
    assert challenges_res.value.ok, f"Challenges request failed: HTTP {challenges_res.value.status}"
    page.wait_for_timeout(400)
    assert page.get_by_text("Could not load challenges.").count() == 0

    page.get_by_role("button", name="Glossary", exact=True).click()
    page.get_by_text("Variable", exact=True).first.wait_for(state="visible", timeout=10000)
    page.get_by_role("button", name="OOP", exact=True).click()
    page.get_by_text("Constructor (", exact=False).first.wait_for(state="visible", timeout=10000)


def run_question_studio_flow(page: Page, tmpdir: Path) -> None:
    current_step("Question Studio screenshot upload, 8-step lesson, trace, tests, harness & quiz")
    nav_to(page, "question", 1440)
    # Let the section entrance settle before starting OCR-heavy uploads.
    page.wait_for_timeout(1200)

    clear_img = tmpdir / "two_sum.png"
    blank_img = tmpdir / "blank.png"
    make_question_png(
        clear_img,
        "Given nums = [2, 7, 11, 15], target = 9 return indices adding to target.",
    )
    make_blank_png(blank_img)

    file_input = page.locator('input[type="file"]').first
    file_input.set_input_files(str(blank_img))
    page.get_by_text("This screenshot is unclear", exact=False).first.wait_for(
        state="visible", timeout=35000
    )
    # OCR may transiently time out on a slow first engine start; retry clear upload.
    for attempt in range(3):
        candidate = clear_img if attempt == 0 else tmpdir / f"two_sum_retry_{attempt}.png"
        if attempt > 0:
            candidate.write_bytes(clear_img.read_bytes())
        file_input.set_input_files(str(candidate))
        try:
            page.get_by_text("Teaching Step 1 of 8").wait_for(state="visible", timeout=35000)
            break
        except PWTimeout:
            if attempt == 2:
                raise
            page.wait_for_timeout(600)
    assert page.get_by_role("heading", name="Step 1 — Understand the Question").is_visible()

    # Use the deterministic Two Sum preset for the complete lesson walkthrough.
    with page.expect_response(
        lambda r: "/api/questions/analyze" in r.url and r.request.method == "POST",
        timeout=15000,
    ) as analysis_res:
        page.get_by_role("button", name=re.compile(r"^Two Sum\b")).first.click()
    assert analysis_res.value.ok, f"Question analyze failed: HTTP {analysis_res.value.status}"
    analysis = analysis_res.value.json()
    page.get_by_role("heading", name=analysis["title"], exact=True).wait_for(
        state="visible", timeout=10000
    )
    page.get_by_text("Teaching Step 1 of 8").wait_for(state="visible", timeout=10000)
    assert page.get_by_text("Step 1 — Understand the Question").is_visible()
    assert page.get_by_text("Step 8 — Check Understanding").count() == 0, (
        "Future teaching step rendered before reaching it"
    )

    for next_label, expected_title in [
        ("Next Step: Input", "Step 2 — Identify the Input"),
        ("Next Step: Output", "Step 3 — Expected Output"),
        ("Next Step: Concepts", "Step 4 — Important Concepts"),
        ("Next Step: Logic", "Step 5 — Think Through the Logic"),
        ("Next Step: Example", "Step 6 — Walk Through an Example"),
        ("Next Step: Code", "Step 7 — Write the Solution"),
    ]:
        page.get_by_role("button", name=next_label, exact=True).click()
        page.get_by_text(expected_title, exact=True).wait_for(state="visible", timeout=8000)

    page.get_by_role("button", name=re.compile(r"Open Solution Editor")).click()
    page.locator(".monaco-editor").first.wait_for(state="visible", timeout=15000)
    # Let Monaco initialization and entrance transitions finish before timed trace endpoints.
    page.wait_for_timeout(900)

    page.get_by_role("button", name="Run & Animate", exact=True).click()
    page.locator('[title="Replay from beginning"]').wait_for(state="visible", timeout=20000)
    page.wait_for_timeout(700)

    with page.expect_response(
        lambda r: "/api/questions/test" in r.url and r.request.method == "POST",
        timeout=20000,
    ) as py_test_res:
        page.get_by_role("button", name="Run Tests", exact=True).click()
    py_test = py_test_res.value.json()
    assert py_test_res.value.ok and py_test.get("passed") is True and py_test.get("harnessAvailable") is True, (
        f"Python solution test did not pass: {py_test}"
    )
    page.get_by_text("All test cases passed!", exact=False).wait_for(state="visible", timeout=10000)

    page.get_by_role("button", name=re.compile(r"^javascript$", re.I)).click()
    page.wait_for_timeout(400)
    with page.expect_response(
        lambda r: "/api/questions/test" in r.url and r.request.method == "POST",
        timeout=20000,
    ) as js_test_res:
        page.get_by_role("button", name="Run Tests", exact=True).click()
    js_test = js_test_res.value.json()
    assert js_test_res.value.ok and js_test.get("passed") is False and js_test.get("harnessAvailable") is False, (
        f"JavaScript test without a harness reported misleading pass: {js_test}"
    )
    assert "only available for Python" in (js_test.get("message") or ""), (
        f"Missing explanatory harness message: {js_test}"
    )
    page.get_by_text("Automated test harnesses are only available for Python", exact=False).wait_for(
        state="visible", timeout=10000
    )
    assert page.get_by_text("All test cases passed!", exact=False).count() == 0

    edit_monaco(page, "// e2e edit clears trace and test status")
    page.locator('[title="Replay from beginning"]').wait_for(state="detached", timeout=10000)
    page.get_by_text(
        "Automated test harnesses are only available for Python", exact=False
    ).first.wait_for(state="detached", timeout=10000)

    page.get_by_role("button", name="Next Step: Check", exact=True).click()
    page.get_by_role("heading", name="Step 8 — Check Understanding").wait_for(
        state="visible", timeout=8000
    )
    quiz = analysis["guidedQuestions"][0]
    page.get_by_text("Confirm Your Understanding", exact=True).wait_for(
        state="visible", timeout=8000
    )
    option = quiz["options"][0]
    page.get_by_role("button", name=option, exact=True).first.click()
    page.get_by_text(re.compile(r"Nice work!|Almost! Let's review:")).first.wait_for(
        state="visible", timeout=8000
    )
    explanation_probe = quiz["explanation"][:45]
    page.wait_for_function(
        "(probe) => document.body.innerText.includes(probe)",
        arg=explanation_probe,
        timeout=8000,
    )


def run_code_explorer_flow(page: Page) -> None:
    current_step("Code Explorer sample project, trace controls, Monaco edit & language switch")
    nav_to(page, "code", 1440)
    with page.expect_response(
        lambda r: "/api/codebase/analyze" in r.url and r.request.method == "POST",
        timeout=25000,
    ) as codebase_res:
        page.get_by_role("button", name="Try Sample Project", exact=True).click()
    assert codebase_res.value.ok, f"Sample project analyze failed: HTTP {codebase_res.value.status}"
    page.get_by_text("Telemetry Pipeline (Sample Project)", exact=True).first.wait_for(
        state="visible", timeout=25000
    )

    page.get_by_role("button", name="Live Code Studio", exact=True).click()
    page.locator(".monaco-editor").first.wait_for(state="visible", timeout=15000)
    page.wait_for_timeout(900)
    page.get_by_role("button", name=re.compile(r"Variables & Math Flow")).first.click()
    replay = page.locator('[title="Replay from beginning"]')
    replay.wait_for(state="visible", timeout=20000)
    assert page.locator('[title="Previous Step (Left Arrow)"]').is_visible()
    assert page.locator('[title="Next Step (Right Arrow)"]').is_visible()

    edit_monaco(page, "# e2e edit clears trace")
    replay.wait_for(state="detached", timeout=10000)

    page.get_by_role("button", name=re.compile(r"Variables & Math Flow")).first.click()
    replay.wait_for(state="visible", timeout=20000)
    page.locator("#lang-select").select_option("javascript")
    replay.wait_for(state="detached", timeout=10000)
    assert page.locator("#lang-select").input_value() == "javascript"


def run_learn_anything_flow(page: Page) -> None:
    current_step("Learn Anything custom Gemini/offline guide, live example, quiz & next topics")
    nav_to(page, "learn", 1440)
    page.get_by_placeholder(TOPIC_PLACEHOLDER).fill("Underwater Basket Weaving")
    with page.expect_response(
        lambda r: "/api/learn/topic" in r.url and r.request.method == "POST",
        timeout=75000,
    ) as guide_res:
        page.get_by_role("button", name="Teach Me This", exact=True).click()
    assert guide_res.value.ok, f"Topic guide request failed: HTTP {guide_res.value.status}"
    guide = guide_res.value.json()
    assert guide.get("title") and guide.get("checkQuestion", {}).get("options"), (
        f"Topic guide response missing expected normalized fields: {guide}"
    )
    page.get_by_text("Try It Live", exact=True).wait_for(state="visible", timeout=15000)
    page.get_by_role("heading", name=guide["title"], exact=True).wait_for(
        state="visible", timeout=15000
    )
    page.wait_for_timeout(700)

    with page.expect_response(
        lambda r: "/api/execute/trace" in r.url and r.request.method == "POST",
        timeout=20000,
    ) as trace_res:
        page.get_by_role("button", name="Run & Animate", exact=True).click()
    assert trace_res.value.ok, f"Topic example trace failed: HTTP {trace_res.value.status}"
    page.locator('[title="Replay from beginning"]').wait_for(state="visible", timeout=20000)

    check_heading = page.get_by_text("Check Your Understanding", exact=True)
    check_heading.wait_for(state="visible", timeout=10000)
    check_box = check_heading.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
    check = guide["checkQuestion"]
    correct_option = check["options"][check["correctIndex"]]
    check_box.get_by_role("button", name=correct_option, exact=True).first.click()
    explanation_probe = check["explanation"][:45]
    page.wait_for_function(
        "(probe) => document.body.innerText.includes(probe)",
        arg=explanation_probe,
        timeout=8000,
    )
    check_box.get_by_text("Suggested Next Topics:", exact=True).wait_for(
        state="visible", timeout=8000
    )
    assert isinstance(guide.get("nextTopics"), list) and len(guide["nextTopics"]) >= 1, (
        f"Topic guide did not include suggested next topics: {guide}"
    )


def run_playground_flow(page: Page, email: str, password: str, stamp: str) -> None:
    current_step("Code Playground run, save, revision, persistence after re-auth & delete")
    nav_to(page, "playground", 1440)
    page.locator(".monaco-editor").first.wait_for(state="visible", timeout=15000)
    # Allow the entrance transition, Monaco init, and any residual celebration
    # confetti from the previous flow to finish so the 4s sandbox timeout is not
    # consumed by software-rendered animation load in headless Chrome.
    page.wait_for_timeout(2200)
    title = f"E2E Playground {stamp}"
    title_input = page.get_by_label("Program title")
    title_input.fill(title)

    with page.expect_response(
        lambda r: "/api/playground/run" in r.url and r.request.method == "POST",
        timeout=25000,
    ) as run_res:
        page.get_by_role("button", name="Run Code", exact=True).click()
    run_json = run_res.value.json()
    assert run_res.value.ok and run_json.get("success") is True and run_json.get("passedCount") == 1, (
        f"Playground default program run failed: {run_json}"
    )
    page.get_by_text("Test Results (1/1 passed)", exact=True).wait_for(
        state="visible", timeout=15000
    )
    page.get_by_text("Hello, Mayura!", exact=False).first.wait_for(state="visible", timeout=8000)

    page.get_by_role("button", name="Save Program", exact=True).click()
    page.get_by_text(f'Saved "{title}" permanently!', exact=True).wait_for(
        state="visible", timeout=12000
    )
    page.get_by_role("button", name="Save Revision", exact=True).wait_for(
        state="visible", timeout=8000
    )

    edit_monaco(page, "# saved revision e2e")
    page.get_by_role("button", name="Save Revision", exact=True).click()
    page.get_by_text(f'Saved new revision of "{title}".', exact=True).wait_for(
        state="visible", timeout=12000
    )

    saved_tab = page.get_by_role("button", name=re.compile(r"^Saved \(\d+\)"))
    saved_tab.wait_for(state="visible", timeout=10000)
    page.get_by_role("button", name=re.compile(r"^History \(\d+\)")).click()
    page.wait_for_timeout(400)
    assert page.get_by_text("Run code to record execution history.").count() == 0
    page.get_by_role("button", name="Output & Tests", exact=True).click()
    page.get_by_text("Test Results (1/1 passed)", exact=True).wait_for(state="visible", timeout=8000)
    page.get_by_role("button", name=re.compile(r"^Saved \(\d+\)")).click()
    page.get_by_role("button", name=f"Delete saved program {title}", exact=True).wait_for(
        state="visible", timeout=10000
    )

    reload_and_login(page, email, password)
    nav_to(page, "playground", 1440)
    page.get_by_role("button", name="Saved (1)", exact=True).wait_for(state="visible", timeout=15000)
    page.get_by_role("button", name="Saved (1)", exact=True).click()
    page.get_by_role("button", name=f"Delete saved program {title}", exact=True).wait_for(
        state="visible", timeout=10000
    )
    # Open the persisted program from the Saved tab.
    page.locator("div.max-h-96 button").filter(has_text=title).first.click()
    page.get_by_text(f'Loaded "{title}".', exact=True).wait_for(state="visible", timeout=8000)
    assert title_input.input_value() == title, "Saved program title was not restored"

    page.get_by_role("button", name=f"Delete saved program {title}", exact=True).click()
    page.get_by_text(
        "Deleted saved program. Editor contents stay open as unsaved.", exact=True
    ).wait_for(state="visible", timeout=10000)
    page.get_by_role("button", name="Saved (0)", exact=True).wait_for(state="visible", timeout=8000)
    assert page.get_by_role("button", name=f"Delete saved program {title}", exact=True).count() == 0
    assert title_input.input_value() == title, "Delete should leave editor contents open as unsaved"


def run_mayura_chat_flow(page: Page) -> None:
    current_step("Mayura Chat workspace stream, rename, delete & sidebar New Chat")
    visible_button(page.locator("header"), "New Chat", exact=True).click()
    wait_view_ready(page, "chat")
    chat_input = page.locator('input[placeholder^="Ask Mayura anything"]').first
    chat_input.wait_for(state="visible", timeout=12000)
    aside = page.locator("aside").first
    aside.locator('[title="Rename chat"]').first.wait_for(state="visible", timeout=12000)

    chat_input.fill("How do I reverse a list in Python?")
    page.get_by_role("button", name="Send", exact=True).click()
    stop = page.get_by_role("button", name="Stop", exact=True)
    stop.wait_for(state="visible", timeout=10000)
    stop.wait_for(state="detached", timeout=75000)
    page.wait_for_timeout(800)

    # The last assistant bubble always exposes a "Retry" regenerate action, so
    # surface errors via the error banner instead of that button's presence.
    error_banner = page.locator('[data-testid="chat-error-banner"]')
    assert error_banner.count() == 0, (
        f"Chat stream rendered an error banner: {error_banner.first.inner_text() if error_banner.count() else ''}"
    )
    page.get_by_role("button", name="Read aloud", exact=True).first.wait_for(
        state="visible", timeout=15000
    )
    page.get_by_text("How do I reverse a list in Python?", exact=True).first.wait_for(
        state="visible", timeout=8000
    )

    renamed = "E2E Renamed Chat"
    aside.locator('[title="Rename chat"]').first.click()
    rename_input = aside.locator("input:not([placeholder])").first
    rename_input.wait_for(state="visible", timeout=8000)
    rename_input.fill(renamed)
    aside.get_by_role("button", name="Save rename").click()
    aside.get_by_text(renamed, exact=True).wait_for(state="visible", timeout=10000)

    aside.locator('[title="Delete chat"]').first.click()
    page.get_by_role("button", name="Confirm Delete", exact=True).click()
    aside.get_by_text(renamed, exact=True).wait_for(state="detached", timeout=10000)
    aside.get_by_text("No saved chats yet.", exact=False).wait_for(state="visible", timeout=8000)

    aside.get_by_role("button", name="New Chat", exact=True).click()
    aside.locator('[title="Rename chat"]').first.wait_for(state="visible", timeout=10000)
    # Clean up the extra empty chat as well.
    aside.locator('[title="Delete chat"]').first.click()
    page.get_by_role("button", name="Confirm Delete", exact=True).click()
    aside.get_by_text("No saved chats yet.", exact=False).wait_for(state="visible", timeout=10000)


def run_interview_room_flow(page: Page, stamp: str) -> None:
    current_step("Interview Studio real human room create, socket, media toggles, chat, close & delete")
    nav_to(page, "interview", 1440)
    page.get_by_role("button", name="Real Human Interview Mode", exact=True).click()
    room_title = f"E2E Human Room {stamp}"
    page.get_by_placeholder("Room Title").fill(room_title)
    page.get_by_placeholder("Discussion topic or interview focus (optional)").fill(
        "Playwright live room verification"
    )
    with page.expect_response(
        lambda r: r.url.rstrip("/").endswith("/api/recruitment/rooms")
        and r.request.method == "POST",
        timeout=20000,
    ) as room_res:
        page.get_by_role("button", name="Create Room & Get Invite Code", exact=True).click()
    assert room_res.value.ok, f"Create human room failed: HTTP {room_res.value.status}"
    room_json = room_res.value.json()
    assert room_json.get("roomCode", "").startswith("GC-"), f"Unexpected room code: {room_json}"

    page.get_by_text("REAL HUMAN INTERVIEW ROOM", exact=True).wait_for(
        state="visible", timeout=20000
    )
    page.get_by_text(re.compile(r"Invite: GC-")).first.wait_for(state="visible", timeout=8000)
    page.get_by_text("Live Signal Connected", exact=True).wait_for(state="visible", timeout=15000)
    page.get_by_role("button", name="Start Live Room", exact=True).click()
    page.get_by_text("Status: LIVE", exact=True).wait_for(state="visible", timeout=10000)

    page.get_by_role("button", name="Enable Camera", exact=True).click()
    page.get_by_role("button", name="Cam On", exact=True).wait_for(state="visible", timeout=15000)
    page.get_by_role("button", name="Enable Mic", exact=True).click()
    page.get_by_role("button", name="Mic Live", exact=True).wait_for(state="visible", timeout=15000)
    assert page.get_by_text("Camera access was blocked", exact=False).count() == 0
    assert page.get_by_text("Microphone access was blocked", exact=False).count() == 0

    chat_text = f"Hello human room {stamp}"
    chat_input = page.get_by_placeholder("Type message or response...")
    chat_input.fill(chat_text)
    chat_form = page.locator("form").filter(has=chat_input)
    chat_form.locator('button[type="submit"]').click()
    page.get_by_text(chat_text, exact=True).first.wait_for(state="visible", timeout=12000)

    page.get_by_role("button", name="Close Room", exact=True).click()
    page.get_by_text("Status: ENDED", exact=True).wait_for(state="visible", timeout=10000)
    page.get_by_role("button", name="Exit Room", exact=True).click()
    page.get_by_role("button", name="Create Room & Get Invite Code", exact=True).wait_for(
        state="visible", timeout=10000
    )
    delete_btn = page.get_by_role("button", name=f"Delete {room_title}", exact=True)
    delete_btn.wait_for(state="visible", timeout=10000)
    delete_btn.click()
    delete_btn.wait_for(state="detached", timeout=12000)
    assert page.get_by_text(room_title, exact=True).count() == 0


def run_museum_notifications_download_flow(page: Page) -> None:
    current_step("Software Museum CPU run, notifications drawer & Get App 3D hub")
    nav_to(page, "museum", 1440)
    page.get_by_role("button", name="Run Program", exact=True).click()
    page.get_by_role("button", name=re.compile(r"^Running")).wait_for(state="visible", timeout=8000)
    page.get_by_role("button", name="Program Complete", exact=True).wait_for(
        state="visible", timeout=35000
    )
    page.get_by_role("button", name="Reset", exact=True).click()
    page.get_by_role("button", name="Run Program", exact=True).wait_for(state="visible", timeout=8000)

    page.get_by_role("button", name="Open notifications", exact=True).click()
    dialog = page.get_by_role("dialog", name="Notification Center")
    dialog.wait_for(state="visible", timeout=10000)
    dialog.get_by_role("button", name="Close notifications", exact=True).click()
    dialog.wait_for(state="detached", timeout=8000)

    nav_to(page, "download", 1440)
    page.get_by_role("button", name="Use on Web", exact=True).wait_for(state="visible", timeout=10000)
    page.get_by_role("heading", name="Windows Desktop", exact=True).wait_for(
        state="visible", timeout=10000
    )
    assert page.get_by_role("heading", name="Android", exact=False).count() >= 1
    page.get_by_text(re.compile(r"Verified · v")).first.wait_for(state="visible", timeout=15000)
    assert_no_horizontal_overflow(page, "Desktop Get App")
    page.get_by_role("button", name="Use on Web", exact=True).click()
    wait_view_ready(page, "home")


def run_responsive_checks(page: Page) -> None:
    current_step("Responsive & overflow sweep across all views and 7 viewports")
    for vp_name, width, height in VIEWPORTS:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(200)
        nav_to(page, "home", width)
        assert_no_horizontal_overflow(page, f"{vp_name} ({width}x{height}) Home")

        if width < 1024 and vp_name in ("mobile_portrait", "mobile_tiny"):
            toggle = page.get_by_role("button", name="Toggle navigation menu", exact=True)
            toggle.click()
            header = page.locator("header")
            visible_button(header, "Mayura Chat History", exact=True).wait_for(
                state="visible", timeout=8000
            )
            for label in MOBILE_DRAWER_LABELS:
                assert visible_button(header, label, exact=True).is_visible(), (
                    f"{vp_name} mobile drawer missing {label!r}"
                )
            level_select = header.locator("select:visible").first
            level_select.wait_for(state="visible", timeout=5000)
            level_options = level_select.locator("option").all_inner_texts()
            assert level_options == ["Beginner", "Intermediate", "Advanced"], (
                f"Unexpected mobile learning-level options: {level_options}"
            )
            level_select.select_option("advanced")
            level_select.select_option("beginner")
            assert_no_horizontal_overflow(page, f"{vp_name} open mobile drawer")
            toggle.click()
            page.wait_for_timeout(200)

        for view in [
            "dashboard",
            "question",
            "code",
            "learn",
            "interview",
            "museum",
            "chat",
            "tools",
            "playground",
            "roadmaps",
            "battles",
            "offline",
            "download",
        ]:
            nav_to(page, view, width)
            assert_no_horizontal_overflow(page, f"{vp_name} ({width}x{height}) {view}")

    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(200)


def run_reduced_motion_smoke(page: Page) -> None:
    current_step("Reduced-motion smoke (home, museum fast run, trace playback)")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.emulate_media(reduced_motion="reduce")
    nav_to(page, "home", 1440)
    matches = page.evaluate("window.matchMedia('(prefers-reduced-motion: reduce)').matches")
    assert matches is True, "Reduced-motion media emulation did not apply"
    assert_no_horizontal_overflow(page, "Reduced-motion Home")

    nav_to(page, "museum", 1440)
    started = time.monotonic()
    page.get_by_role("button", name="Run Program", exact=True).click()
    page.get_by_role("button", name="Program Complete", exact=True).wait_for(
        state="visible", timeout=12000
    )
    elapsed = time.monotonic() - started
    assert elapsed < 10.5, f"Reduced-motion museum run was unexpectedly slow ({elapsed:.1f}s)"
    page.get_by_role("button", name="Reset", exact=True).click()

    nav_to(page, "code", 1440)
    page.get_by_role("button", name=re.compile(r"Variables & Math Flow")).first.click()
    page.locator('[title="Replay from beginning"]').wait_for(state="visible", timeout=15000)
    page.locator('[title="Next Step (Right Arrow)"]').click()
    assert_no_horizontal_overflow(page, "Reduced-motion Code Studio")
    page.emulate_media(reduced_motion="no-preference")


def run_all() -> None:
    console_errors: list[str] = []
    page_errors: list[str] = []
    stamp = uuid.uuid4().hex[:10]
    email = f"e2e_{stamp}@example.com"
    password = "E2ePass123"
    full_name = "Playwright E2E Tester"
    failure_dir = Path(tempfile.gettempdir()) / "gamers_coding_e2e"
    failure_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            headless=True,
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
            ],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(20000)

        def on_console(msg) -> None:
            if msg.type == "error":
                location = msg.location or {}
                url = location.get("url", "")
                # The duplicate-registration check intentionally expects HTTP 409;
                # Chromium logs that failed XHR as a console resource error.
                if (
                    msg.text.startswith(
                        "Failed to load resource: the server responded with a status of 409"
                    )
                    and url.endswith("/api/auth/register")
                ):
                    return
                console_errors.append(
                    f"{msg.text} ({url}:{location.get('lineNumber', '')})"
                )

        page.on("console", on_console)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        context.on("dialog", lambda dialog: dialog.accept())

        try:
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
                tmpdir = Path(tmp)

                current_step("Registration without auto-login, explicit sign-in & Home landing")
                goto_auth_screen(page)
                assert page.get_by_role("heading", name="Sign In or Register").is_visible()
                register_and_expect_notice(page, full_name, email, password)
                login_from_auth_screen(page, email, password)
                assert page.get_by_role("button", name="Open notifications").is_visible()
                assert_no_horizontal_overflow(page, "Desktop Home after login")

                run_notes_flow(page, email, password, stamp)
                run_question_studio_flow(page, tmpdir)
                run_code_explorer_flow(page)
                run_learn_anything_flow(page)
                run_playground_flow(page, email, password, stamp)
                run_mayura_chat_flow(page)
                run_interview_room_flow(page, stamp)
                run_museum_notifications_download_flow(page)
                run_responsive_checks(page)
                run_reduced_motion_smoke(page)
        except Exception:
            try:
                shot = failure_dir / f"failure_{stamp}.png"
                page.screenshot(path=str(shot), full_page=True)
                print(f"[E2E] Failure screenshot: {shot}", flush=True)
                print(f"[E2E] Page URL at failure: {page.url}", flush=True)
                body = page.locator("body").inner_text()[:2500]
                print(f"[E2E] Visible page text at failure:\n{body}", flush=True)
            except Exception as shot_err:
                print(f"[E2E] Could not capture failure screenshot: {shot_err}", flush=True)
            raise
        finally:
            context.close()
            browser.close()

    assert not page_errors, f"Uncaught page errors: {page_errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    print(
        f"PLAYWRIGHT_E2E_AND_RESPONSIVE_ALL_PASSED (account={email}, viewports={len(VIEWPORTS)})",
        flush=True,
    )


if __name__ == "__main__":
    run_all()
