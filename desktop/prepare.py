"""Download offline OCR language data and prepare the Windows icon."""
import hashlib
import importlib.metadata
import sys
from pathlib import Path
import urllib.request
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
TESSDATA = ROOT / "tessdata"
TESSDATA.mkdir(exist_ok=True)
EXPECTED = {"eng":"7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
            "tur":"7393381111e1152420fc4092cb44eef4237580d21b92bf30d7d221aad192c6b7"}
for language in ("eng", "tur"):
    target = TESSDATA / f"{language}.traineddata"
    if not target.exists():
        url = f"https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/{language}.traineddata"
        with urllib.request.urlopen(url, timeout=120) as response:
            content = response.read()
        if len(content) < 100000:
            raise RuntimeError("OCR dil dosyası indirilemedi.")
        target.write_bytes(content)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    if digest != EXPECTED[language]:
        raise RuntimeError(f"{language} OCR dil dosyasının SHA-256 doğrulaması başarısız.")
    print(language, digest)

PUBLIC = ROOT.parent / "apps/web/public"
with Image.open(PUBLIC / "logo.png") as logo:
    if logo.size != (1644, 308):
        raise RuntimeError("OSPDF logosunun boyutu değişti; P harfinin kesim alanını doğrulayın.")
    # Original logo's P, including the folded paper corner and transparent edges.
    monogram = logo.convert("RGBA").crop((674, 0, 968, 308))
monogram = monogram.crop(monogram.getbbox())
monogram = ImageOps.contain(monogram, (448, 448), Image.Resampling.LANCZOS)
image = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
image.alpha_composite(monogram, ((512 - monogram.width) // 2, (512 - monogram.height) // 2))
image.save(ROOT / "icon.ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
image.save(ROOT / "icon.png")
(PUBLIC / "icon.ico").write_bytes((ROOT / "icon.ico").read_bytes())
(PUBLIC / "icon.png").write_bytes((ROOT / "icon.png").read_bytes())

licenses = ROOT / "licenses"
licenses.mkdir(exist_ok=True)
required = ("PyMuPDF", "python-docx", "python-pptx", "openpyxl", "Pillow", "PyInstaller", "lxml", "XlsxWriter", "et_xmlfile", "typing_extensions", "packaging")
# PyInstaller hooks may include installed optional dependencies of the PDF stack.
optional = ("numpy", "beautifulsoup4", "brotli", "charset-normalizer", "fonttools", "psutil", "PyYAML", "soupsieve", "threadpoolctl", "pywin32")
versions = []
for package in (*required, *optional):
    try:
        distribution = importlib.metadata.distribution(package)
    except importlib.metadata.PackageNotFoundError:
        if package in optional:
            continue
        raise
    versions.append(f"{package}=={distribution.version}")
    folder = licenses / package
    folder.mkdir(exist_ok=True)
    copied = 0
    for file in distribution.files or []:
        parts = file.parts
        info = next((i for i, part in enumerate(parts) if part.endswith(".dist-info")), None)
        if info is None:
            continue
        relative = Path(*parts[info + 1:])
        if (file.name.lower().startswith(("license", "licence", "copying", "notice", "authors", "copyright"))
                or "licenses" in relative.parts):
            source = distribution.locate_file(file)
            if source.is_file():
                # Preserve nested vendor notices: several packages have multiple LICENSE.txt files.
                target = folder / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(source.read_bytes())
                copied += 1
    if not copied:
        raise RuntimeError(f"{package} lisans metni bulunamadı.")

(licenses / "python-versions.txt").write_text("\n".join(versions) + "\n", encoding="utf-8")

for family in ("fraunces", "outfit"):
    font_license = ROOT.parent / "apps/web/node_modules/@fontsource-variable" / family / "LICENSE"
    folder = licenses / family
    folder.mkdir(exist_ok=True)
    (folder / "LICENSE").write_bytes(font_license.read_bytes())

# The production React bundle incorporates these npm packages. The source checkout
# uses pnpm's virtual store; preserve the actual notices, not a generic MIT text.
for package in ("react", "react-dom", "scheduler", "loose-envify", "js-tokens"):
    matches = list((ROOT.parent / "node_modules/.pnpm").glob(f"{package}@*/node_modules/{package}"))
    if not matches:
        raise RuntimeError(f"{package} npm lisansı bulunamadı.")
    for source in matches:
        version = source.parents[1].name
        folder = licenses / "npm" / version
        folder.mkdir(parents=True, exist_ok=True)
        notices = [f for f in source.iterdir() if f.is_file() and f.name.lower().startswith(("license", "licence", "copying", "notice"))]
        if not notices:
            raise RuntimeError(f"{package} npm lisans metni bulunamadı.")
        for notice in notices:
            (folder / notice.name).write_bytes(notice.read_bytes())

# PyInstaller bundles the interpreter and standard library.
python_license = Path(sys.base_prefix) / "LICENSE.txt"
folder = licenses / "Python"
folder.mkdir(exist_ok=True)
(folder / "LICENSE.txt").write_bytes(python_license.read_bytes())

# The language data are separately licensed; keep the pinned upstream notice.
folder = licenses / "tessdata_fast"
folder.mkdir(exist_ok=True)
target = folder / "LICENSE"
expected = "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"
if not target.exists():
    url = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/LICENSE"
    with urllib.request.urlopen(url, timeout=120) as response:
        content = response.read()
    if hashlib.sha256(content).hexdigest() != expected:
        raise RuntimeError("OCR lisans metninin SHA-256 doğrulaması başarısız.")
    target.write_bytes(content)
if hashlib.sha256(target.read_bytes()).hexdigest() != expected:
    raise RuntimeError("OCR lisans metninin SHA-256 doğrulaması başarısız.")
