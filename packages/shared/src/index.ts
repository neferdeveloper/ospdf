export type PlanId = "free" | "pro" | "business";

export interface PlanLimits {
  id: PlanId;
  label: string;
  storageBytes: number;
  maxFileBytes: number;
  retentionHours: number;
  /** Bir islemde yuklenebilecek dosya sayisi. */
  batch: Record<ToolId, number>;
}

export type ToolId =
  | "merge"
  | "split"
  | "compress"
  | "pdf-to-word"
  | "word-to-pdf"
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "sign"
  | "edit"
  | "organize"
  | "watermark"
  | "redact"
  | "ocr";

export interface ToolDefinition {
  id: ToolId;
  name: string;
  description: string;
  /** Arac sayfasindaki tek cumle aciklama. */
  hint: string;
  accept: string[];
}

export const TOOLS: ToolDefinition[] = [
  {
    id: "merge",
    name: "PDF Birleştir",
    description: "Birden fazla PDF'i tek belgede topla.",
    hint: "En az iki PDF bırak. Sıralamayı sen belirlersin.",
    accept: ["application/pdf"],
  },
  {
    id: "split",
    name: "PDF Böl",
    description: "Sayfaları ayır veya birden fazla dosyaya böl.",
    hint: "Sayfa aralıklarını yaz, her aralık ayrı bir PDF olur.",
    accept: ["application/pdf"],
  },
  {
    id: "compress",
    name: "PDF Sıkıştır",
    description: "Dosya boyutunu küçült.",
    hint: "Üç seviye var: hafif, önerilen ve en küçük.",
    accept: ["application/pdf"],
  },
  {
    id: "pdf-to-word",
    name: "PDF'den Word'e",
    description: "PDF'i düzenlenebilir Word belgesine çevir.",
    hint: "Metin içeren PDF'lerde iyi sonuç verir, taramalarda değil.",
    accept: ["application/pdf"],
  },
  {
    id: "word-to-pdf",
    name: "Word'den PDF'e",
    description: "Word belgelerini PDF yap.",
    hint: "DOC ve DOCX desteklenir.",
    accept: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/msword",
    ],
  },
  {
    id: "jpg-to-pdf",
    name: "JPG'den PDF'e",
    description: "Görselleri PDF belgesine dönüştür.",
    hint: "Her görsel bir sayfa olur, bıraktığın sırayla.",
    accept: ["image/jpeg", "image/png"],
  },
  {
    id: "pdf-to-jpg",
    name: "PDF'den JPG'ye",
    description: "Her sayfayı bir JPG görseli yap.",
    hint: "Her sayfa ayrı bir görsel olarak iner.",
    accept: ["application/pdf"],
  },
  {
    id: "sign",
    name: "PDF İmzala",
    description: "El yazısı ya da yazılı imza ekle.",
    hint: "İmzanı çiz, yaz veya yükle ve sayfaya yerleştir.",
    accept: ["application/pdf"],
  },
  {
    id: "edit",
    name: "PDF Düzenle",
    description: "Metin, görsel ve şekil ekle.",
    hint: "Herhangi bir sayfanın üzerine metin, görsel ve şekil koy.",
    accept: ["application/pdf"],
  },
  {
    id: "organize",
    name: "Sayfaları Düzenle",
    description: "Sayfaları sırala, döndür ve sil.",
    hint: "Tutmak istediğin sayfaları sırayla yaz, yazmadıkların silinir.",
    accept: ["application/pdf"],
  },
  {
    id: "watermark",
    name: "Filigran",
    description: "Her sayfaya soluk bir yazı bas.",
    hint: "Yazı sayfanın ortasına eğik olarak yerleşir.",
    accept: ["application/pdf"],
  },
  {
    id: "redact",
    name: "Karart",
    description: "Gizlemek istediğin bölgenin üstünü kapat.",
    hint: "Siyah kutu çizer. Alttaki metin belgede kalır, bu gerçek redaksiyon değildir.",
    accept: ["application/pdf"],
  },
  {
    id: "ocr",
    name: "Metin katmanı",
    description: "Seçilebilir metni aranabilir bir katmana taşır.",
    hint: "Taranmış sayfalarda gerçek OCR yoktur. Yalnızca var olan metin aktarılır.",
    accept: ["application/pdf"],
  },
];

export const PLANS: Record<PlanId, PlanLimits> = {
  free: {
    id: "free",
    label: "Free",
    storageBytes: 1 * 1024 * 1024 * 1024,
    maxFileBytes: 50 * 1024 * 1024,
    retentionHours: 2,
    batch: {
      merge: 10,
      split: 1,
      compress: 2,
      "pdf-to-word": 1,
      "word-to-pdf": 1,
      "jpg-to-pdf": 10,
      "pdf-to-jpg": 2,
      sign: 1,
      edit: 1,
      organize: 1,
      watermark: 1,
      redact: 1,
      ocr: 1,
    },
  },
  pro: {
    id: "pro",
    label: "Pro",
    storageBytes: 5 * 1024 * 1024 * 1024,
    maxFileBytes: 200 * 1024 * 1024,
    retentionHours: 24 * 7,
    batch: {
      merge: 200,
      split: 1,
      compress: 20,
      "pdf-to-word": 20,
      "word-to-pdf": 20,
      "jpg-to-pdf": 80,
      "pdf-to-jpg": 20,
      sign: 1,
      edit: 1,
      organize: 1,
      watermark: 1,
      redact: 1,
      ocr: 1,
    },
  },
  business: {
    id: "business",
    label: "Business",
    storageBytes: 50 * 1024 * 1024 * 1024,
    maxFileBytes: 500 * 1024 * 1024,
    retentionHours: 24 * 30,
    batch: {
      merge: 500,
      split: 1,
      compress: 50,
      "pdf-to-word": 50,
      "word-to-pdf": 50,
      "jpg-to-pdf": 200,
      "pdf-to-jpg": 50,
      sign: 1,
      edit: 1,
      organize: 1,
      watermark: 1,
      redact: 1,
      ocr: 1,
    },
  },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = value >= 10 || Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
  return `${rounded} ${units[unit]}`;
}

export function toolById(id: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.id === id);
}
