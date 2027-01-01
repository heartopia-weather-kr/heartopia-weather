"""Exercise the distributed annual file in real desktop and mobile viewports."""
import functools
import json
import threading
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
release = json.loads((ROOT / "annual-weather.json").read_text(encoding="utf-8"))
BASIS = "데이터 확인일: " + release["checkedDate"].replace("-", ".")


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def expect_date(page, date):
    expect(page.locator("#today-date")).to_have_attribute("datetime", date)
    expect(page.locator(".day-card")).to_have_count(7)
    expect(page.locator("#calculator-date option")).to_have_count(9)
    expect(page.locator("#status")).to_have_text(BASIS)
    expect(page.locator(".clock-hour")).to_have_count(12)


def run(browser, url, options):
    context = browser.new_context(timezone_id="America/Los_Angeles", **options)
    context.grant_permissions(["clipboard-read", "clipboard-write"])
    context.route("**/notice.json?*", lambda route: route.fulfill(json={"enabled": False}))
    page = context.new_page()
    errors = []
    requests = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url))
    clock = page.clock
    clock.install(time=datetime.fromisoformat("2026-11-25T23:59:00+09:00"))
    page.route("**/manual-redeem-codes.json*", lambda route: route.fulfill(json={"codes":[
        {"code":" SAMPLE77 ", "registeredAt":"2026-11-24T15:00:00Z", "rewards":"골드 ×50,000, 비료 ×2", "expiresAt":None, "type":"special"},
        {"code":"UNKNOWN77", "expiresAt":None}]}))
    page.route("**/redeem-codes.json*", lambda route: route.fulfill(json={"codes":[
        {"code":"sample77","expiresAt":"2027-02-01T12:00:00Z"}]}))
    page.goto(url)
    expect_date(page, "2026-11-25")
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.locator('[data-theme-choice="midnight"]').click()
    expect(page.locator("html")).to_have_attribute("data-theme", "midnight")
    expect(page.locator(".hero .icon-midnight").first).to_have_css("display", "block")
    page.locator("#weather-copy").click()
    expect(page.locator("#weather-copy-text")).to_contain_text("복사 완료")
    assert "11월 25일" in page.evaluate("navigator.clipboard.readText()")
    page.locator("#redeem-open").click()
    expect(page.locator("#redeem-dialog")).to_be_visible()
    expect(page.locator("#redeem-active-count")).to_have_text("2")
    expect(page.locator("#redeem-active .redeem-new")).to_have_count(1)
    page.locator("#redeem-close").click()
    page.locator("#redeem-open").click()
    expect(page.locator("#redeem-active .redeem-new")).to_have_count(1)
    expect(page.locator("#redeem-active")).to_contain_text("골드 ×50,000 · 비료 ×2")
    expect(page.locator("#redeem-active")).to_contain_text("2027.")
    expect(page.locator("#redeem-active")).to_contain_text("만료일 미확인")
    page.locator("#redeem-close").click()
    page.locator(".day-card").first.click()
    expect(page.locator("#periods .weather-row")).to_have_count(24)
    expect(page.locator("#periods .special-star").first).to_be_visible()
    page.locator("#view-grouped").click()
    expect(page.locator("#periods .weather-row")).to_have_count(6)
    page.locator("#forecast-close").click()
    clock.run_for(60_100)
    expect_date(page, "2026-11-26")
    page.locator("#redeem-open").click()
    expect(page.locator("#redeem-active .redeem-new")).to_have_count(0)
    page.locator("#redeem-close").click()
    expect(page.locator("#clock-am")).to_have_attribute("aria-pressed", "true")
    page.locator("#calculator-toggle").click()
    page.locator("#calculator-run").click()
    expect(page.locator("#calculator-result .result-summary")).to_contain_text("변동률")
    page.locator("#calculator-close").click()
    page.locator('[data-theme-choice="light"]').click()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    # Change the wall clock while timers are idle, then simulate foregrounding.
    clock.set_system_time(datetime.fromisoformat("2026-11-30T23:59:00+09:00"))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect_date(page, "2026-11-30")
    clock.run_for(60_100)
    expect_date(page, "2026-12-01")
    clock.set_system_time(datetime.fromisoformat("2026-12-08T12:00:00+09:00"))
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    expect_date(page, "2026-12-08")
    assert page.locator(".hero-forecast strong").first.inner_text() != "?"
    clock.set_system_time(datetime.fromisoformat("2026-12-31T23:59:00+09:00"))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect_date(page, "2026-12-31")
    expect(page.locator("#current-change")).to_have_text("⭕ 정기")
    expect(page.locator(".hero-forecast strong").last).not_to_have_text("?")
    clock.run_for(60_100)
    expect_date(page, "2027-01-01")
    expect(page.locator("#today-changes")).to_have_text(str(release["days"]["2027-01-01"]["changes"])+"회")
    expect(page.locator('.change-ring[data-hour="0"]')).to_have_count(1)
    expect(page.locator('.change-ring[data-hour="6"]')).to_have_count(1)
    clock.set_system_time(datetime.fromisoformat("2026-12-30T17:00:00+09:00"))
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    for theme in ["light","midnight"]:
        page.locator(f'[data-theme-choice="{theme}"]').click()
        expect(page.locator("html")).to_have_attribute("data-theme",theme)
        expect(page.locator("#current-change")).to_have_text("⭕ 정기")
        expect(page.locator('.change-ring[data-hour="18"]')).to_have_count(1)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#today-title button").click()
        page.locator("#view-full").click()
        day = release["days"]["2026-12-30"]
        for label in [str(day["changes"])+"회", str(day["changeRate"])+"%", day["status"].split(" ",1)[1]]:
            expect(page.locator("#day-summary")).to_contain_text(label)
        expect(page.locator("#periods")).to_contain_text("밤")
        expect(page.locator(".mark-changed")).to_have_count(day["changes"])
        page.locator("#forecast-close").click()
        expect(page.locator("#week-days .day-weather").nth(1)).to_have_text("달 무지개")
        page.locator("#special-open").click()
        expect(page.locator("#special-dialog")).to_be_visible()
        expect(page.locator("#special-list")).to_contain_text("2026.12.31")
        page.locator("#special-copy").click()
        expect(page.locator("#special-feedback")).to_have_text("검색 결과 복사 완료")
        lines = page.evaluate("navigator.clipboard.readText()").splitlines()
        assert lines[0] == "2026.12.31 (목) 유성우 18:00~24:00"
        assert lines[1] == "2027.01.01 (금) 유성우 00:00~06:00 · 달 무지개 12:00~18:00"
        assert len(lines) == page.locator(".special-day").count()
        assert any("[예정]" in line for line in lines)
        assert all("[예정]" in line for line in lines if line[:10] >= "2027.02.01")
        page.locator(".special-day-copy").nth(1).click()
        expect(page.locator("#special-feedback")).to_have_text("해당 날짜 복사 완료")
        assert page.evaluate("navigator.clipboard.readText()") == lines[1]
        page.locator("#special-filters").get_by_text("유성우", exact=True).click()
        page.locator("#special-copy").click()
        expect(page.locator("#special-feedback")).to_have_text("검색 결과 복사 완료")
        filtered = page.evaluate("navigator.clipboard.readText()").splitlines()
        assert 1 < len(filtered) < len(lines)
        assert all("유성우" in row and "무지개" not in row for row in filtered)
        expect(page.locator("#special-filters button")).to_have_text(["전체","무지개","유성우","오로라"])
        page.locator("#special-filters").get_by_text("무지개", exact=True).click()
        expect(page.locator("#special-dialog")).to_be_visible()
        expect(page.locator("#special-list")).to_contain_text("달 무지개")
        page.locator("#special-copy").click()
        expect(page.locator("#special-feedback")).to_have_text("검색 결과 복사 완료")
        rainbows = page.evaluate("navigator.clipboard.readText()").splitlines()
        assert rainbows[0] == "2027.01.01 (금) 달 무지개 12:00~18:00"
        assert any(") 무지개 " in row for row in rainbows)
        assert len(rainbows) == page.locator(".special-day").count()
        assert all("무지개" in row and "유성우" not in row and "오로라" not in row for row in rainbows)
        page.locator("#special-close").click()
        page.locator("#calendar-copy").click()
        expect(page.locator("#calendar-copy-text")).to_contain_text("복사 완료")
    # The newly registered months are provisional, with four known slots per day.
    clock.set_system_time(datetime.fromisoformat("2027-01-01T12:00:00+09:00"))
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    expect(page.locator("#calendar-month")).to_have_text("1월")
    expect(page.locator(".calendar-provisional")).to_have_count(0)
    page.locator("#calendar-next").click()
    expect(page.locator("#calendar-month")).to_have_text("2월")
    expect(page.locator(".calendar-provisional")).to_be_visible()
    expect(page.locator(".calendar-day")).to_have_count(28)
    expect(page.locator(".calendar-slot")).to_have_count(112)
    expect(page.locator(".calendar-unknown")).to_have_count(0)
    page.locator("#calendar-copy").click()
    assert "예정 날씨" in page.evaluate("navigator.clipboard.readText()").splitlines()[0]
    page.locator("#calendar-month").click()
    page.get_by_role("button", name="12월", exact=True).click()
    expect(page.locator(".calendar-day")).to_have_count(31)
    expect(page.locator(".calendar-unknown")).to_have_count(0)
    expect(page.locator(".calendar-provisional")).to_be_visible()
    page.locator("#calendar-next").click()
    expect(page.locator("#calendar-year")).to_have_text("2028년")
    expect(page.locator(".calendar-provisional")).to_have_count(0)
    expect(page.locator(".calendar-unknown")).to_have_count(124)
    page.locator("#calendar-prev").click()
    page.locator("#calendar-month").click()
    page.locator(".calendar-choices").get_by_role("button", name="1월", exact=True).click()
    viewport = page.viewport_size
    page.set_viewport_size({"width":320,"height":640})
    for selector in ["#calendar-year", "#calendar-year", "#special-open"]:
        page.locator(selector).click()
        assert page.evaluate("""() => {
          const box = s => document.querySelector(s).getBoundingClientRect();
          return document.documentElement.scrollWidth <= innerWidth &&
            box('#special-open').right <= box('#calendar-prev').left &&
            box('#calendar-next').right <= box('#calendar-copy').left &&
            box('#calendar-copy').right <= innerWidth;
        }""")
    assert page.locator("#special-dialog").evaluate("d => d.scrollWidth <= d.clientWidth")
    page.locator("#special-close").click()
    page.set_viewport_size(viewport)
    page.locator("#calculator-toggle").click()
    page.locator("#calculator-start").select_option("17")
    page.locator("#calculator-end").select_option("18")
    page.locator("#calculator-run").click()
    expect(page.locator("#calculator-result")).to_contain_text("변경 1회")
    page.locator("#calculator-close").click()
    from datetime import timedelta
    missing = datetime.fromisoformat(max(release["days"])+"T00:00:00+09:00")+timedelta(days=1)
    clock.set_system_time(missing)
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    expect_date(page,missing.date().isoformat())
    page.locator("#special-open").click()
    expect(page.locator("#special-copy")).to_be_disabled()
    expect(page.locator("#special-summary")).to_have_text("예보 대기 중")
    page.locator("#special-close").click()
    expect(page.locator("#today-changes")).to_have_text("?")
    expect(page.locator("#clock-center strong").first).to_have_text("?")
    page.locator("#weather-copy").click()
    expect(page.locator("#weather-copy-text")).to_have_text("예보 대기 중")
    page.locator("#calculator-toggle").click()
    page.locator("#calculator-run").click()
    expect(page.locator("#calculator-result .form-error")).to_contain_text("데이터가 없어")
    assert sum(url.endswith("/annual-weather.json") for url in requests) == 1
    assert not any("/weather.json" in url for url in requests)
    page.reload()
    expect_date(page, missing.date().isoformat())
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True)
                url = f"http://127.0.0.1:{server.server_port}"
                run(browser, url, {"viewport": {"width": 1536, "height": 1000}})
                print("PASS: desktop annual weather, KST date boundaries and UI")
                run(browser, url, {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True})
                print("PASS: mobile annual weather, KST date boundaries and UI")
        finally:
            server.shutdown()
