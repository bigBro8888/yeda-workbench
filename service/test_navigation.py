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
        # The shared entry always opens the demo. Originals are behind the explicit selector.
        self.page.reload()
        self.assertTrue(self.page.evaluate("showingDemo"))
        self.page.goto(self.base.replace("#", "?demo=0#") + quote("首页"))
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
        self.page.goto(self.base.replace("#", "?demo=0#") + quote("自管基金"))
        self.assertEqual(self.page.evaluate("db.自管基金[0].基金简称"), "保留的档案")

    def test_returning_visitor_and_fund_details(self):
        self.page.goto(self.base + quote("首页"))
        before = self.page.evaluate("""() => {
            const archive = investor.example();
            const previous = demoData.create();
            previous.自管基金[0].基金简称 = "上版演示修改";
            localStorage.setItem("yeda.equity.reference.1", JSON.stringify(archive));
            localStorage.setItem("yeda.showcase.v1", JSON.stringify(previous));
            return [JSON.stringify(archive), JSON.stringify(previous)];
        }""")
        path = quote("参股基金/参股基金2")
        self.page.goto(self.base.replace("#", "?v=prd#") + path)
        mode = self.page.locator("#data-mode")
        expect(mode).to_have_value("1")
        expect(self.view.locator(".rv-title h1")).to_have_text("新源成长基金联合投资合伙企业（有限合伙）")
        expect(self.view.locator(".rv-empty,.iv-none")).to_have_count(0)
        expect(self.view).to_contain_text("临湾数字产业基金")
        expect(self.view).to_contain_text("辰屿微电")
        for label in ["投资人出资", "资金流水"]:
            block = self.view.locator(".rv-block").filter(has_text=label).first
            self.assertGreater(block.locator("tbody tr").count(), 0)
        expect(self.view.locator(".rv-fields")).not_to_have_count(0)
        self.assertNotIn("—", self.view.locator(".rv-fields dd").all_text_contents())
        for value in ["0", "previous", "1"]:
            mode.select_option(value)
            self.page.wait_for_url(lambda url: url.endswith("&demo=" + value + "#" + path), timeout=5000)
            expect(mode).to_have_value(value)
            self.assertEqual(self.page.evaluate("rid"), "参股基金2")
            if value == "0":
                self.assertFalse(self.page.evaluate("showingDemo"))
                expect(self.view.locator(".rv-empty")).to_have_count(2)
            elif value == "previous":
                self.assertEqual(self.page.evaluate("db.自管基金[0].基金简称"), "上版演示修改")
        expect(self.view.locator(".rv-empty")).to_have_count(0)
        self.assertEqual(before, self.page.evaluate("""["yeda.equity.reference.1","yeda.showcase.v1"]
                         .map(k => localStorage.getItem(k))"""))

    def test_showcase_ledger_and_detail_coverage(self):
        self.page.goto(self.base + quote("自管基金"))
        missing = self.page.evaluate("""() => {
            const missing = [];
            for (const name of Object.keys(ledgerLayout)) {
                const cols = ledgerColumns(ledgerSchema(name)), rows = ledgerRows(name);
                if (!rows.length) missing.push(name);
                for (const row of rows) for (const col of cols) {
                    const value = ledgerValue(row, col, name);
                    if (value == null || ["", "—", "NaN", "undefined"].includes(String(value)))
                        missing.push([name, row.id, col.key]);
                }
            }
            for (const kind of ["自管基金", "参股基金", "直投项目管理"]) {
                page = kind;
                for (const r of db[kind]) {
                    rid = r.id;
                    for (const mode of (proj() ? ["pre","post"] : [""])) {
                        detailMode = mode;
                        const docs = db.notes[r.id].文档资料;
                        for (const doc of docs) {
                            if (demoData.file(doc.id).size < 180) missing.push(doc.id);
                        }
                        for (const category of documentCategories(docs)) {
                            if (!docs.some(doc=>doc.类别 === category)) missing.push([r.id, category]);
                        }
                        for (const [section, tabs] of Object.entries(currentGroups())) {
                            for (const tab of tabs.length ? tabs : [""]) {
                                group = section;
                                sub = tab;
                                const el = document.createElement("div");
                                el.innerHTML = detailPage(r);
                                if (el.querySelector(".empty, .rv-empty, .iv-none") ||
                                    (sub && !el.querySelector("tbody tr")))
                                    missing.push([kind,r.id,section,tab]);
                            }
                        }
                    }
                }
            }
            return missing;
        }""")
        self.assertEqual(missing, [])

    def test_each_portfolio_report(self):
        self.page.goto(self.base + quote("投资报告"))
        failed = self.page.evaluate("""() => {
            const titles = Array.from(document.querySelectorAll(".iv-type-list button"), b=>b.textContent);
            const failed = [];
            for (const fund of allFunds()) for (const kind of titles) {
                rid = fund.id;
                group = kind;
                const doc = document.createElement("div");
                doc.innerHTML = investor.screen(true);
                if (doc.querySelector(".empty") || !doc.querySelector(".qr-cover") ||
                    !doc.querySelector("tbody tr") || !doc.textContent.includes(fund.基金名称) ||
                    /NaN|undefined/.test(doc.textContent)) failed.push([fund.id, kind]);
            }
            return failed;
        }""")
        self.assertEqual(failed, [])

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
        expect(self.view.locator(".fl-body")).to_contain_text("4 家发生变化")
        changes = self.view.locator(".fl-body summary")
        expect(changes.filter(has_text="不再持有")).to_have_count(2)
        expect(changes.filter(has_text="路径或权益变动")).to_have_count(2)
        self.button("收益贡献").click()
        expect(self.view.locator(".fl-body")).to_contain_text("可比路径 12 / 14")
        self.page.goto(self.base.replace("#", "?demo=1#") + quote("自管基金/自管基金0/文档资料/文档资料"))
        text = self.page.evaluate("""async () => {
            const item = db.notes['自管基金0'].文档资料[0];
            return (await fileStore('readonly', store => store.get(item.id))).text();
        }""")
        self.assertIn("虚拟演示数据", text)
        self.assertIn("累计投资成本", text)
        self.button("会议纪要").click()
        with self.page.expect_download() as result:
            self.view.locator(".docList tbody").get_by_role("button", name="下载").first.click()
        memo = result.value.path().read_text(encoding="utf-8-sig")
        self.assertIn("三季度经营专题会", memo)
        self.assertIn("会议结果", memo)
        self.assertNotIn("[object Object]", memo)

    def test_historical_ownership(self):
        base = self.base.replace("#", "?demo=1#")
        self.page.goto(base + quote("参股基金/参股基金2/基金投资情况/权益变更"))
        row = self.view.locator(".eq-panel tbody tr").filter(has_text="辰屿微电").first
        expect(row.locator("b")).to_have_text("9.23%")
        self.view.locator("#eq-cut").fill("2025-12-16")
        expect(row.locator("b")).to_have_text("10%")
        self.button("回到今天").click()
        row.get_by_text("登记变更").click()
        form = self.page.locator("#dialogForm")
        form.locator("[name=date]").fill("2026-10-10")
        form.locator("[name=after]").fill("8.5")
        form.locator("[name=basis]").fill("增资协议 TZ-121")
        expect(form.locator("#eq-preview")).to_contain_text("-0.73 个百分点")
        form.get_by_text("保存", exact=True).click()
        expect(row.locator("b")).to_have_text("8.5%")
        self.page.reload()
        expect(row.locator("b")).to_have_text("8.5%")
        self.view.locator("#eq-cut").fill("2026-09-30")
        expect(row.locator("b")).to_have_text("9.23%")
        self.button("按此日穿透").click()
        path = self.view.locator(".fp-line").filter(has_text="辰屿微电").first
        path.get_by_text("持仓详情",exact=True).click()
        path.get_by_text("权益变更记录 · 1",exact=True).click()
        expect(path).to_contain_text("第二轮增资协议")
        expect(path).not_to_contain_text("TZ-121")
        totals = self.page.evaluate("""()=>["2025-12-16","2025-12-17","2026-10-10"].map(date=>
            investor.trace(db,db.自管基金[0],date).rows.find(x=>x.t?.id==='P6').total)""")
        for actual, expected in zip(totals, [.005, .004615, .00425]):
            self.assertAlmostEqual(actual, expected)
        for q, rate, end in [("2025Q3","10%","2025-09-30"), ("2026Q3","9.23%","2026-09-30")]:
            self.page.goto(base + quote("投资报告/参股基金2/母基金穿透报告/" + q))
            expect(self.view).to_contain_text("持仓截至 " + end)
            path = self.view.locator("tr").filter(has_text="辰屿微电股权投资项目").first
            expect(path).to_contain_text(rate)
            expect(path).to_contain_text("2,800")
        self.page.goto(base + quote("投资报告/自管基金0/母基金穿透报告/2026Q3"))
        change = self.view.locator("tr").filter(has_text="蓝湾海工").filter(has_text="部分转让").filter(has_text="9.23%")
        expect(change).to_contain_text("6.46%")
        expect(self.view.locator("tr").filter(has_text="不再持有")).to_have_count(2)
        expect(self.view).to_contain_text("0.4615%")

    def test_filing_and_cutoff(self):
        base = self.base.replace("#", "?demo=review#")
        self.page.goto(base + quote("投资报告/自管基金0/投后风险报告/2026年 三季度"))
        expect(self.view).to_contain_text("截至 2026-09-30")
        expect(self.view).not_to_contain_text("2026-10-13")
        self.page.goto(base + quote("投资报告/自管基金0/母基金穿透报告/2026Q3"))
        self.button("报送稿封存").click()
        dialog = self.page.locator("#modal")
        dialog.locator("[name=recipient]").fill("投后管理部")
        dialog.locator("[name=serial]").fill("TEST-003")
        dialog.get_by_text("确认封存", exact=True).click()
        expect(dialog).to_contain_text("已核验 SHA-256")
        with self.page.expect_download() as download:
            dialog.get_by_text("下载封存件").click()
        import hashlib
        content = download.value.path().read_bytes()
        self.assertIn("投后管理部", content.decode())
        expect(dialog).to_contain_text(hashlib.sha256(content).hexdigest())
        dialog.get_by_text("关闭",exact=True).click()
        self.page.goto(base + quote("投资报告/自管基金0/母基金穿透报告/2026Q2"))
        self.button("保存快照").click()
        dialog.get_by_text("跨期对比",exact=True).first.click()
        expect(dialog.locator("#rd-base")).to_contain_text("2026Q3")
        expect(dialog).to_contain_text("修改")
        self.assertIsNone(self.page.evaluate("localStorage.getItem('yeda.showcase.v2')"))

    def test_fee_payment_and_chat(self):
        base = self.base.replace("#", "?demo=review#")
        self.page.goto(base + quote("管理费缴费通知"))
        self.assertIn("438 万元", self.page.evaluate("chatLookup('哪些管理费待付',{turns:[]}).text"))
        self.view.locator("[data-a=fee-open]").first.click()
        dialog = self.page.locator("#modal")
        dialog.get_by_text("登记回单").click()
        dialog.locator("[name=回单编号]").fill("TEST-2026-123")
        dialog.get_by_text("确认回单").click()
        expect(dialog).not_to_be_visible()
        expect(self.view).to_contain_text("318 万元")
        self.button("管理费计提").click()
        expect(dialog).to_contain_text("本期已登记管理费")
        dialog.locator("[name=period]").select_option("2027Q1")
        dialog.locator("[name=basis]").fill("测试合同第十条")
        dialog.locator("[name=rate]").fill("12")
        dialog.get_by_text("生成计提单").click()
        expect(self.view).to_contain_text("GL-2027Q1")
        row = self.view.locator("tbody tr").filter(has_text="GL-2027Q1")
        expect(row).to_contain_text("1200")
        expect(row).to_contain_text("草稿")
        expect(row).to_contain_text("提交审批")
        self.assertEqual(self.page.evaluate("cashAudit.reconcile(db).rows.filter(x=>x.issues.length).length"),0)

    def test_scheduled_fee_and_timeline(self):
        base = self.base.replace("#", "?demo=review#")
        self.page.goto(base + quote("管理费缴费通知"))
        self.button("管理费计提").click()
        dialog = self.page.locator("#modal")
        dialog.locator("[name=period]").select_option("2024Q3")
        dialog.locator("[name=basis]").fill("合伙协议")
        dialog.get_by_text("按季自动计提").click()
        dialog.locator("[name=count]").fill("12")
        dialog.get_by_text("启用季度规则").click()
        expect(dialog).to_contain_text("待计提 2026Q4")
        self.page.reload()
        self.button("季度规则").click()
        expect(dialog).to_contain_text("9 季")
        self.assertEqual(self.page.evaluate("db.settings.feePlans[0].runs.filter(x=>x.result.startsWith('GL-')).length"),1)
        dialog.get_by_text("停用",exact=True).click()
        expect(dialog).to_contain_text("已停用")
        dialog.get_by_text("关闭",exact=True).click()
        self.page.goto(base + quote("投后管理//风险监测"))
        self.button("整改历史查询").click()
        dialog.locator("#watch-cut").fill("2025-12-31")
        expect(dialog).to_contain_text("已销号 0 项")
        expect(dialog).not_to_contain_text("已复查经营台账")
        dialog.locator("#watch-cut").fill("2026-03-31")
        expect(dialog).to_contain_text("已复查经营台账")

    def test_external_signals_and_rounds(self):
        self.page.goto(self.base.replace("#", "?demo=review#") + quote("投后管理//风险监测"))
        self.button("导入风险线索").click()
        import json
        row = dict(id="test",code=self.page.evaluate("db.直投项目管理[0].统一社会信用代码"),
                   date="2026-10-23",type="工商变更",source="测试源",title="经营范围待查",url="https://example.org/")
        dialog = self.page.locator("#modal")
        dialog.locator("#feed-upload").set_input_files(dict(name="feed.json",mimeType="application/json",
            buffer=json.dumps(dict(items=[row,row])).encode()))
        expect(dialog).to_contain_text("新增 1 条 · 重复 1 条")
        dialog.get_by_text("确认导入").click()
        expect(self.view).to_contain_text("经营范围待查")
        self.assertIn("经营范围待查", self.page.evaluate("chatLookup('工商变更',{turns:[]}).text"))
        self.assertEqual(self.page.evaluate("""()=>['2024-09-11','2024-09-12'].map(cut=>
          investor.trace(db,db.自管基金[0],cut).rows.find(x=>x.t?.id==='P5').exposure)"""),[840,1050])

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
