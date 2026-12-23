# OSPDF 1.1.0 — Windows

OSPDF, belgeleri bu bilgisayarda işleyen Türkçe bir PDF uygulamasıdır. Üyelik, abonelik, reklam, buluta yükleme veya telemetri yoktur.

## Çalıştırma

`release/OSPDF-Setup-1.1.0.exe` kurulum sihirbazını açar. Kurulum klasörünü seçebilir, masaüstü ve Başlat menüsü kısayolları oluşturabilirsiniz. Yönetici izni gerektirmeyen kullanıcı kurulumu kullanılır.

`release/OSPDF-Portable-1.1.0.exe` kurulum yapmadan çalışır. İki sürüm de 64 bit Windows içindir. Temel araçlar ve Türkçe/İngilizce OCR için Node, Python, Poppler veya Ghostscript kurmanız gerekmez.

Paketler bir yayıncı sertifikasıyla imzalanmamıştır. Bu nedenle Windows yayıncı doğrulaması göstermez.

## Özellikler

33 araç: birleştir, böl, sıkıştır, sırala, döndür, sil, sayfa çıkar, metin/görsel/vurgu ekle, sayfa numarası, filigran, kırp, JPG/PNG → PDF, PDF → JPG, PDF → Word, Word → PDF, PDF → Excel, Excel → PDF, PDF → PowerPoint, PowerPoint → PDF, PDF → TXT, PDF → Markdown, HTML → PDF, görsel çıkar, görsel imza, AES-256 şifrele, kilit aç, kalıcı karartma, metin karşılaştırma, üstveri temizleme, OCR, onarım, düzleştirme ve mevcut PDF formunu doldurma.

Arayüzde araç/dosya araması, kategoriler, favoriler, dosya sıralaması, sayfa önizlemesi, etkileşimli karartma alanı seçimi, çizerek imza, yerel klasörler, sonuçları kaydetme, çoklu çıktıları ZIP’e alma, işlem geçmişi ve açık/koyu görünüm vardır.

Yeni görünüm sıcak grafit/mercan koyu temayla açılır; üst bardaki görünüm anahtarından krem/mercan temaya geçilir. Tercih cihazda saklanır. İlk ekran altı temel aracı gösterir; **Tüm araçlar** bölümünde 33 aracın tamamı bulunur. Birleştirme ekranındaki küçük önizlemeler eklediğiniz PDF’lerden üretilir.

Kısayollar: **Ctrl+O** dosya ekler, **Ctrl+K** aramaya odaklanır. Araç sayfasında dosyayı sürükleyip bırakabilir veya kütüphaneden seçebilirsiniz.

## Yer açma ve güncellemeler

**Ayarlar → Yer ve temizlik** bölümü geçici dosyaların, önbelleğin ve kütüphanenin disk kullanımını gösterir. **Yeri temizle** düğmesi seçili öğeleri siler ve boşaltılan alanı bildirir. **İşlem geçmişi** sayfasındaki **Geçmişi temizle** düğmesi yalnızca işlem kayıtlarını kaldırır. Kütüphanedeki dosyalar silinse bile diske kaydettiğiniz belgeler korunur.

