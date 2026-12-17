"""Remove only the embedded black matte, retaining original red logo pixels."""
from pathlib import Path
from PIL import Image

public = Path(__file__).resolve().parent.parent / "apps/web/public"
source = public / "logo.png"
with Image.open(source) as original:
    image = original.convert("RGBA")
    pixels = list(image.getdata())
    cleaned = [(r, g, b, 0 if max(r, g, b) < 100 else a) for r, g, b, a in pixels]
    if cleaned != pixels:
        backup = public / "logo-original.png"
        if not backup.exists():
            backup.write_bytes(source.read_bytes())
        image.putdata(cleaned)
        image.save(source)
        print("Original red artwork retained; embedded black matte removed.")
    else:
        print("No embedded black matte remains.")
