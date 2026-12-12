"""Generate the actual quarter, parse its sections, and verify exported Office data."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,json
from bs4 import BeautifulSoup
from docx import Document
from pptx import Presentation

def run():
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)
        html=folder/"report.html"
        brief,extended=folder/"brief.html",folder/"extended.html"
        custom=folder/"custom.html"
        special=[folder/(x+".html") for x in ("lp","region","decision")]
        subprocess.run(["node","service/test_investor.cjs",str(html),str(brief),str(extended),str(folder/"policy.html"),str(custom),*map(str,special)],check=True)
        def parse(html):
            soup=BeautifulSoup(html.read_text("utf8"),"html.parser")
            blocks=[]
            for child in soup.select_one(".qr").find_all(recursive=False):
                rows=[[cell.get_text(strip=True) for cell in tr.select("th,td")] for tr in child.select("tr")]
                block=dict(title=child.name=="h2",text=child.get_text("\n",strip=True),rows=rows)
                if child.has_attr("data-series"):
                    block["chart"]=json.loads(child["data-series"])
                blocks.append(block)
            return blocks
        blocks=parse(html)
        assert len([b for b in blocks if "chart" in b])==4
        data=folder/"blocks.json"
        data.write_text(json.dumps(blocks,ensure_ascii=False),"utf8")
        subprocess.run(["node","service/test_exports.cjs",tmp,str(data)],check=True)
        doc=Document(folder/"check.docx")
        deck=Presentation(folder/"check.pptx")
        charts=[shape.chart for slide in deck.slides for shape in slide.shapes if shape.has_chart]
        assert len(charts)==4
        assert charts[0].series[0].values==(104,108,113,111)
        assert charts[1].series[1].values==(0,10,25,40)
        assert charts[2].series[0].values==(-18,6,1,0,-3)
        assert charts[3].series[0].values==(53,)
        values=[c.text for table in doc.tables for row in table.rows for c in row.cells]
        assert "-4.5" in values and "+0.5" in values and "模拟估值底稿 2026-09-30" in values
        slides_text=" ".join(shape.text for slide in deck.slides for shape in slide.shapes if shape.has_text_frame)
        slides_cells=[cell.text for slide in deck.slides for shape in slide.shapes if shape.has_table for row in shape.table.rows for cell in row.cells]
        assert "-4.5" in slides_text and "+0.5" in (slides_text+" ".join(slides_cells))
        for text in (slides_text," ".join(p.text for p in doc.paragraphs)):
            assert "引用依据" in text and "〔依据1〕 01 经营摘要 · 正文" in text
        assert "111" in values and "-18" in values and "53" in values and "未解释差额" in values
        assert any("经营摘要" in p.text for p in doc.paragraphs)
        print(f"Full quarterly Office output: {len(doc.tables)} Word tables (numeric fallback), {len(deck.slides)} slides, {len(charts)} editable charts")
        for path,expected in ((brief,2),(extended,1)):
            blocks=parse(path)
            data.write_text(json.dumps(blocks,ensure_ascii=False),"utf8")
            subprocess.run(["node","service/test_exports.cjs",tmp,str(data)],check=True)
            doc=Document(folder/"check.docx")
            deck=Presentation(folder/"check.pptx")
            charts=[shape.chart for slide in deck.slides for shape in slide.shapes if shape.has_chart]
            assert len(charts)==expected
            text=" ".join(shape.text for slide in deck.slides for shape in slide.shapes if shape.has_text_frame)
            cells=[c.text for table in doc.tables for row in table.rows for c in row.cells]
            if path==brief:
                assert charts[0].series[0].values==(113,111)
                assert "2025 年 Q4" not in cells and "模拟回单 1" not in text
            else:
                assert "2024 年 Q4" in cells and "2024 年 Q4" in text and "无可比数据" in text
                assert any(row.cells[0].text=="2024 年 Q4" and row.cells[1].text=="—" for t in doc.tables for row in t.rows)
                assert charts[0].series[0].values==(-18,6,1,0,-3)
        blocks=parse(custom)
        assert [b["text"].split("　",1)[1] for b in blocks if b["title"]]==["经营摘要","回款与总价值比较","行业资金分布","企业经营与风险","盈利能力比较","复核清单"]
        data.write_text(json.dumps(blocks,ensure_ascii=False),"utf8")
        subprocess.run(["node","service/test_exports.cjs",tmp,str(data)],check=True)
        doc=Document(folder/"check.docx")
        deck=Presentation(folder/"check.pptx")
        charts=[shape.chart for slide in deck.slides for shape in slide.shapes if shape.has_chart]
        assert len(charts)==3
        assert charts[0].series[0].values==(0,1.43,3.57,5.71) and charts[0].series[1].values==(104,108,113,111)
        assert charts[1].series[0].values==(53,)
        assert abs(charts[2].series[0].values[0]-74/1080*100)<1e-7
        assert "6.85" in [c.text for t in doc.tables for row in t.rows for c in row.cells]
        assert any("DPI 为 5.71%" in p.text and "较上季减少 2 个百分点" in p.text for p in doc.paragraphs)
        assert any("较上季减少 2 个百分点" in s.text for slide in deck.slides for s in slide.shapes if s.has_text_frame)
        print("Custom sections: Word notes, margin, editable trend and industry exposure verified")
        for path,expected in zip(special,[[(140,140,140,140),(0,0,0,8)],[(53,)],[(1250,310,620,1080),(126,26,61,74)]]):
            blocks=parse(path)
            data.write_text(json.dumps(blocks,ensure_ascii=False),"utf8")
            subprocess.run(["node","service/test_exports.cjs",tmp,str(data)],check=True)
            doc=Document(folder/"check.docx")
            deck=Presentation(folder/"check.pptx")
            charts=[s.chart for slide in deck.slides for s in slide.shapes if s.has_chart]
            assert any([series.values for series in chart.series]==expected for chart in charts),path.name
            cells=[c.text.replace(",","") for t in doc.tables for row in t.rows for c in row.cells]
            assert all(str(n) in cells for line in expected for n in line)
            if path.stem=="region":
                slide_cells=[shape.text.replace(",","") for slide in deck.slides for shape in slide.shapes if shape.has_text_frame]
                assert "DEMO-PRIVATE" not in path.read_text("utf8")
                assert any("净流入 6.75" in p.text for p in doc.paragraphs)
                for value in ("退出回款","37.5","现金分红","1.25","8732.56","9012","-279.44","2026-10-08","913706000000000001","200（2 支）"):
                    assert value in cells and value in slide_cells,value
                assert any("直投成本 50 万元，经下级基金折算的间接成本 3 万元" in p.text for p in doc.paragraphs)
            if path.stem!="lp":
                token="合计53万元" if path.stem=="region" else "增加460万元"
                assert any(token in p.text for p in doc.paragraphs)
                assert any(token in s.text for slide in deck.slides for s in slide.shapes if s.has_text_frame)
        print("LP cumulative flows, regional look-through and single project trends verified in Word and PowerPoint")
        print("Two-quarter brief and eight-quarter returns export preserve data gaps and selected charts")
if __name__=="__main__":run()
