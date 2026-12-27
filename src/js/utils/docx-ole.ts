import JSZip from 'jszip';

const CONTENT_PARTS =
  /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const OLE_OBJECT = /<o:OLEObject\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/o:OLEObject>)/g;

export async function removeOleObjects(
  docx: Uint8Array
): Promise<Uint8Array | null> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(docx);
  } catch {
    return null;
  }

  let removed = false;
  for (const part of zip.file(CONTENT_PARTS)) {
    const xml = await part.async('string');
    const cleaned = xml.replace(OLE_OBJECT, '');
    if (cleaned !== xml) {
      zip.file(part.name, cleaned);
      removed = true;
    }
  }

  return removed ? zip.generateAsync({ type: 'uint8array' }) : null;
}
