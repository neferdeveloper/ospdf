"""Collect the license texts shipped with the Windows package."""

from importlib import metadata
from pathlib import Path


PYTHON_PACKAGES = (
    "PyMuPDF", "python-docx", "python-pptx", "openpyxl", "Pillow", "PyInstaller",
    "numpy", "lxml", "XlsxWriter", "et_xmlfile",
)
NOTICE_PREFIXES = ("license", "licence", "copying", "notice")


def is_notice(name: str) -> bool:
    return name.casefold().startswith(NOTICE_PREFIXES)


def copy_python_notices(package: str, target: Path) -> None:
    distribution = metadata.distribution(package)
    copied = False
    for entry in distribution.files or ():
        if entry.is_absolute() or ".." in entry.parts or not is_notice(entry.name):
            continue
        if package != "PyMuPDF" and not entry.parts[0].casefold().endswith(".dist-info"):
            continue
        source = distribution.locate_file(entry)
        if not source.is_file():
            continue
        # Two bundled libraries may each provide LICENSE.md. Keep their paths.
        destination = target.joinpath(*entry.parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(source.read_bytes())
        copied = True
    if not copied:
        raise RuntimeError(f"{package} için lisans bildirimi bulunamadı.")


def prepare_licenses(root: Path) -> None:
    licenses = root / "licenses"
    for package in PYTHON_PACKAGES:
        copy_python_notices(package, licenses / package)

    for family in ("fraunces", "outfit"):
        source = root.parent / "apps/web/node_modules/@fontsource-variable" / family / "LICENSE"
        destination = licenses / family / "LICENSE"
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(source.read_bytes())

    model_license = licenses / "tessdata_fast-4.1.0" / "LICENSE"
    model_license.parent.mkdir(parents=True, exist_ok=True)
    model_license.write_bytes(
        (root / "third_party/tessdata_fast-4.1.0/LICENSE").read_bytes()
    )
