"""Download offline OCR language data and prepare the Windows icon."""
import hashlib
from pathlib import Path
import urllib.request
from PIL import Image, ImageOps
from prepare_licenses import prepare_licenses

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

prepare_licenses(ROOT)
