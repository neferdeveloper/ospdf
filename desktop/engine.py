"""Local document engine. One JSON request on stdin, one JSON response on stdout."""
import base64
import contextlib
import difflib
import io
import json
import math
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

_OVERRIDE_ROOT = os.environ.get("OSPDF_ENGINE_OVERRIDE")
if _OVERRIDE_ROOT:
    _OVERRIDE_ROOT = os.path.abspath(_OVERRIDE_ROOT)

if _OVERRIDE_ROOT and os.path.isdir(os.path.join(_OVERRIDE_ROOT, "pymupdf")):
    import importlib.machinery

    class _OverrideFinder:
        def find_spec(self, fullname, path=None, target=None):
            if fullname != "pymupdf" and not fullname.startswith("pymupdf."):
                return None
            search = (
                [_OVERRIDE_ROOT]
                if fullname == "pymupdf"
                else (path or [os.path.join(_OVERRIDE_ROOT, "pymupdf")])
            )
            try:
                return importlib.machinery.PathFinder.find_spec(fullname, search)
            except Exception:
                return None

    _override_finder = _OverrideFinder()
    sys.meta_path.insert(0, _override_finder)
    try:
        import pymupdf as fitz
    except Exception:
        sys.meta_path.remove(_override_finder)
        import pymupdf as fitz
else:
    import pymupdf as fitz


def number(value, default, low, high):
    result = float(default if value is None else value)
    if not math.isfinite(result) or not low <= result <= high:
        raise ValueError(f"Değer {low} ile {high} arasında olmalı.")
    return result


def page_span(part, count):
    match = re.fullmatch(r"([0-9]+)(?:\s*-\s*([0-9]+))?", part.strip())
    if not match:
        raise ValueError("Sayfaları 1-3, 5 biçiminde yazın. Boş aralık bırakmayın.")
    # Bound before converting digits so even a malformed input never surfaces
    # a Python traceback or its integer-string size limit.
    digits = tuple((part.lstrip("0") or "0") for part in (match[1], match[2] or match[1]))
    last_length = len(str(count))
    if any(len(part) > last_length for part in digits):
        raise ValueError(f"Sayfalar 1 ile {count} arasında olmalı.")
    start, end = (int(n) for n in digits)
    if start < 1 or end > count:
        raise ValueError(f"Sayfalar 1 ile {count} arasında olmalı.")
    if start > end:
        raise ValueError("Aralık küçük sayfadan büyük sayfaya yazılmalı.")
    return range(start - 1, end)


def ranges_text(value):
    return str(value if value is not None else "").strip().translate({
        ord("–"): "-", ord("—"): "-", ord("−"): "-",
    })


def indices(value, count, *, unique=False):
    text = ranges_text(value)
    if not text or text.lower() == "all":
        return list(range(count))
    values = [n for part in text.split(",") for n in page_span(part, count)]
    return list(dict.fromkeys(values)) if unique else values


def open_pdf(path, options):
    doc = fitz.open(path)
    if doc.needs_pass and not doc.authenticate(str(options.get("password", ""))):
        doc.close()
        raise ValueError("PDF şifreli. Doğru dosya şifresini girin.")
    if not doc.is_pdf:
        doc.close()
        raise ValueError("Bir PDF dosyası seçin.")
    return doc


def safe_pixmap(page, *, dpi=None, zoom=None, **kwargs):
    """Bound output allocations before invoking the native rasterizer."""
    scale = dpi / 72 if dpi is not None else zoom
    width, height = page.rect.width * scale, page.rect.height * scale
    if (not math.isfinite(width) or not math.isfinite(height) or
            width <= 0 or height <= 0 or width > 32768 or height > 32768 or
            (math.ceil(width) + 2) * (math.ceil(height) + 2) > 64 * 1024 * 1024):
        raise ValueError("Sayfanın görüntü boyutu güvenli sınırı aşıyor.")
    if dpi is not None:
        return page.get_pixmap(dpi=dpi, **kwargs)
    return page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), **kwargs)


