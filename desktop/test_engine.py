import io
import os
from pathlib import Path
import tempfile
import unittest
import zipfile

import pymupdf as fitz
from PIL import Image
from engine import run


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="ospdf-test-")
        self.root = Path(self.temp.name)
        self.source = self.root / "ornek.pdf"
        with fitz.open() as doc:
            for i in range(3):
                page = doc.new_page(width=595, height=842)
                page.insert_text((50, 100), f"PUBLIC PAGE {i + 1}", fontsize=20)
                page.insert_text((50, 140), "SECRET 12345", fontsize=16)
            doc.save(self.source)
        self.tess = Path(__file__).parent / "tessdata"
        os.environ["TESSDATA_PREFIX"] = str(self.tess.resolve())

    def tearDown(self):
        self.temp.cleanup()

    def work(self, tool, options=None, paths=None):
        return run({"tool":tool,"paths":[str(p) for p in (paths or [self.source])],
                    "options":options or {},"outputDir":str(self.root / (tool + str(len(list(self.root.iterdir())))))})

    def pdf(self, tool, options=None, paths=None):
        return fitz.open(self.work(tool, options, paths)["outputs"][0])

    def test_raster_limit_rejects_oversized_page_before_allocation(self):
        huge = self.root / "huge.pdf"
        with fitz.open() as doc:
            doc.new_page(width=14000, height=14000)
            doc.save(huge)
        for tool in ("preview", "pdf-to-jpg", "flatten"):
            with self.subTest(tool=tool), self.assertRaisesRegex(ValueError, "güvenli sınır"):
                self.work(tool, paths=[huge])

    def test_merge_and_all_split_results(self):
        with self.pdf("merge", paths=[self.source, self.source]) as doc:
            self.assertEqual(len(doc), 6)
        results = self.work("split", {"ranges":"1, 2-3"})["outputs"]
        self.assertEqual(len(results), 3)
        with zipfile.ZipFile(results[0]) as archive:
            self.assertEqual(len(archive.namelist()), 2)
        with fitz.open(results[2]) as doc:
            self.assertEqual(len(doc), 2)

    def test_reorder_remove_extract_and_invalid_pages(self):
        with self.pdf("organize", {"pages":"3,1"}) as doc:
            self.assertIn("PAGE 3", doc[0].get_text())
            self.assertEqual(len(doc), 2)
        with self.pdf("remove-pages", {"pages":"2"}) as doc:
            self.assertEqual(len(doc), 2)
            self.assertIn("PAGE 3", doc[1].get_text())
        with self.pdf("extract-pages", {"pages":"2"}) as doc:
            self.assertEqual(len(doc), 1)
            self.assertIn("PAGE 2", doc[0].get_text())
        with self.assertRaises(ValueError): self.work("organize", {"pages":"0"})
        with self.assertRaises(ValueError): self.work("remove-pages", {"pages":"1-3"})

    def test_rotation_crop_page_numbers_and_unicode_watermark(self):
        with self.pdf("rotate", {"angle":90,"pages":"2"}) as doc:
            self.assertEqual(doc[1].rotation,90)
            self.assertEqual(doc[0].rotation,0)
        with self.pdf("crop", {"margin":10}) as doc:
            self.assertLess(doc[0].rect.width,595)
        with self.pdf("page-numbers", {"start":7}) as doc:
            self.assertIn("7",doc[0].get_text())
            self.assertIn("9",doc[2].get_text())
        with self.pdf("watermark", {"text":"ÖZEL ÇALIŞMA"}) as doc:
            self.assertIn("ÖZEL ÇALIŞMA",doc[0].get_text())

    def test_stamped_text_reads_upright_on_rotated_and_cropped_pages(self):
        for angle in (0, 90, 180, 270):
            for crop in (None, (30, 60, 560, 780)):
                source = self.root / f"turned-{angle}-{bool(crop)}.pdf"
                with fitz.open() as doc:
                    page = doc.new_page(width=595, height=842)
                    if crop:
                        page.set_cropbox(fitz.Rect(crop))
                    page.set_rotation(angle)
                    doc.save(source)
                for tool, options, expected_y in (("page-numbers", {"start": 7}, None),
                                                  ("watermark", {"text": "TASLAK"}, 0.5)):
                    with self.subTest(tool=tool, angle=angle, crop=crop), self.pdf(tool, options, [source]) as doc:
                        page = doc[0]
                        line = page.get_text("dict")["blocks"][0]["lines"][0]
                        box = fitz.Rect(line["bbox"]) * page.rotation_matrix
                        direction = fitz.Point(line["dir"]) * fitz.Matrix(page.rotation)
                        self.assertAlmostEqual(direction.x, 1, places=3)
                        self.assertAlmostEqual(direction.y, 0, places=3)
                        self.assertAlmostEqual((box.x0 + box.x1) / 2, page.rect.width / 2, delta=3)
                        if expected_y:
                            self.assertAlmostEqual((box.y0 + box.y1) / 2 / page.rect.height, expected_y, delta=0.08)
                        else:
                            self.assertGreater(box.y0, page.rect.height - 45)
                            self.assertLess(box.y1, page.rect.height)

    def outlined(self):
        path = self.root / "outlined.pdf"
        with fitz.open(self.source) as doc:
            doc.set_toc([[1, "Bir", 1, 100], [2, "Iki", 2, 300], [3, "Uc", 3, 500], [1, "Web", -1,
                         {"kind": fitz.LINK_URI, "uri": "https://example.com/"}]])
            doc.save(path)
        return path

    @staticmethod
    def outline(doc):
        return [(level, title, page) for level, title, page in doc.get_toc()]

    def test_bookmarks_follow_their_pages(self):
        source = self.outlined()
        with fitz.open(source) as doc:
            positions = [entry[3].get("to") for entry in doc.get_toc(simple=False)[:3]]
        with self.pdf("merge", paths=[source, source]) as doc:
            self.assertEqual(self.outline(doc), [
                (1, "Bir", 1), (2, "Iki", 2), (3, "Uc", 3), (1, "Web", -1),
                (1, "Bir", 4), (2, "Iki", 5), (3, "Uc", 6), (1, "Web", -1)])
            entries = doc.get_toc(simple=False)
            for expected, entry in zip(positions, entries[:3]):
                self.assertAlmostEqual(entry[3]["to"].x, expected.x, delta=1)
                self.assertAlmostEqual(entry[3]["to"].y, expected.y, delta=1)
            self.assertEqual(entries[3][3]["uri"], "https://example.com/")
        with self.pdf("organize", {"pages": "3,1"}, [source]) as doc:
            # "Iki" is gone with page 2, so its child moves up one level.
            self.assertEqual(self.outline(doc), [(1, "Bir", 2), (2, "Uc", 1), (1, "Web", -1)])
        with self.pdf("remove-pages", {"pages": "1"}, [source]) as doc:
            self.assertEqual(self.outline(doc), [(1, "Iki", 1), (2, "Uc", 2), (1, "Web", -1)])
        parts = self.work("split", {"ranges": "1, 2-3"}, [source])["outputs"]
        with fitz.open(parts[2]) as doc:
            self.assertEqual(self.outline(doc), [(1, "Iki", 1), (2, "Uc", 2), (1, "Web", -1)])
        with self.pdf("flatten", paths=[source]) as doc:
            self.assertEqual(len(doc.get_toc()), 4)

    def test_encrypt_reject_wrong_password_and_unlock(self):
        encrypted = self.work("protect", {"newPassword":"sifre-123"})["outputs"][0]
        with fitz.open(encrypted) as doc: self.assertTrue(doc.needs_pass)
        with self.assertRaises(ValueError): self.work("unlock", {"password":"yanlis"},[encrypted])
        with self.pdf("unlock", {"password":"sifre-123"},[encrypted]) as doc:
            self.assertFalse(doc.needs_pass)
            self.assertIn("SECRET",doc[0].get_text())

    def test_redaction_removes_text_and_preserves_other_content(self):
        with self.pdf("redact", {"marks":[{"page":1,"kind":"rect","x":0.075,"y":0.14,"width":0.5,"height":0.05}]}) as doc:
            self.assertNotIn("SECRET",doc[0].get_text())
            self.assertIn("PUBLIC",doc[0].get_text())
            self.assertIn("SECRET",doc[1].get_text())
        with fitz.open(self.source) as doc: self.assertIn("SECRET",doc[0].get_text())

    def test_redaction_drops_bookmarks_that_could_repeat_the_secret(self):
        with self.pdf("redact", {"marks":[{"page":1,"kind":"rect","x":0.075,"y":0.14,"width":0.5,"height":0.05}]},[self.outlined()]) as doc:
            self.assertEqual(doc.get_toc(), [])

    def test_edit_and_visual_signature(self):
        mark={"page":1,"kind":"text","x":0.1,"y":0.3,"width":0.8,"height":0.2,"text":"Türkçe açıklama","size":16}
        with self.pdf("edit", {"marks":[mark]}) as doc:
            self.assertIn("Türkçe açıklama",doc[0].get_text())
        image=Image.new("RGB",(100,40),"blue");buffer=io.BytesIO();image.save(buffer,"PNG")
        import base64
        mark.update(kind="image",image="data:image/png;base64,"+base64.b64encode(buffer.getvalue()).decode())
        with self.pdf("sign", {"marks":[mark]}) as doc: self.assertTrue(doc[0].get_images())

    def test_redaction_coordinates_on_rotated_page(self):
        rotated=self.root/"rotated.pdf"
        with fitz.open(self.source) as doc:
            doc[0].set_rotation(90)
            rectangle=doc[0].search_for("SECRET")[0] * doc[0].rotation_matrix
            r=doc[0].rect
            mark={"page":1,"kind":"rect","x":rectangle.x0/r.width,"y":rectangle.y0/r.height,
                  "width":rectangle.width/r.width,"height":rectangle.height/r.height}
            doc.save(rotated)
        with self.pdf("redact",{"marks":[mark]},[rotated]) as doc:
            self.assertNotIn("SECRET",doc[0].get_text())
            self.assertIn("PUBLIC",doc[0].get_text())

    def test_text_markdown_word_and_powerpoint(self):
        for tool in ("pdf-to-text","pdf-to-markdown"):
            path=self.work(tool)["outputs"][0]
            self.assertIn("PUBLIC PAGE 1",Path(path).read_text(encoding="utf-8"))
        from docx import Document
        doc=Document(self.work("pdf-to-word")["outputs"][0])
        self.assertTrue(any("PUBLIC PAGE 1" in p.text for p in doc.paragraphs))
        from pptx import Presentation
        ppt=Presentation(self.work("pdf-to-ppt")["outputs"][0])
        self.assertEqual(len(ppt.slides),3)

    def test_tables_to_excel_keep_formula_text(self):
        path=self.root/"table.pdf"
        with fitz.open() as doc:
            page=doc.new_page()
            for x in (50,220,390): page.draw_line((x,50),(x,170))
            for y in (50,90,130,170): page.draw_line((50,y),(390,y))
            for row,values in enumerate([("Name","Value"),("Alpha","=1+1"),("Beta","42")]):
                for col,value in enumerate(values): page.insert_text((60+170*col,75+40*row),value,fontsize=12)
            doc.save(path)
        from openpyxl import load_workbook
        workbook=load_workbook(self.work("pdf-to-excel",paths=[path])["outputs"][0])
        self.assertEqual(workbook.active["B2"].value,"=1+1")
        self.assertEqual(workbook.active["B2"].data_type,"s")
        workbook.close()

    def test_images_preview_flatten_and_extract(self):
        preview=self.work("preview",{"page":2})["outputs"][0]
        with Image.open(preview) as image: self.assertGreater(image.width,100)
        path=self.root/"image.png";Image.new("RGB",(300,400),"white").save(path)
        images_pdf=self.work("jpg-to-pdf",paths=[path,path])["outputs"][-1]
        with fitz.open(images_pdf) as doc: self.assertEqual(len(doc),2)
        extracted=self.work("extract-images",paths=[images_pdf])["outputs"]
        self.assertGreaterEqual(len(extracted),1)
        results=self.work("pdf-to-jpg")["outputs"]
        self.assertEqual(len(results),4)
        with self.pdf("flatten") as doc:
            self.assertEqual(doc[0].get_text(),"")
            self.assertTrue(doc[0].get_images())

    def test_form_info_and_fill(self):
        path=self.root/"form.pdf"
        with fitz.open() as doc:
            page=doc.new_page();widget=fitz.Widget();widget.field_name="Name";widget.field_type=fitz.PDF_WIDGET_TYPE_TEXT;widget.rect=fitz.Rect(50,50,250,80);page.add_widget(widget);doc.save(path)
        info=self.work("info",paths=[path])
        self.assertEqual(info["fields"][0]["name"],"Name")
        with self.pdf("fill-forms",{"fields":{"Name":"Alex"}},[path]) as doc:
            self.assertEqual(next(doc[0].widgets()).field_value,"Alex")

    def test_compare_metadata_repair_compress(self):
        changed=self.root/"changed.pdf"
        with fitz.open(self.source) as doc:
            doc[0].insert_text((50,220),"ADDED TEXT");doc.set_metadata({"author":"Private"});doc.save(changed)
        report=self.work("compare",paths=[self.source,changed])["outputs"][0]
        self.assertIn("+ADDED TEXT",Path(report).read_text(encoding="utf-8"))
        with self.pdf("metadata",paths=[changed]) as doc:self.assertFalse(doc.metadata.get("author"))
        with self.pdf("repair") as doc:self.assertEqual(len(doc),3)
        compressed=self.work("compress")["outputs"][0]
        self.assertLessEqual(Path(compressed).stat().st_size,self.source.stat().st_size)

    def test_true_offline_ocr_on_rasterized_page(self):
        if not (self.tess/"eng.traineddata").exists(): self.skipTest("Run prepare.py first")
        scan=self.root/"scan.pdf"
        with fitz.open(self.source) as doc,fitz.open() as out:
            page=out.new_page(width=595,height=842);page.insert_image(page.rect,pixmap=doc[0].get_pixmap(dpi=150));out.save(scan)
        with self.pdf("ocr",{"language":"eng"},[scan]) as doc:
            self.assertIn("PUBLIC",doc[0].get_text())

    def test_office_input_conversion(self):
        if not self.work("capabilities")["office"]: self.skipTest("LibreOffice not installed")
        from docx import Document
        source=self.root/"ornek.docx";doc=Document();doc.add_paragraph("OFFICE CONVERSION");doc.save(source)
        with self.pdf("word-to-pdf",paths=[source]) as output:self.assertIn("OFFICE CONVERSION",output[0].get_text())
        extensionless=self.root/"stored-file-id"
        extensionless.write_bytes(source.read_bytes())
        with self.pdf("word-to-pdf",{"inputNames":["ornek.docx"]},[extensionless]) as output:
            self.assertIn("OFFICE CONVERSION",output[0].get_text())


if __name__=="__main__": unittest.main()
