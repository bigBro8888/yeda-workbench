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

    def test_project_breadcrumb_and_origin(self):
        # The same project can be reached by drilling into a fund, or from a project list.
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("自管基金"))
        self.view.locator("#search [name=q]").fill("启明")
        self.button("搜索").click()
        branch = self.view.locator(".iv-branch-row").filter(has_text="辰屿微电").first
        project = branch.get_by_role("button", name="项目详情")
        project.scroll_into_view_if_needed()
        scroll = self.view.evaluate("el => el.scrollTop")
        project.click()
        path = self.view.get_by_role("navigation", name="面包屑导航")
        expect(path).to_contain_text("返回自管基金")
        expect(path.locator("li")).to_have_text(["直投项目管理", "辰屿微电", "项目概况"])
        expect(self.view.locator(".rv-tools [data-a=sourceBack],.rv-tools [data-a=listBack],.rv-tools [data-a=cloudGo]")).to_have_count(0)
        for width in [1432, 1024, 390, 320]:
            self.page.set_viewport_size({"width": width, "height": 794})
            origin = path.locator(".path-back").bounding_box()
            frame = self.view.bounding_box()
            self.assertLessEqual(origin["x"] - frame["x"], 30)
            self.assertLessEqual(origin["y"] + origin["height"], self.view.locator(".rv-header").bounding_box()["y"])
            self.assertTrue(self.view.evaluate("el => el.scrollWidth <= el.clientWidth"))
        self.page.set_viewport_size({"width": 1432, "height": 794})
        self.button("投后档案").click()
        expect(self.button("投后档案")).to_have_attribute("aria-pressed", "true")
        expect(self.page.locator("#menu [aria-current=page]")).to_have_text("投后管理")
        self.button("投前档案").click()
        self.button("投资流程").click()
        self.button("项目尽调").click()
        expect(path.locator("[aria-current=page]")).to_have_text("项目尽调")
        expect(self.view.locator(".rv-header .rv-subtabs .active")).to_have_text("项目尽调")
        path.get_by_role("button", name="辰屿微电").click()
        expect(path.locator("[aria-current=page]")).to_have_text("项目概况")
        path.locator(".path-back").click()
        expect(self.view.locator("#search [name=q]")).to_have_value("启明")
        self.assertAlmostEqual(self.view.evaluate("el => el.scrollTop"), scroll, delta=2)
        project.click()
        path.get_by_role("button", name="直投项目管理").click()
        expect(self.view.locator(".rv-header")).to_have_count(0)
        expect(self.view.locator(".list-intro h1")).to_have_text("直投项目管理")

    def test_fund_tree_back_and_forward(self):
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("自管基金/自管基金0"))
        self.view.locator(".iv-nest summary").click()
        toggle = self.view.locator(".iv-toggle").last
        toggle.click()
        expect(toggle).to_have_attribute("aria-expanded", "false")
        self.view.locator(".iv-nest").get_by_role("button", name="基金详情").first.click()
        path = self.view.locator(".workspace-path")
        expect(path).to_contain_text("返回启明先进制造一期")
        self.page.go_back()
        expect(self.view.locator(".iv-nest")).to_have_attribute("open", "")
        expect(toggle).to_have_attribute("aria-expanded", "false")
        self.page.go_forward()
        expect(path).to_contain_text("返回启明先进制造一期")
        path.locator(".path-back").click()
        expect(toggle).to_have_attribute("aria-expanded", "false")

    def test_example_and_receipt_paths(self):
        base = self.base.replace("#", "?demo=1#")
        self.page.goto(base + quote("投资报告/自管基金0/基金经营季报/2026Q2"))
        self.button("查看示例").click()
        path = self.view.locator(".workspace-path")
        expect(path).to_contain_text("返回业务档案")
        path.locator(".path-back").click()
        expect(self.view.locator("#iv-period")).to_have_value("2026 年 Q2")
        expect(self.view.locator("#iv-root")).to_have_value("自管基金0")
        self.view.locator(".qr-kpi [data-a=qr-trace]").nth(3).click()
        dialog = self.page.locator("#dialogForm")
        dialog.locator("[data-a=qr-receipt]").first.click()
        dialog.locator("h2 .dialog-back button").click()
        expect(dialog.locator("h2")).to_contain_text("DPI · 指标追溯")
        self.page.keyboard.press("Escape")
        self.page.goto(base + quote("驾驶舱/自管基金0/财务分析/累计付款/2026-01-01~2026-10-16"))
        self.button("查看回单穿透示例").click()
        expect(path).to_contain_text("返回业务数据")
        self.view.locator(".ca-grid button").nth(1).click()
        path.locator(".path-back").click()
        expect(self.page.locator("#ca-start")).to_have_value("2026-01-01")
        expect(self.page.locator("#ca-end")).to_have_value("2026-10-16")
        expect(self.page.locator("#cc-fund")).to_have_value("自管基金0")

    def test_showcase_is_isolated(self):
        self.page.goto(self.base + quote("首页"))
        # Create an edited archive under the original key as an existing visitor.
        legacy = self.page.evaluate("""() => {
            const old = investor.example();
            old.自管基金[0].基金简称 = '保留的档案';
            const value = JSON.stringify(old);
            localStorage.setItem('yeda.equity.reference.1', value);
            return value;
        }""")
        self.page.reload()
        self.assertFalse(self.page.evaluate("showingDemo"))
        self.assertEqual(self.page.evaluate("db.自管基金[0].基金简称"), "保留的档案")
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("首页"))
        self.assertTrue(self.page.evaluate("showingDemo"))
        self.assertEqual(self.page.evaluate("db.直投项目管理.length"), 20)
        self.page.evaluate("""async () => {
            db.自管基金[0].基金简称 = '独立演示修改';
            await persist();
        }""")
        self.page.reload()
        self.assertEqual(self.page.evaluate("db.自管基金[0].基金简称"), "独立演示修改")
        self.assertEqual(self.page.evaluate("localStorage.getItem('yeda.equity.reference.1')"), legacy)
        self.page.goto(self.base + quote("自管基金"))
        self.assertEqual(self.page.evaluate("db.自管基金[0].基金简称"), "保留的档案")

    def test_showcase_related_books(self):
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("数据穿透"))
        errors = self.page.evaluate("""() => {
            const bad = [], project = db.直投项目管理;
            for (const stage of projectStages)
              if (!project.some(p => p.项目状态 === stage)) bad.push(stage);
            for (const f of allFunds()) {
              const n = db.notes[f.id], lp = n['认缴/实缴信息'];
              if (total(lp, '认缴金额（万元）') !== f.基金认缴规模 ||
                  total(lp, '实缴金额（万元）') !== f.基金实缴规模) bad.push(f.id + ' commitments');
              if (total(n.已投子基金信息, '我方实缴规模（万元）') +
                  total(n.已投项目信息, '累计已投金额（万元）') !== f.已投资金额) bad.push(f.id + ' holdings');
              const a = fundReturns.analyze(db, f, quarterly.index('2026Q3'), quarterly.index);
              if (a.issues.length || Math.abs(a.gap) > .00001 || a.capital !== f.基金实缴规模) bad.push(f.id + ' returns');
              if (investor.trace(db, f).issues.length) bad.push(f.id + ' paths');
            }
            if (cashAudit.reconcile(db).rows.some(r=>r.issues.length)) bad.push('receipts');
            return bad;
        }""")
        self.assertEqual(errors, [])
        self.button("子基金报送").click()
        expect(self.view.locator(".fl-body")).to_contain_text("已入账 6 / 8 支")
        self.button("持仓对比").click()
        expect(self.view.locator(".fl-body")).to_contain_text("2 家发生变化")
        self.button("收益贡献").click()
        expect(self.view.locator(".fl-body")).to_contain_text("可比路径 12 / 14")
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("自管基金/自管基金0/文档资料/文档资料"))
        text = self.page.evaluate("""async () => {
            const item = db.notes['自管基金0'].文档资料[0];
            return (await fileStore('readonly', store => store.get(item.id))).text();
        }""")
        self.assertIn("虚拟演示数据", text)
        self.assertIn("累计投资成本", text)

    def test_mobile_category_and_menu(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("行业图谱"))
        categories = self.view.locator(".categoryNav button")
        categories.last.click()
        expect(self.view.locator(".categoryNav .active")).to_be_in_viewport()
        expect(self.view.locator(".categoryLayout tbody tr").first).to_be_visible()
        self.assertTrue(self.view.evaluate("el => el.scrollWidth <= el.clientWidth"))
        toggle = self.page.get_by_role("button", name="展开或折叠导航")
        toggle.click()
        expect(self.page.locator("#menu")).to_be_visible()
        self.page.keyboard.press("Escape")
        expect(self.page.locator("#menu")).to_be_hidden()
        expect(toggle).to_be_focused()

    def test_report_library_and_reading(self):
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("投资报告"))
        self.assertEqual(self.page.title(), "投资报告 · 投资管理系统")
        expect(self.page.locator(".brand strong span")).to_have_text("投资管理系统")
        tabs = self.view.locator(".iv-type-list button")
        self.assertEqual(tabs.count(), 11)
        for name in tabs.all_text_contents():
            self.button(name).click()
            expect(self.view.locator(".qr-cover h1")).to_have_text(name)
            text = self.page.evaluate("investor.screen(true)")
            self.assertIn("模拟数据", text, name)
            self.assertIn("投资管理系统", text, name)
            self.assertNotIn("业达投资云", text, name)
            self.assertIn("<h2>", text, name)
            self.assertNotIn("<button", text, name)
            self.assertNotIn("undefined", text, name)
            self.assertNotIn("NaN", text, name)
            if name == "领导汇报材料":
                self.assertIn("高风险 1 项", text)
                self.assertIn("逾期仅统计", text)
                self.assertIn("企业数已去重", text)
            if name == "LP 运营报告":
                self.assertIn("示例投资集团", text)
                self.assertNotIn("澄川智造", text)
        self.button("基金经营季报").click()
        for brand, expected in [("业达投资云", "投资管理系统"), ("示例管理机构", "示例管理机构")]:
            cover = self.page.evaluate("""brand => reportStudio.withTemplate({brand}, () => {
                const doc = new DOMParser().parseFromString(investor.screen(true), "text/html")
                return doc.querySelector(".qr-cover small").textContent
            })""", brand)
            self.assertIn(expected, cover)
        self.button("阅读模式").click()
        self.page.locator("#report-index").select_option("2")
        expect(self.view.locator(".iv-doc>h2").nth(2)).to_be_in_viewport()
        self.page.keyboard.press("Escape")
        expect(self.button("阅读模式")).to_be_visible()
        self.page.set_viewport_size({"width": 390, "height": 844})
        expect(self.page.locator("#iv-type")).to_be_visible()
        self.assertTrue(self.view.evaluate("el => el.scrollWidth <= el.clientWidth"))


if __name__ == "__main__":
    unittest.main()
