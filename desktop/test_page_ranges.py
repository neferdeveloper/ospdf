
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
import pymupdf as fitz
from engine import run

class PageRangeTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory(prefix="ospdf-ranges-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "ornek.pdf"
        with fitz.open() as doc:
            for n in range(1, 4):
                doc.new_page().insert_text((80, 80), f"SAYFA {n}")
            doc.save(self.source)
        self.original = self.source.read_bytes()
        self.outputs = self.root / "outputs"

    def run_tool(self, tool, **opts):
        return run({"tool":tool, "paths":[str(self.source)], "options":opts, "outputDir":str(self.outputs)})

    def test_late_invalid_split_creates_no_artifacts(self):
        for text in ("1,2-9", "1, ", "1,abc", "1," + "9"*6000):
            with self.subTest(text=text[:12]), self.assertRaisesRegex(ValueError, "Sayfa"):
                self.run_tool("split", ranges=text)
            self.assertEqual([], list(self.outputs.iterdir()))
        self.assertEqual(self.source.read_bytes(), self.original)

    def test_split_supports_pasted_typographic_dash(self):
        result = self.run_tool("split", ranges="1–2, 3")
        with fitz.open(result["outputs"][1]) as first, fitz.open(result["outputs"][2]) as second:
            self.assertEqual((2, 1), (len(first), len(second)))
            self.assertIn("SAYFA 3", second[0].get_text())

    def test_repeat_selection_rotates_once(self):
        result = self.run_tool("rotate", pages="1, 1–2", angle=90)
        with fitz.open(result["outputs"][0]) as doc:
            self.assertEqual([90, 90, 0], [p.rotation for p in doc])
        self.assertEqual(self.source.read_bytes(), self.original)

    def test_organize_preserves_explicit_page_order_and_repeats(self):
        result = self.run_tool("organize", pages="3, 1, 3")
        with fitz.open(result["outputs"][0]) as doc:
            self.assertEqual(["SAYFA 3", "SAYFA 1", "SAYFA 3"], [p.get_text().strip() for p in doc])
