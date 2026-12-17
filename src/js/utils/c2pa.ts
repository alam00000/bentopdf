function matches(bytes: Uint8Array, offset: number, tag: string) {
  for (let i = 0; i < tag.length; i++) {
    if (bytes[offset + i] !== tag.charCodeAt(i)) return false;
  }
  return true;
}

export function sniffFormat(bytes: Uint8Array) {
  if (matches(bytes, 0, '%PDF-')) return 'application/pdf';
  if (matches(bytes, 0, '\xff\xd8\xff')) return 'image/jpeg';
  if (matches(bytes, 0, '\x89PNG\r\n\x1a\n')) return 'image/png';
  if (matches(bytes, 0, 'RIFF') && matches(bytes, 8, 'WEBP'))
    return 'image/webp';
  if (isStore(bytes, 0, bytes.length)) return 'application/c2pa';
  return null;
}

// JUMBF superbox with the C2PA manifest store content type UUID.
function isStore(data: Uint8Array, start: number, end: number) {
  // LBox = 1 inserts an eight-byte XLBox before the description box.
  const headerSize = matches(data, start, '\x00\x00\x00\x01') ? 16 : 8;
  const description = start + headerSize;
  return (
    end - description >= 24 &&
    matches(data, start + 4, 'jumb') &&
    matches(
      data,
      description + 4,
      'jumdc2pa\x00\x11\x00\x10\x80\x00\x00\xaa\x008\x9bq'
    )
  );
}

function withoutRange(data: Uint8Array, start: number, end: number) {
  const copy = new Uint8Array(data.length - (end - start));
  copy.set(data.subarray(0, start));
  copy.set(data.subarray(end), start);
  return copy;
}

// JPEG XT splits one store across contiguous APP11 segments, repeating
// the box header. Never discard arbitrary APP11 or other JUMBF metadata.
function stripJpeg(data: Uint8Array, view: DataView) {
  let pos = 2;
  let start = 0;
  let instance = 0;
  let sequence = 0;
  let size = 0;
  let remaining = 0;
  while (pos + 4 <= data.length && data[pos] === 0xff) {
    if (data[pos + 1] === 0xff) {
      pos++;
      continue;
    }
    if (data[pos + 1] === 0xda || data[pos + 1] === 0xd9) break;
    const length = view.getUint16(pos + 2);
    const end = pos + 2 + length;
    if (length < 2 || end > data.length) return null;
    const app11 =
      data[pos + 1] === 0xeb && length >= 19 && matches(data, pos + 4, 'JP');
    if (!start && app11 && isStore(data, pos + 12, end)) {
      start = pos;
      instance = view.getUint16(pos + 6);
      size = view.getUint32(pos + 12);
      remaining = size - 8;
    }
    if (start) {
      if (
        !app11 ||
        view.getUint16(pos + 6) !== instance ||
        view.getUint32(pos + 8) !== ++sequence ||
        view.getUint32(pos + 12) !== size ||
        !matches(data, pos + 16, 'jumb')
      )
        return null;
      remaining -= end - (pos + 20);
      if (remaining < 0) return null;
      if (remaining === 0) return withoutRange(data, start, end);
    }
    pos = end;
  }
  return null;
}

export function stripImageStore(data: Uint8Array) {
  const format = sniffFormat(data);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (format === 'image/jpeg') return stripJpeg(data, view);
  const webp = format === 'image/webp';
  if (!webp && format !== 'image/png') return null;
  if (webp && view.getUint32(4, true) !== data.length - 8) return null;
  let pos = webp ? 12 : 8;
  while (pos + 8 <= data.length) {
    const length = view.getUint32(pos + (webp ? 4 : 0), webp);
    const end = pos + 8 + length + (webp ? length % 2 : 4);
    if (end > data.length) return null;
    if (matches(data, pos + (webp ? 0 : 4), webp ? 'C2PA' : 'caBX')) {
      if (
        !isStore(data, pos + 8, pos + 8 + length) ||
        view.getUint32(pos + 8) !== length
      )
        return null;
      const copy = withoutRange(data, pos, end);
      if (webp) new DataView(copy.buffer).setUint32(4, copy.length - 8, true);
      return copy;
    }
    if (!webp && matches(data, pos + 4, 'IEND')) break;
    pos = end;
  }
  return null;
}
