# OSPDF

![OSPDF: açık ve koyu temada çalışma alanı](docs/kapak.webp)

Üyelik gerektirmeyen, belgeleri bilgisayarınızda işleyen Türkçe PDF uygulaması.
Windows için Electron arayüzü ve Python (PyMuPDF) motoruyla çalışır; normal kullanımda tamamen
çevrimdışıdır, telemetri veya reklam içermez.

## İndirme

GitHub **Releases** bölümündeki dosyalar:

- `OSPDF-Setup-1.1.2.exe` — Windows kurulum sihirbazı (kullanıcı kurulumu, yönetici izni istemez)
- `OSPDF-Portable-1.1.2.exe` — kurulum gerektirmeyen taşınabilir sürüm
- `OSPDF-Source-1.1.2.zip` — AGPL uyumu için tam kaynak arşivi
- `pymupdf-1.28.2.tar.gz`, `mupdf-1.28.2-source.tar.gz` — PDF motoru kaynakları (AGPL uyumu)

## Ekranlar

<p>
  <img src="docs/ekran-1.webp" width="49%" alt="OSPDF: açık ve koyu temada çalışma alanı 1" />
  <img src="docs/ekran-2.webp" width="49%" alt="OSPDF: açık ve koyu temada çalışma alanı 2" />
</p>

## Özellikler

- 33 yerel araç: birleştir, böl, sıkıştır, sırala, döndür, sil, sayfa çıkar, metin/görsel/vurgu ekle,
  sayfa numarası, filigran, kırp, JPG/PNG → PDF, PDF → JPG, PDF → Word, Word → PDF, PDF → Excel,
  Excel → PDF, PDF → PowerPoint, PowerPoint → PDF, PDF → TXT, PDF → Markdown, HTML → PDF,
  görsel çıkar, görsel imza, AES-256 şifrele, kilit aç, kalıcı karartma, metin karşılaştırma,
  üstveri temizleme, OCR, onarım, düzleştirme, mevcut PDF formunu doldurma.
- Türkçe/İngilizce OCR (yerel Tesseract dil modelleri), sayfa önizleme, kalıcı karartma, dosya
  kütüphanesi, işlem geçmişi, açık/koyu görünüm.
- Kısayollar: `Ctrl+O` dosya ekler, `Ctrl+K` aramaya odaklanır.
- Tek tıkla yer açma (önbellek, geçici dosyalar, geçmiş) ve PDF motoru/OCR güncelleme denetimi.

Word/Excel/PowerPoint **giriş** dönüşümü için bilgisayarda kurulu LibreOffice gerekir. Diğer araçlar
ve OCR ek program gerektirmez. Ayrıntılı özellikler ve bilinen sınırlar için [WINDOWS.md](WINDOWS.md).

## Kaynaktan geliştirme

Gereksinimler: Node 20+, pnpm 10.18, Python 3.12 (Windows x64).

```powershell
corepack pnpm install
python -m pip install -r desktop/requirements.txt
pnpm desktop:prepare
pnpm dev
```

```powershell
pnpm typecheck
pnpm test
pnpm desktop:build      # release/ altında Setup, Portable ve kaynak arşivi üretir
```

`desktop/prepare.py` OCR dil modellerini indirir ve `desktop/licenses/` klasörünü oluşturur.
`desktop/source_archive.py` AGPL kaynak arşivini üretir.

## Mimari

- React arayüzü Electron içinde sandbox ve context isolation ile çalışır; Node erişimi yoktur.
- Yerel servis yalnız `127.0.0.1` üzerinde rastgele bir port açar; her oturum ayrı gizli anahtar kullanır.
- PDF motoru ayrı bir Python işleminde (PyInstaller paketi) çalışır.
- Office belgeleri makro çalıştırmadan headless LibreOffice'e verilir; HTML baskısında betikler ve
  harici ağ kaynakları kapalıdır.
- Varsayılan veri klasörü `%APPDATA%/OSPDF` içindedir.

## Güvenlik notu

Yalnızca yerel masaüstü uygulaması desteklenir. Eski `v1.1.1` Git etiketinde bulunan
`apps/api` geliştirme servisini çalıştırmayın ve ağa açmayın: bu eski servis
oturum doğrulamak yerine ortak bir yerel kullanıcı ile çalışıyordu. Güncel ana dalda
bu servis kaldırılmıştır; Electron uygulamasının rastgele portlu, oturum anahtarı
gerektiren loopback servisi farklıdır. Önceki sürümün ikili dosyaları ana dal
güncellemesiyle kendiliğinden güncellenmez.

Motor güncellemesi için geçerli SHA-256 özeti zorunludur ve paket açılmadan önce
doğrulanır. Dosya içe aktarımında uzantı ve temel içerik biçimi karşılaştırılır;
görsel ölçüleri, PDF sayfasının raster boyutu ve standart Office ZIP arşivinin
bildirilen boyutu da sınırlandırılır.
Bu kontroller dosyanın zararsız olduğunu kanıtlamaz; PDF, görsel ve Office işleyicilerini
güncel tutun. Çok büyük veya standart dışı belgeler (ör. ZIP64 paketleri) reddedilebilir.

## Lisans

Bu proje **GNU Affero General Public License v3.0 veya sonrası (AGPL-3.0-or-later)** altında
dağıtılır; bunun nedeni paketlenen PyMuPDF/MuPDF motorunun AGPL olmasıdır. Ayrıntılar için
[LICENSE](LICENSE) ve [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) dosyalarına bakın.

AGPL gereği yeniden dağıtımda:

1. Uygulamanın tam karşılık gelen kaynağı (bu depo ve `OSPDF-Source-1.1.2.zip`) erişilebilir olmalıdır.
2. Lisans ve üçüncü taraf bildirimleri korunmalıdır.
3. Değiştirilmiş sürümler de aynı lisansla kaynak olarak paylaşılmalıdır.

Ticari ve kapalı lisanslı bir dağıtım için MuPDF'in ticari lisansı gerekir.
