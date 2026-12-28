# Üçüncü Taraf Bildirimleri

OSPDF masaüstü kaynağı, paketlenen PyMuPDF/MuPDF motoru GNU Affero General Public License (AGPL-3.0-or-later)
kullandığı için AGPL-3.0-or-later altında dağıtılır. Yeniden dağıtımda karşılık gelen kaynak ve lisans
bildirimleri eklenmelidir. Başka bir lisansla ticari dağıtım için MuPDF'in ticari lisansı gerekir.

- **PyMuPDF / MuPDF**: AGPL-3.0-or-later — https://pymupdf.readthedocs.io/en/latest/about.html
- **Electron**: MIT — https://github.com/electron/electron/blob/main/LICENSE
- **Chromium ve dahil edilen bağımlılıklar**: Electron paketindeki `LICENSES.chromium.html`
- **React, React DOM, Scheduler, loose-envify**: MIT — dağıtımın licenses/npm/ dizinindeki özgün bildirimler
- **js-tokens**: MIT — dağıtımın licenses/npm/ dizinindeki özgün bildirim
- **Python çalışma zamanı**: PSF ve beraberindeki lisanslar — licenses/Python/LICENSE.txt
- **typing_extensions, packaging**: dağıtımın licenses/ dizininde ilgili dağıtımlara ait özgün lisanslar
- **Fraunces ve Outfit değişken yazı tipleri**: SIL Open Font License 1.1 (`desktop/licenses/fraunces`, `desktop/licenses/outfit`)
- **python-docx**: MIT — https://github.com/python-openxml/python-docx
- **python-pptx**: MIT — https://github.com/scanny/python-pptx
- **openpyxl**: MIT — https://openpyxl.readthedocs.io/
- **Pillow**: MIT-CMU — https://github.com/python-pillow/Pillow
- **numpy**: BSD-3-Clause — https://numpy.org/
- **lxml**: BSD-3-Clause — https://lxml.de/
- **XlsxWriter**: BSD-2-Clause — https://github.com/jmcnamara/XlsxWriter
- **et_xmlfile**: MIT — https://foss.heptapod.net/openpyxl/et_xmlfile
- **PyInstaller bootloader**: GPL ve dağıtım istisnası — https://pyinstaller.org/en/stable/license.html
- **Tesseract OCR**: Apache-2.0 — https://github.com/tesseract-ocr/tesseract
- **tessdata_fast İngilizce ve Türkçe modelleri (4.1.0)**: Apache-2.0 — licenses/tessdata_fast/LICENSE; https://github.com/tesseract-ocr/tessdata_fast

OSPDF, LibreOffice içermez. Office giriş dönüşümü, bilgisayarda kurulu yerel bir LibreOffice varsa
çağrılır. Hiçbir iLovePDF kodu, markası, varlığı veya hizmeti dahil değildir.

Uygulamanın tam kaynağı bu depoda ve sürüm klasöründeki `OSPDF-Source-1.1.2.zip` arşivindedir.
Yeniden dağıtımda bu kaynak arşivini ve lisans bildirimlerini koruyun. Lisans metinleri
`desktop/licenses/` altında `pnpm desktop:prepare` ile üretilir.
