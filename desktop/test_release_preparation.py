"""Regression coverage for notice collection and source release packaging."""

import hashlib
from importlib import metadata
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from prepare_licenses import copy_python_notices


class ReleasePreparationTests(unittest.TestCase):
    def test_copies_both_spellings_without_flattening_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            info = root / "fixture-1.0.dist-info"
            contents = {
                "LICENCE.rst": b"MIT copyright with original CRLF\r\n",
                "LICENCE.python": b"Python copyright",
                "licenses/first/LICENSE.txt": b"first library",
                "licenses/second/LICENSE.txt": b"second library",
            }
            rows = []
            for relative, content in contents.items():
                path = info / relative
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
                rows.append(f"{path.relative_to(root).as_posix()},,")
            (info / "RECORD").write_text("\n".join(rows), encoding="utf-8")

            target = root / "collected"
            with patch("prepare_licenses.metadata.distribution", return_value=metadata.PathDistribution(info)):
                copy_python_notices("fixture", target)
            self.assertEqual(
                {
                    path.relative_to(target / info.name).as_posix(): path.read_bytes()
                    for path in target.rglob("*") if path.is_file()
                },
                contents,
            )

    @unittest.skipUnless(shutil.which("git"), "git is required to test the source archive")
    def test_source_archive_tracks_inputs_and_skips_local_files(self):
        desktop = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "desktop/licenses").mkdir(parents=True)
            for script in ("source_archive.py", "prepare_licenses.py"):
                shutil.copyfile(desktop / script, root / "desktop" / script)
            (root / "package.json").write_text(json.dumps({"version": "9.8.7"}), encoding="utf-8")
            (root / ".env.example").write_text("DEMO=1", encoding="utf-8")
            (root / ".env.fixture").write_text("fixture only", encoding="utf-8")
            (root / "desktop/licenses/LICENCE.txt").write_text("fixture notice", encoding="utf-8")
            (root / "desktop/local-draft.txt").write_text("untracked", encoding="utf-8")
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            subprocess.run(
                ["git", "add", "package.json", ".env.example", ".env.fixture",
                 "desktop/source_archive.py", "desktop/prepare_licenses.py"],
                cwd=root, check=True,
            )
            subprocess.run([sys.executable, "desktop/source_archive.py"], cwd=root, check=True, capture_output=True)
            dest = root / "release/OSPDF-Source-9.8.7.zip"
            with zipfile.ZipFile(dest) as archive:
                self.assertEqual(
                    set(archive.namelist()),
                    {".env.example", "package.json", "desktop/prepare_licenses.py",
                     "desktop/source_archive.py", "desktop/licenses/LICENCE.txt"},
                )
            digest = hashlib.sha256(dest.read_bytes()).hexdigest()
            self.assertIn(f"{digest}  {dest.name}", (dest.parent / "SHA256SUMS.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
