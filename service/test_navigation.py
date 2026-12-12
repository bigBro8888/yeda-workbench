"""Browser regressions for tab switching and returning from a record."""
from http.server import ThreadingHTTPServer
from threading import Thread
from urllib.parse import quote
import unittest

from preview import Preview

try:
    from playwright.sync_api import sync_playwright, expect
except ImportError:
    sync_playwright = None


class QuietPreview(Preview):
    def log_message(self, *args):
        pass


@unittest.skipUnless(sync_playwright, "Browser checks require Playwright and Edge")
class NavigationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = ThreadingHTTPServer(("127.0.0.1", 0), QuietPreview)
        Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        cls.base = f"http://127.0.0.1:{server.server_port}/#"
        playwright = sync_playwright().start()
        cls.addClassCleanup(playwright.stop)
        cls.browser = playwright.chromium.launch(channel="msedge", headless=True)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 1432, "height": 794})
        self.addCleanup(self.page.close)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.view = self.page.locator("#view")

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def button(self, name):
        return self.view.get_by_role("button", name=name, exact=True)

    def test_collect(self):
        self.page.goto(self.base + quote("投后管理"))
        strip = self.view.locator(".post-tabs")
        original = strip.element_handle()
        top = strip.bounding_box()["y"]
        for name in strip.locator("button").all_text_contents():
            tab = strip.get_by_role("button", name=name, exact=True)
            tab.click()
            expect(tab).to_have_attribute("aria-pressed", "true")
            self.assertTrue(original.evaluate("el => el.isConnected"))
            self.assertAlmostEqual(strip.bounding_box()["y"], top, delta=1)
        self.button("收集中心").click()
        self.page.locator("#rv-year").select_option("2025")
        expect(self.view.locator(".rv-collect table")).to_contain_text("2025年")
        self.page.locator("#rv-term").select_option("二季度")
        expect(self.view.locator(".rv-collect table")).to_contain_text("2025年 二季度")
        self.button("子基金投资").click()
        self.button("待处理 2").click()
        expect(self.view.locator(".rv-filter .active")).to_have_text("待处理 2")
        self.button("报送任务").click()
        self.button("收集中心").click()
        self.button("去补录").first.click()
        self.button("‹ 返回收集中心").click()
        expect(self.page.locator("#rv-year")).to_have_value("2025")
        expect(self.page.locator("#rv-term")).to_have_value("二季度")
        expect(self.view.locator(".rv-filter .active")).to_have_text("待处理 2")

    def test_list_and_tabs(self):
        self.page.goto(self.base + quote("自管基金"))
        self.view.locator('[data-a="next"]').click()
        self.view.locator(".box .name").first.click()
        expect(self.view.locator(".rv-title")).to_be_visible()
        self.page.locator('#menu [data-v="投后管理"]').click()
        self.button("收集中心").click()
        expect(self.view.locator("#rv-year")).to_be_visible()
        self.page.locator('#tabs [data-a="workspaceTab"][data-v="自管基金"]').click()
        self.button("‹ 返回列表").click()
        expect(self.view.locator(".pager")).to_contain_text("第2/2页")
        self.page.locator('#tabs [data-a="workspaceTab"][data-v="投后管理"]').click()
        expect(self.view.locator("#rv-year")).to_be_visible()

    def test_reports_and_holdings(self):
        self.page.goto(self.base + quote("投资报告/sample/母基金穿透报告/2026Q2"))
        self.button("投资组合分析报告").click()
        expect(self.view.locator(".iv-type-list .active")).to_have_text("投资组合分析报告")
        self.button("母基金穿透报告").click()
        expect(self.view.locator("#iv-period")).to_have_value("2026Q2")
        self.button("数据穿透").click()
        self.button("企业明细").click()
        expect(self.button("企业明细")).to_have_attribute("aria-pressed", "true")
        self.button("集团持仓").click()
        expect(self.view.locator(".fl-all")).to_be_visible()
        self.button("单只基金").click()
        expect(self.view.locator("#iv-root")).to_have_value("sample")
        expect(self.button("企业明细")).to_have_attribute("aria-pressed", "true")


if __name__ == "__main__":
    unittest.main()