**Ayarlar → Belge motorları → Kontrol et ve güncelle** düğmesi PyPI üzerinden en yeni PyMuPDF sürümünü ve GitHub üzerinden Türkçe/İngilizce OCR dil dosyalarını denetler. Yeni sürüm varsa indirir ve doğrular (motor paketi PyPI SHA-256 özetiyle, OCR dil dosyaları GitHub'ın git blob özetiyle); motoru ayrıca kendi kendine test eder ve sorunsuzsa etkinleştirir. Yeni motor doğrulanamazsa önceki sürüm kullanılmaya devam eder. Güncellemeler `%APPDATA%/OSPDF/engine-override` ve `%APPDATA%/OSPDF/tessdata` altında tutulur; uygulamayı yeniden kurmak bunları silmez. Bu işlem internet gerektirir, normal kullanım çevrimdışı çalışır.

## Yerel veriler ve yedek

Varsayılan veri klasörü `%APPDATA%/OSPDF` içindedir. Kesin konum Ayarlar → Yerel kütüphane bölümünde gösterilir. `library.json` dosya ve işlem kayıtlarını, `files/` ise içerikleri tutar.

Dosyalar siz kaldırana kadar saklanır. Her işlem yeni bir çıktı oluşturur; eklenen orijinal dosyalar değiştirilmez. Kütüphaneden kaldırma, dosyayı ilk seçtiğiniz kaynak klasörden silmez. Uygulamayı kapatıp veri klasörünün tamamını kopyalayarak yedek alabilirsiniz. Kaldırıcı kullanıcı belgelerini silmez.

Eski web sürümünün verileri `apps/api/storage` ve `apps/api/prisma/dev.db` altında korunmuştur; bu kişisel veriler Windows paketlerine dahil edilmez.

## Açık sınırlar

- Word/Excel/PowerPoint **girişlerini PDF’e çevirme**, bilgisayarda kurulu LibreOffice kullanır. Bu bilgisayarda kurulu olduğu doğrulandı. Diğer araçlar LibreOffice’den bağımsızdır.
- PDF → Word seçilebilir metni ve sayfa ayrımlarını aktarır; orijinal tasarımı yeniden kurmaz.
- PDF → PowerPoint her sayfayı tek bir görsel slayda aktarır; içindeki yazılar ayrı ayrı düzenlenmez.
- PDF → Excel algılanabilir tabloları çıkarır. Karmaşık yerleşimler ve OCR çıktıları kontrol edilmelidir.
- Markdown çıktısı sayfa başlıkları ve düz metin içerir; belge yapısını bütünüyle yeniden oluşturmaz.
- PDF düzenle mevcut paragrafları yeniden akıtmaz; yeni metin/görsel/vurgu ekler. Görsel imza sertifikalı e-imza değildir.
- Karartma seçilen bölgelerde metni ve kapsanan görsel içerikleri siler, üstveri ve gömülü dosyaları temizler. Hassas belgelerde her sayfayı ve sonucu ayrıca kontrol edin. Kırpma yalnız görünür alanı değiştirir.
- OCR yerel Türkçe/İngilizce dil modelleri kullanır ve yeni aranabilir PDF üretir; tanıma hataları olabilir. Düzleştirme seçilebilir metni ve form etkileşimlerini kaldırır.
- Onarım yalnız motorun okuyabildiği verileri kurtarabilir. Şifre kaldırma doğru şifre ister. İşlemler mevcut sertifikalı imzaları geçersiz kılabilir.
- Bu sürüm AI çeviri/özet, doğrulanmış PDF/A, doğrudan fiziksel tarayıcı bağlantısı, görsel belge karşılaştırması, yeni form tasarlama veya sertifikalı e-imza sunmaz.

## Kaynaktan geliştirme

Node 20+, pnpm 10.18, Python 3.12 ve Windows x64 gerekir. Başlangıç kurulumu internet kullanır; paketli uygulama günlük kullanımda çevrimdışı çalışır.

```powershell
corepack pnpm install
python -m pip install -r desktop/requirements.txt
pnpm desktop:prepare
pnpm dev
```

pnpm Electron'un kurulum betiğini atladıysa `node node_modules/electron/install.js` çalıştırın. Eski API paketini kontrol etmek için `pnpm db:generate` gerekir; masaüstü uygulaması Prisma veya eski API’yi kullanmaz.

```powershell
pnpm typecheck
pnpm test
pnpm desktop:build
$env:OSPDF_TEST_EXE = "$PWD/release/win-unpacked/OSPDF.exe"
pnpm test:desktop
```

`desktop:build` arayüzü, Python motorunu ve Windows kurulum/taşınabilir paketlerini üretir. `desktop/smoke.cjs` gerçek Electron penceresinde dosya ekleme, önizleme, işlem, kaydetme, OCR ve gizlilik kontrollerini yapar. Test belgeleri geçici klasörde oluşturulur; kullanıcı belgeleri kullanılmaz. Ekran görüntüleri ve test sonuçları `desktop/test-artifacts` altında bulunur.

## Mimari ve lisans

React arayüzü Electron içinde sandbox ve context isolation ile çalışır; Node erişimi yoktur. Yerel servis yalnız `127.0.0.1` üzerinde rastgele bir port açar. Her uygulama oturumu ayrı bir gizli anahtar kullanır; anahtarsız yerel istekler reddedilir. PDF motoru ayrı bir işlemde çalışır. Office belgeleri makro çalıştırmadan headless LibreOffice’e verilir. HTML baskısında betikler ve harici ağ kaynakları kapalıdır.

Aşağıdaki dosya adları önceki 1.1.0 dağıtımına aittir. Güncellenen kaynakla tekrar paketlerken, kullandığınız PyMuPDF ve MuPDF sürümleriyle eşleşen kaynak arşivlerini ve lisansları ayrıca ekleyin.

PyMuPDF/MuPDF nedeniyle bu dağıtım AGPL-3.0-or-later lisanslıdır. Kaynak kodu `release/OSPDF-Source-1.1.0.zip`, motorun kaynakları `release/pymupdf-1.27.2.3.tar.gz` ve `release/mupdf-1.27.2-source.tar.gz` ile birlikte sağlanır. Yeniden dağıtımda kaynak ve lisans bildirimlerini koruyun. Ayrıntılar `LICENSE` ve `THIRD_PARTY_NOTICES.md` içindedir.