def font_path():
    candidates = [Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/segoeui.ttf",
                  Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")]
    return next((str(p) for p in candidates if p.exists()), None)


def put_text(page, text, rect, size=14, color=(0.08, 0.35, 0.34), opacity=1, align=0):
    font = font_path()
    if font:
        page.insert_font(fontname="ospdf", fontfile=font)
    # rect is given as the reader sees the page, but PyMuPDF draws in the
    # unrotated page: map the box back and turn the text with the page.
    rotation = page.rotation
    if rotation:
        rect = rect * page.derotation_matrix
    remaining = page.insert_textbox(rect, text, fontsize=size, fontname="ospdf" if font else "helv",
                                   color=color, overlay=True, fill_opacity=opacity, align=align,
                                   rotate=rotation)
    if remaining < 0:
        raise ValueError("Metin seçilen alana sığmıyor. Yazı boyutunu küçültün veya alanı büyütün.")


def bookmarks(source, pages, offset=0):
    """Outline entries of source that survive when its pages are copied in this order."""
    position = {}
    for new, old in enumerate(pages):
        position.setdefault(old, offset + new + 1)
    entries, parents = [], []  # parents: source levels of the kept ancestors
    for level, title, page, dest in source.get_toc(simple=False):
        while parents and parents[-1] >= level:
            parents.pop()
        style = {key: dest[key] for key in ("bold", "italic", "color", "collapse") if key in dest}
        if page > 0:
            if page - 1 not in position:
                continue
            target = position[page - 1]
            style.update(kind=fitz.LINK_GOTO, zoom=dest.get("zoom", 0))
            if "to" in dest:
                style["to"] = dest["to"]
        else:
            target = -1
            if dest.get("kind") in (fitz.LINK_URI, fitz.LINK_LAUNCH, fitz.LINK_GOTOR):
                style = dict(dest)
            else:
                style["kind"] = fitz.LINK_NONE
        parents.append(level)
        entries.append([len(parents), title, target, style])
    return entries


def set_bookmarks(doc, entries):
    if entries:
        doc.set_toc(entries)


def run(request):
    tool = request["tool"]
    paths = request.get("paths", [])
    opts = request.get("options", {})
    target = Path(request["outputDir"])
    target.mkdir(parents=True, exist_ok=True)
    result = []

    def save(doc, name="sonuc.pdf", **kwargs):
        dest = target / name
        doc.save(str(dest), garbage=4, deflate=True, **kwargs)
        result.append(str(dest))

    if tool == "capabilities":
        soffice = os.environ.get("SOFFICE_PATH") or shutil.which("soffice") or "C:/Program Files/LibreOffice/program/soffice.exe"
        return {"office": Path(soffice).exists(), "ocr": bool(os.environ.get("TESSDATA_PREFIX")), "engine": fitz.VersionBind}

    if tool == "selftest":
        detail = {"engine": fitz.VersionBind}
        with fitz.open() as document:
            page = document.new_page()
            page.insert_text((72, 72), "OSPDF", fontsize=18)
            data = document.tobytes()
        detail["bytes"] = len(data)
        with fitz.open("pdf", data) as check:
            detail["pages"] = check.page_count
            if check.page_count:
                detail["text"] = check[0].get_text().strip()
        detail["ok"] = detail.get("text") == "OSPDF" and detail.get("pages") == 1
        return detail

    if tool == "jpg-to-pdf":
        with fitz.open() as out:
            for path in paths:
                with fitz.open(path) as image:
                    pdf = fitz.open("pdf", image.convert_to_pdf())
                    out.insert_pdf(pdf)
                    pdf.close()
            save(out, "gorseller.pdf")
        return {"outputs": result}

    if tool in ("word-to-pdf", "excel-to-pdf", "ppt-to-pdf"):
        soffice = os.environ.get("SOFFICE_PATH") or shutil.which("soffice") or "C:/Program Files/LibreOffice/program/soffice.exe"
        if not Path(soffice).is_file():
            raise ValueError("Office dosyalarını PDF'e çevirmek için LibreOffice kurulmalı. Ayarlar bölümünden durumunu kontrol edin.")
        with tempfile.TemporaryDirectory(prefix="ospdf-office-") as temp:
            profile = (Path(temp) / "profile").as_uri()
            suffix = Path(opts.get("inputNames", [paths[0]])[0]).suffix
            source = Path(temp) / ("belge" + suffix)
            shutil.copyfile(paths[0], source)
            subprocess.run([soffice, f"-env:UserInstallation={profile}", "--headless", "--convert-to", "pdf", "--outdir", str(target), str(source)],
                           check=True, timeout=180, capture_output=True, creationflags=0x08000000 if os.name == "nt" else 0)
        converted = list(target.glob("*.pdf"))
        if not converted:
            raise ValueError("LibreOffice bu belgeyi dönüştüremedi.")
        return {"outputs": [str(p) for p in converted]}

    with open_pdf(paths[0], opts) as doc:
        count = len(doc)
        if tool == "info":
            fields = []
            for i, page in enumerate(doc):
                for widget in page.widgets() or []:
                    fields.append({"name": widget.field_name, "value": widget.field_value, "page": i + 1,
                                   "type": widget.field_type_string, "choices": widget.choice_values,
                                   "onValue": widget.on_state() if widget.field_type in (fitz.PDF_WIDGET_TYPE_CHECKBOX, fitz.PDF_WIDGET_TYPE_RADIOBUTTON) else None})
            return {"pages": count, "metadata": doc.metadata, "fields": fields,
                    "sizes": [[p.rect.width, p.rect.height] for p in doc]}
        if tool == "preview":
            page = int(number(opts.get("page"), 1, 1, count)) - 1
            zoom = number(opts.get("zoom"), 0.8, 0.1, 2)
            dest = target / "preview.png"
            safe_pixmap(doc[page], zoom=zoom, alpha=False).save(str(dest))
            return {"outputs": [str(dest)]}
        if tool == "merge":
            if len(paths) < 2:
                raise ValueError("Birleştirmek için en az iki PDF ekleyin.")
            with fitz.open() as out:
                outline = []
                for path in paths:
                    with open_pdf(path, opts) as source:
                        outline += bookmarks(source, range(len(source)), len(out))
                        out.insert_pdf(source)
                set_bookmarks(out, outline)
                save(out, "birlestirildi.pdf")
        elif tool == "split":
            text = ranges_text(opts.get("ranges", "1"))
            if not text:
                raise ValueError("Her çıktı için en az bir sayfa veya aralık yazın.")
            # Parse every section before creating any output.
            groups = [range(count)] if text.lower() == "all" else [
                page_span(part, count) for part in text.split(",")
            ]
            for i, selected in enumerate(groups):
                with fitz.open() as out:
                    for page in selected:
                        out.insert_pdf(doc, from_page=page, to_page=page)
                    set_bookmarks(out, bookmarks(doc, selected))
                    save(out, f"bolum-{i + 1:03}.pdf")
        elif tool in ("organize", "extract-pages", "remove-pages"):
            selected = indices(opts.get("pages"), count)
            if tool == "remove-pages":
                removing = set(selected)
                selected = [i for i in range(count) if i not in removing]
            if not selected:
                raise ValueError("Belgede en az bir sayfa kalmalı.")
            with fitz.open() as out:
                for page in selected:
                    out.insert_pdf(doc, from_page=page, to_page=page)
                set_bookmarks(out, bookmarks(doc, selected))
                save(out, "sayfalar.pdf")
        elif tool == "rotate":
            angle = int(opts.get("angle", 90))
            if angle not in (90, 180, 270):
                raise ValueError("90, 180 veya 270 derece seçin.")
            for i in indices(opts.get("pages"), count, unique=True):
                doc[i].set_rotation((doc[i].rotation + angle) % 360)
            save(doc, "donduruldu.pdf")
        elif tool == "compress":
            level = opts.get("level", "recommended")
            quality = {"less": 85, "recommended": 65, "extreme": 40}.get(level, 65)
            processed = set()
            from PIL import Image
            for page in doc:
                for image in page.get_images():
                    xref = image[0]
                    if xref in processed:
                        continue
                    processed.add(xref)
                    info = doc.extract_image(xref)
                    # Preserve transparency, masks and small graphics.
                    if info and not image[1] and info["width"] * info["height"] > 200000:
                        with Image.open(io.BytesIO(info["image"])) as bitmap:
                            bitmap = bitmap.convert("RGB")
                            bitmap.thumbnail((2400 if level == "less" else 1600 if level == "recommended" else 1100,) * 2)
                            buffer = io.BytesIO()
                            bitmap.save(buffer, "JPEG", quality=quality, optimize=True)
                            if len(buffer.getvalue()) < len(info["image"]):
                                page.replace_image(xref, stream=buffer.getvalue())
            save(doc, "sikistirildi.pdf")
            if Path(result[0]).stat().st_size >= Path(paths[0]).stat().st_size:
                shutil.copyfile(paths[0], result[0])
        elif tool in ("protect", "unlock"):
            if tool == "protect":
                password = str(opts.get("newPassword", ""))
                if len(password) < 4:
                    raise ValueError("Yeni şifre en az dört karakter olmalı.")
                save(doc, "korunuyor.pdf", encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw=password, user_pw=password)
            else:
                save(doc, "kilidi-acildi.pdf", encryption=fitz.PDF_ENCRYPT_NONE)
        elif tool == "page-numbers":
            start = int(number(opts.get("start"), 1, 0, 999999))
            for i, page in enumerate(doc):
                r = page.rect
                put_text(page, str(i + start), fitz.Rect(20, r.height - 35, r.width - 20, r.height - 10), 11, align=1)
            save(doc, "numarali.pdf")
        elif tool == "crop":
            margin = number(opts.get("margin"), 20, 0, 200) * 72 / 25.4
            for i in indices(opts.get("pages"), count, unique=True):
                page = doc[i]
                r = page.cropbox
                cropped = fitz.Rect(r.x0 + margin, r.y0 + margin, r.x1 - margin, r.y1 - margin)
                if cropped.width < 20 or cropped.height < 20:
                    raise ValueError("Kırpma miktarı bu sayfa için çok büyük.")
                page.set_cropbox(cropped)
            save(doc, "kirpildi.pdf")
        elif tool == "watermark":
            label = str(opts.get("text", "TASLAK")).strip()
            if not label:
                raise ValueError("Filigran metnini yazın.")
            for page in doc:
                r = page.rect
                put_text(page, label[:100], fitz.Rect(25, r.height / 2 - 30, r.width - 25, r.height / 2 + 70),
                         int(opts.get("fontSize", 36)), opacity=0.22, align=1)
            save(doc, "filigranli.pdf")
        elif tool in ("sign", "edit", "redact"):
            marks = opts.get("marks", [])
            if not marks:
                raise ValueError("Önizleme üzerinde en az bir öğe ekleyin.")
            touched = set()
            for mark in marks:
                i = int(number(mark.get("page"), 1, 1, count)) - 1
                page = doc[i]
                if page.rotation:
                    page.remove_rotation()
                r = page.rect
                x = number(mark.get("x"), 0.1, 0, 1) * r.width
                y = number(mark.get("y"), 0.1, 0, 1) * r.height
                width = number(mark.get("width"), 0.35, 0.001, 1) * r.width
                height = number(mark.get("height"), 0.08, 0.001, 1) * r.height
                box = fitz.Rect(x, y, min(x + width, r.width), min(y + height, r.height))
                if tool == "redact":
                    page.add_redact_annot(box * page.derotation_matrix, fill=(0, 0, 0))
                    touched.add(i)
                elif mark.get("kind") == "image":
                    raw = base64.b64decode(mark["image"].split(",", 1)[-1], validate=True)
                    page.insert_image(box, stream=raw)
                elif mark.get("kind") == "rect":
                    page.draw_rect(box, color=(0.9, 0.67, 0.1), fill=(1, 0.86, 0.4), fill_opacity=0.35, overlay=True)
                else:
                    put_text(page, str(mark.get("text", "")), box, int(mark.get("size", 14)))
            for i in touched:
                doc[i].apply_redactions(images=2, graphics=1, text=0)
            if tool == "redact":
                doc.set_metadata({})
                # Bookmark titles often repeat the text that was just removed.
                doc.set_toc([])
                if doc.embfile_count():
                    for name in doc.embfile_names():
                        doc.embfile_del(name)
                doc.scrub(attached_files=True, clean_pages=False, embedded_files=True, hidden_text=False,
                          javascript=True, metadata=True, redactions=True, remove_links=True,
                          reset_fields=True, reset_responses=True, thumbnails=True, xml_metadata=True)
            save(doc, "karartildi.pdf" if tool == "redact" else "imzali.pdf" if tool == "sign" else "duzenlendi.pdf")
        elif tool == "ocr":
            with fitz.open() as out:
                for page in doc:
                    pix = safe_pixmap(page, dpi=180, alpha=False)
                    content = pix.pdfocr_tobytes(language=opts.get("language", "tur+eng"), tessdata=os.environ.get("TESSDATA_PREFIX"))
                    with fitz.open("pdf", content) as recognized:
                        out.insert_pdf(recognized)
                set_bookmarks(out, bookmarks(doc, range(count)))
                save(out, "aranabilir.pdf")
        elif tool in ("pdf-to-jpg", "extract-images"):
            if tool == "pdf-to-jpg":
                for i in indices(opts.get("pages"), count, unique=True):
                    dest = target / f"sayfa-{i + 1:03}.jpg"
                    safe_pixmap(doc[i], dpi=140, alpha=False).save(str(dest), jpg_quality=90)
                    result.append(str(dest))
            else:
                seen = set()
                for page in doc:
                    for image in page.get_images():
                        if image[0] in seen:
                            continue
                        seen.add(image[0])
                        info = doc.extract_image(image[0])
                        dest = target / f"gorsel-{len(result) + 1:03}.{info['ext']}"
                        dest.write_bytes(info["image"])
                        result.append(str(dest))
                if not result:
                    raise ValueError("Bu PDF'te çıkarılabilecek gömülü görsel bulunamadı.")
        elif tool in ("pdf-to-text", "pdf-to-markdown", "pdf-to-word"):
            pages = [p.get_text(sort=True) for p in doc]
            if not any(p.strip() for p in pages):
                raise ValueError("Seçilebilir metin bulunamadı. Önce OCR aracını kullanın.")
            if tool == "pdf-to-word":
                from docx import Document
                out = Document()
                for i, text in enumerate(pages):
                    if i:
                        out.add_page_break()
                    for line in text.splitlines():
                        out.add_paragraph(line)
                dest = target / "metin.docx"
                out.save(str(dest))
            else:
                dest = target / ("metin.md" if tool == "pdf-to-markdown" else "metin.txt")
                content = "\n\n".join((f"## Sayfa {i + 1}\n\n" if tool == "pdf-to-markdown" else "") + t for i, t in enumerate(pages))
                dest.write_text(content, encoding="utf-8")
            result.append(str(dest))
        elif tool == "pdf-to-excel":
            from openpyxl import Workbook
            from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
            out = Workbook()
            out.remove(out.active)
            found = 0
            for i, page in enumerate(doc):
                tables = page.find_tables()
                for j, table in enumerate(tables.tables):
                    sheet = out.create_sheet(f"Sayfa {i + 1} Tablo {j + 1}")
                    for row in table.extract():
                        # Prevent document text from becoming spreadsheet formulas.
                        sheet.append([ILLEGAL_CHARACTERS_RE.sub("", str(v or "")) for v in row])
                        for cell in sheet[sheet.max_row]:
                            cell.data_type = "s"
                    found += 1
            if not found:
                raise ValueError("Çizgileri belirgin bir tablo bulunamadı. Taranmış PDF'lerde önce OCR uygulayın.")
            dest = target / "tablolar.xlsx"
            out.save(str(dest))
            result.append(str(dest))
        elif tool == "pdf-to-ppt":
            from pptx import Presentation
            from pptx.util import Inches
            out = Presentation()
            out.slide_width = Inches(13.333)
            out.slide_height = Inches(7.5)
            for page in doc:
                slide = out.slides.add_slide(out.slide_layouts[6])
                data = io.BytesIO(safe_pixmap(page, dpi=140, alpha=False).tobytes("png"))
                r = page.rect
                factor = min(out.slide_width / r.width, out.slide_height / r.height)
                w, h = int(r.width * factor), int(r.height * factor)
                slide.shapes.add_picture(data, (out.slide_width - w) // 2, (out.slide_height - h) // 2, width=w, height=h)
            dest = target / "sunum.pptx"
            out.save(str(dest))
            result.append(str(dest))
        elif tool == "compare":
            if len(paths) != 2:
                raise ValueError("Karşılaştırmak için iki PDF seçin.")
            with open_pdf(paths[1], opts) as second:
                before = "\n".join(p.get_text(sort=True) for p in doc).splitlines()
                after = "\n".join(p.get_text(sort=True) for p in second).splitlines()
                if not any(s.strip() for s in before + after):
                    raise ValueError("Metin karşılaştırması için önce taranmış belgelere OCR uygulayın.")
                diff = "\n".join(difflib.unified_diff(before, after, fromfile="İlk belge", tofile="İkinci belge", lineterm=""))
                dest = target / "karsilastirma.txt"
                dest.write_text(diff or "İki belgenin seçilebilir metni aynı.\n", encoding="utf-8")
                result.append(str(dest))
        elif tool == "metadata":
            doc.set_metadata({})
            doc.del_xml_metadata()
            save(doc, "ustveri-temizlendi.pdf")
        elif tool == "flatten":
            with fitz.open() as out:
                for page in doc:
                    pix = safe_pixmap(page, dpi=160, alpha=False, annots=True)
                    new = out.new_page(width=page.rect.width, height=page.rect.height)
                    new.insert_image(new.rect, pixmap=pix)
                set_bookmarks(out, bookmarks(doc, range(count)))
                save(out, "duzlestirildi.pdf")
        elif tool == "fill-forms":
            values = opts.get("fields", {})
            updated = 0
            for page in doc:
                for widget in page.widgets() or []:
                    if widget.field_name in values:
                        widget.field_value = values[widget.field_name]
                        widget.update()
                        updated += 1
            if not updated:
                raise ValueError("Doldurulacak bir form alanı seçilmedi.")
            save(doc, "form-dolduruldu.pdf")
        elif tool == "repair":
            save(doc, "onarildi.pdf")
        else:
            raise ValueError("Bu araç desteklenmiyor.")
    # Keep all individual outputs accessible and offer a single ZIP as well.
    if len(result) > 1:
        dest = target / "tum-sonuclar.zip"
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as archive:
            for item in result:
                archive.write(item, Path(item).name)
        result.insert(0, str(dest))
    return {"outputs": result}


if __name__ == "__main__":
    try:
        payload = json.loads(sys.stdin.buffer.read().decode("utf-8"))
        with contextlib.redirect_stdout(sys.stderr):
            answer = run(payload)
        sys.stdout.buffer.write(json.dumps(answer, ensure_ascii=False).encode("utf-8"))
    except Exception as error:
        sys.stdout.buffer.write(json.dumps({"error": str(error)}, ensure_ascii=False).encode("utf-8"))
        sys.exit(1)
