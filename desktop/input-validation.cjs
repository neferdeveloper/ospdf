// Cheap, bounded screening for user-selected files, before persistent storage.
// These checks are not a malware detector or a substitute for safe PDF/Office parsing.
const path = require("node:path");

const MAX_IMPORT_BYTES = 500 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 20000;
const MAX_ZIP_EXPANDED = 2 * 1024 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 64 * 1024 * 1024;
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const CFB = Buffer.from("d0cf11e0a1b11ae1", "hex");
const OOXML = {
  ".docx": "word/document.xml",
  ".xlsx": "xl/workbook.xml",
  ".pptx": "ppt/presentation.xml",
};
const begins = (bytes, magic) => bytes.subarray(0, magic.length).equals(magic);
const imageSize = (width, height) =>
  width > 0 && height > 0 && width <= 32768 && height <= 32768 && width * height <= MAX_IMAGE_PIXELS;

function validJpeg(bytes) {
  if (bytes.length < 11 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  // Scan the marker headers only; no decoding of compressed image data.
  for (let p = 2; p < bytes.length;) {
    if (bytes[p++] !== 0xff) return false;
    while (p < bytes.length && bytes[p] === 0xff) p++;
    if (p >= bytes.length) return false;
    const marker = bytes[p++];
    if (marker === 0xd9 || marker === 0xda) return false;
    if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (p + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(p);
    if (length < 2 || p + length > bytes.length) return false;
    // SOF0..SOF15 except DHT, JPG and DAC.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 8) return false;
      return imageSize(bytes.readUInt16BE(p + 5), bytes.readUInt16BE(p + 3));
    }
    p += length;
  }
  return false;
}

function validOfficeZip(bytes, required) {
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) return false;
  // EOCD must terminate the archive (ZIP allows at most 65,535 bytes of comment).
  const min = Math.max(0, bytes.length - 22 - 0xffff);
  let eocd = bytes.length - 22;
  for (; eocd >= min; eocd--) {
    if (bytes.readUInt32LE(eocd) === 0x06054b50 &&
        eocd + 22 + bytes.readUInt16LE(eocd + 20) === bytes.length) break;
  }
  if (eocd < min) return false;
  const count = bytes.readUInt16LE(eocd + 10);
  const size = bytes.readUInt32LE(eocd + 12);
  const start = bytes.readUInt32LE(eocd + 16);
  if (bytes.readUInt16LE(eocd + 4) !== 0 || bytes.readUInt16LE(eocd + 6) !== 0 ||
      count !== bytes.readUInt16LE(eocd + 8) || count > MAX_ZIP_ENTRIES ||
      start + size !== eocd || count === 0) return false;
  let p = start, expanded = 0;
  const entries = new Set();
  for (let i = 0; i < count; i++) {
    if (p + 46 > eocd || bytes.readUInt32LE(p) !== 0x02014b50) return false;
    const compressed = bytes.readUInt32LE(p + 20);
    expanded += bytes.readUInt32LE(p + 24);
    const nameLength = bytes.readUInt16LE(p + 28);
    const next = p + 46 + nameLength + bytes.readUInt16LE(p + 30) +
      bytes.readUInt16LE(p + 32);
    const local = bytes.readUInt32LE(p + 42);
    if (expanded > MAX_ZIP_EXPANDED || next > eocd || local + 30 > start ||
        bytes.readUInt32LE(local) !== 0x04034b50 ||
        bytes.readUInt16LE(p + 34) !== 0 ||
        (bytes.readUInt16LE(p + 8) & 1) !== 0) return false;
    const dataStart = local + 30 + bytes.readUInt16LE(local + 26) +
      bytes.readUInt16LE(local + 28);
    if (dataStart + compressed > start ||
        bytes.readUInt16LE(local + 26) !== nameLength ||
        !bytes.subarray(local + 30, local + 30 + nameLength)
          .equals(bytes.subarray(p + 46, p + 46 + nameLength))) return false;
    const name = bytes.toString("utf8", p + 46, p + 46 + nameLength);
    if (!name || entries.has(name) || name.includes("\\") || name.includes("\0") ||
        name.startsWith("/") || /^[a-z]:/i.test(name) ||
        name.split("/").some((segment) => segment === "..")) return false;
    entries.add(name);
    p = next;
  }
  return p === eocd && entries.has("[Content_Types].xml") && entries.has(required);
}

function validateInput(name, bytes) {
  if (bytes.length > MAX_IMPORT_BYTES)
    throw Object.assign(new Error("Dosya 500 MB sınırını aşıyor."), { status: 413 });
  const ext = path.extname(name).toLowerCase();
  let valid = false;
  // PDF readers (including repair) may accept a header after leading whitespace.
  if (ext === ".pdf")
    valid = /%PDF-[12]\.\d/.test(bytes.subarray(0, 1024).toString("latin1"));
  else if (ext === ".png")
    valid = bytes.length >= 33 && begins(bytes, PNG) &&
      bytes.readUInt32BE(8) === 13 && bytes.toString("ascii", 12, 16) === "IHDR" &&
      imageSize(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  else if (ext === ".jpg" || ext === ".jpeg") valid = validJpeg(bytes);
  // Legacy Office formats and password-protected OOXML can use OLE/CFB containers.
  else if ([".doc", ".xls", ".ppt"].includes(ext))
    valid = bytes.length >= 512 && begins(bytes, CFB);
  else if (Object.hasOwn(OOXML, ext))
    valid = (bytes.length >= 512 && begins(bytes, CFB)) || validOfficeZip(bytes, OOXML[ext]);
  if (!valid)
    throw Object.assign(new Error("Dosya uzantısı ile içerik biçimi uyuşmuyor veya belge güvenli boyut sınırını aşıyor."), { status: 415 });
}

module.exports = { MAX_IMPORT_BYTES, validateInput };
