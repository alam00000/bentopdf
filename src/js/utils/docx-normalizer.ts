export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface NormalizeDocxOptions {
  title?: string;
  now?: Date;
}

const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const W15_NS = 'http://schemas.microsoft.com/office/word/2012/wordml';
const MC_NS = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const SL_NS = 'http://schemas.openxmlformats.org/schemaLibrary/2006/main';
const MS_WORD_EXT_NS_PREFIX = 'http://schemas.microsoft.com/office/word/20';
const WORD_COMPAT_URI = 'http://schemas.microsoft.com/office/word';
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const COMPAT_W_SUCCESSORS = new Set([
  'docVars',
  'rsids',
  'attachedSchema',
  'themeFontLang',
  'clrSchemeMapping',
  'doNotIncludeSubdocsInStats',
  'doNotAutoCompressPictures',
  'forceUpgrade',
  'captions',
  'readModeInkLockDown',
  'smartTagType',
  'shapeDefaults',
  'doNotEmbedSmartTags',
  'decimalSymbol',
  'listSeparator',
]);

const MODERN_COMPAT_SETTINGS: ReadonlyArray<readonly [string, string]> = [
  ['compatibilityMode', '15'],
  ['overrideTableStyleFontSizeAndJustification', '1'],
  ['enableOpenTypeFeatures', '1'],
  ['doNotFlipMirrorIndents', '1'],
  ['differentiateMultirowTableHeaders', '1'],
];

const BORDER_ELEMENT_NAMES = new Set([
  'top',
  'bottom',
  'left',
  'right',
  'start',
  'end',
  'insideH',
  'insideV',
  'tl2br',
  'tr2bl',
  'bar',
  'between',
  'bdr',
]);

const TWIPS_WIDTH_ELEMENT_NAMES = new Set([
  'tblInd',
  'tblW',
  'tcW',
  'tblCellSpacing',
]);

const MARGIN_ELEMENT_NAMES = new Set([
  'top',
  'bottom',
  'left',
  'right',
  'start',
  'end',
]);

const MARGIN_PARENT_NAMES = new Set(['tcMar', 'tblCellMar']);

const PART_HEADER_FOOTER_RE = /^word\/(?:header|footer)\d*\.xml$/i;
const HEX_COLOR_RE = /^[0-9A-F]{6}$/;
const POSITIVE_INT_RE = /^\d+$/;
const NUMERIC_ENTITY_DEC_RE = /&#(\d{1,7});/g;
const NUMERIC_ENTITY_HEX_RE = /&#x([0-9a-fA-F]{1,6});/g;
const DTD_OR_ENTITY_RE = /<!(?:DOCTYPE|ENTITY)/i;
const LEADING_XML_DECL_RE = /^<\?xml[^?]*\?>\s*/;

function isValidXmlCodePoint(code: number): boolean {
  if (code === 0x09 || code === 0x0a || code === 0x0d) {
    return true;
  }
  if (code < 0x20) {
    return false;
  }
  if (code >= 0xd800 && code <= 0xdfff) {
    return false;
  }
  if (code === 0xfffe || code === 0xffff) {
    return false;
  }
  return code <= 0x10ffff;
}

/**
 * Strips literal characters forbidden by XML 1.0 without interpreting entity syntax.
 * Uses code-point iteration instead of control-character regex literals.
 */
export function stripIllegalXmlLiteralChars(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; ) {
    const code = text.codePointAt(i);
    if (code === undefined) {
      break;
    }
    const step = code > 0xffff ? 2 : 1;
    if (isValidXmlCodePoint(code)) {
      result += text.slice(i, i + step);
    }
    i += step;
  }
  return result;
}

/**
 * Strips characters and numeric character references forbidden by XML 1.0.
 * Uses code-point iteration instead of control-character regex literals.
 */
export function stripIllegalXmlChars(xml: string): string {
  const withoutBadRefs = xml
    .replace(NUMERIC_ENTITY_DEC_RE, (match, digits: string) => {
      const code = Number.parseInt(digits, 10);
      return isValidXmlCodePoint(code) ? match : '';
    })
    .replace(NUMERIC_ENTITY_HEX_RE, (match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return isValidXmlCodePoint(code) ? match : '';
    });

  return stripIllegalXmlLiteralChars(withoutBadRefs);
}

function parseXml(xml: string): Document | null {
  const cleaned = stripIllegalXmlChars(xml);
  // Reject DTD/entity declarations before invoking DOMParser to guard against XXE/entity expansion.
  if (DTD_OR_ENTITY_RE.test(cleaned)) {
    return null;
  }
  const doc = new DOMParser().parseFromString(cleaned, 'application/xml');
  if (
    !doc.documentElement ||
    doc.getElementsByTagName('parsererror').length > 0 ||
    doc.getElementsByTagNameNS('*', 'parsererror').length > 0
  ) {
    return null;
  }
  return doc;
}

function serializeXml(doc: Document): string {
  const raw = new XMLSerializer().serializeToString(doc.documentElement);
  return XML_DECL + raw.replace(LEADING_XML_DECL_RE, '');
}

function getWAttr(el: Element, localName: string): string | null {
  if (el.hasAttributeNS(W_NS, localName)) {
    return el.getAttributeNS(W_NS, localName);
  }
  const qualified = `w:${localName}`;
  if (el.hasAttribute(qualified)) {
    return el.getAttribute(qualified);
  }
  return null;
}

function setWAttr(el: Element, localName: string, value: string): void {
  const qualified = `w:${localName}`;
  if (el.hasAttributeNS(W_NS, localName)) {
    el.setAttributeNS(W_NS, qualified, value);
    return;
  }
  if (el.hasAttribute(qualified)) {
    el.setAttribute(qualified, value);
    return;
  }
  el.setAttributeNS(W_NS, qualified, value);
}

function removeWAttr(el: Element, localName: string): void {
  if (el.hasAttributeNS(W_NS, localName)) {
    el.removeAttributeNS(W_NS, localName);
  }
  const qualified = `w:${localName}`;
  if (el.hasAttribute(qualified)) {
    el.removeAttribute(qualified);
  }
}

function isWElement(node: Element, localName?: string): boolean {
  const matchesNs =
    node.namespaceURI === W_NS ||
    (!node.namespaceURI && node.tagName.startsWith('w:'));
  if (!matchesNs) {
    return false;
  }
  return localName === undefined || node.localName === localName;
}

function findDirectWChildren(parent: Element, localName: string): Element[] {
  const matches: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (isWElement(child, localName)) {
      matches.push(child);
    }
  }
  return matches;
}

function findDirectWChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (isWElement(child, localName)) {
      return child;
    }
  }
  return null;
}

function getAllWElements(root: Element, localName: string): Element[] {
  const byNs = Array.from(root.getElementsByTagNameNS(W_NS, localName));
  if (byNs.length > 0) {
    return byNs;
  }
  return Array.from(root.getElementsByTagName(`w:${localName}`));
}

function parseFiniteNumber(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function ensureW15Namespace(root: Element): void {
  if (
    !root.hasAttributeNS(XMLNS_NS, 'w15') &&
    !root.hasAttribute('xmlns:w15')
  ) {
    root.setAttributeNS(XMLNS_NS, 'xmlns:w15', W15_NS);
  }

  const hasMcNs =
    root.hasAttributeNS(XMLNS_NS, 'mc') || root.hasAttribute('xmlns:mc');
  const hasIgnorableNs = root.hasAttributeNS(MC_NS, 'Ignorable');
  const hasIgnorablePrefixed = root.hasAttribute('mc:Ignorable');

  if (!hasMcNs && !hasIgnorableNs && !hasIgnorablePrefixed) {
    return;
  }

  const existing = hasIgnorableNs
    ? (root.getAttributeNS(MC_NS, 'Ignorable') ?? '')
    : hasIgnorablePrefixed
      ? (root.getAttribute('mc:Ignorable') ?? '')
      : '';
  const tokens = existing
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
  if (!tokens.includes('w15')) {
    tokens.push('w15');
  }
  const updated = tokens.join(' ');

  if (hasIgnorableNs) {
    root.setAttributeNS(MC_NS, 'mc:Ignorable', updated);
  } else if (hasIgnorablePrefixed) {
    root.setAttribute('mc:Ignorable', updated);
  } else {
    root.setAttributeNS(MC_NS, 'mc:Ignorable', updated);
  }
}

function findFirstCompatSuccessor(root: Element): Element | null {
  for (let i = 0; i < root.children.length; i += 1) {
    const child = root.children[i];
    if (isWElement(child) && COMPAT_W_SUCCESSORS.has(child.localName)) {
      return child;
    }
    if (
      child.localName === 'mathPr' &&
      (child.namespaceURI === M_NS ||
        (!child.namespaceURI && child.tagName === 'm:mathPr'))
    ) {
      return child;
    }
    if (
      child.localName === 'schemaLibrary' &&
      (child.namespaceURI === SL_NS ||
        (!child.namespaceURI && child.tagName === 'sl:schemaLibrary'))
    ) {
      return child;
    }
    if (
      child.namespaceURI !== null &&
      child.namespaceURI.startsWith(MS_WORD_EXT_NS_PREFIX)
    ) {
      return child;
    }
  }
  return null;
}

/**
 * Normalizes `word/settings.xml` to modern Word (2013+) print view and schema-valid zoom.
 */
export function normalizeSettingsXml(xml: string): string {
  const doc = parseXml(xml);
  if (!doc) {
    return xml;
  }
  const root = doc.documentElement;
  ensureW15Namespace(root);

  const writeProtection = findDirectWChild(root, 'writeProtection');
  let view = findDirectWChild(root, 'view');
  let zoom = findDirectWChild(root, 'zoom');

  // CT_Settings requires <w:view> before <w:zoom>.
  if (view) {
    setWAttr(view, 'val', 'print');
  } else {
    view = doc.createElementNS(W_NS, 'w:view');
    setWAttr(view, 'val', 'print');
    const viewRef =
      zoom ?? (writeProtection ? writeProtection.nextSibling : root.firstChild);
    root.insertBefore(view, viewRef);
  }

  if (zoom) {
    const val = getWAttr(zoom, 'val');
    const percent = getWAttr(zoom, 'percent');
    if (val === 'bestFit' || percent === null) {
      removeWAttr(zoom, 'val');
    }
    const percentTrimmed = percent?.trim() ?? '';
    if (!POSITIVE_INT_RE.test(percentTrimmed) || Number(percentTrimmed) <= 0) {
      setWAttr(zoom, 'percent', '100');
    }
    const children = Array.from(root.children);
    if (children.indexOf(zoom) < children.indexOf(view)) {
      root.insertBefore(view, zoom);
    }
  } else {
    zoom = doc.createElementNS(W_NS, 'w:zoom');
    setWAttr(zoom, 'percent', '100');
    root.insertBefore(zoom, view.nextSibling);
  }

  let compat = findDirectWChild(root, 'compat');
  if (!compat) {
    compat = doc.createElementNS(W_NS, 'w:compat');
    root.insertBefore(compat, findFirstCompatSuccessor(root));
  }

  const existingSettings = findDirectWChildren(compat, 'compatSetting');
  for (const [name, value] of MODERN_COMPAT_SETTINGS) {
    const match = existingSettings.find((el) => {
      const settingName = getWAttr(el, 'name');
      const settingUri = getWAttr(el, 'uri');
      return (
        settingName === name &&
        (settingUri === null || settingUri === WORD_COMPAT_URI)
      );
    });
    if (match) {
      setWAttr(match, 'uri', WORD_COMPAT_URI);
      setWAttr(match, 'val', value);
    } else {
      const settingEl = doc.createElementNS(W_NS, 'w:compatSetting');
      setWAttr(settingEl, 'name', name);
      setWAttr(settingEl, 'uri', WORD_COMPAT_URI);
      setWAttr(settingEl, 'val', value);
      compat.appendChild(settingEl);
    }
  }

  return serializeXml(doc);
}

function fixMisplacedParagraphRPr(root: Element, doc: Document): void {
  const paragraphs = getAllWElements(root, 'p');
  for (const paragraph of paragraphs) {
    const strayRPrs = findDirectWChildren(paragraph, 'rPr');
    if (strayRPrs.length === 0) {
      continue;
    }

    let pPr = findDirectWChild(paragraph, 'pPr');
    if (!pPr) {
      pPr = doc.createElementNS(W_NS, 'w:pPr');
      paragraph.insertBefore(pPr, paragraph.firstChild);
    }

    const hasExistingRPr = findDirectWChild(pPr, 'rPr') !== null;
    for (let i = 0; i < strayRPrs.length; i += 1) {
      const stray = strayRPrs[i];
      if (!hasExistingRPr && i === 0) {
        pPr.appendChild(stray);
      } else {
        paragraph.removeChild(stray);
      }
    }
  }
}

function mergeOuterRPrIntoInnerRun(
  doc: Document,
  outerRPr: Element,
  innerRun: Element
): void {
  let innerRPr = findDirectWChild(innerRun, 'rPr');
  if (!innerRPr) {
    innerRPr = doc.createElementNS(W_NS, 'w:rPr');
    innerRun.insertBefore(innerRPr, innerRun.firstChild);
  }

  const existingNames = new Set<string>();
  let existingRStyle: Element | null = null;
  for (let i = 0; i < innerRPr.children.length; i += 1) {
    const child = innerRPr.children[i];
    existingNames.add(child.localName);
    if (child.localName === 'rStyle') {
      existingRStyle = child;
    }
  }

  if (existingRStyle && innerRPr.firstElementChild !== existingRStyle) {
    innerRPr.insertBefore(existingRStyle, innerRPr.firstChild);
  }

  for (let i = 0; i < outerRPr.children.length; i += 1) {
    const prop = outerRPr.children[i];
    if (existingNames.has(prop.localName)) {
      continue;
    }
    const clone = prop.cloneNode(true) as Element;
    if (prop.localName === 'rStyle') {
      innerRPr.insertBefore(clone, innerRPr.firstChild);
    } else {
      innerRPr.appendChild(clone);
    }
    existingNames.add(prop.localName);
  }
}

function isRunEmpty(run: Element): boolean {
  for (let i = 0; i < run.childNodes.length; i += 1) {
    const node = run.childNodes[i];
    if (node.nodeType === 1) {
      if (!isWElement(node as Element, 'rPr')) {
        return false;
      }
    } else if (
      node.nodeType === 3 &&
      (node.textContent ?? '').trim().length > 0
    ) {
      return false;
    }
  }
  return true;
}

function hoistNestedHyperlinks(root: Element, doc: Document): void {
  const hyperlinks = getAllWElements(root, 'hyperlink');
  for (const hyperlink of hyperlinks) {
    const outerRun = hyperlink.parentElement;
    const paragraph = outerRun?.parentElement;
    if (
      !outerRun ||
      !isWElement(outerRun, 'r') ||
      !paragraph ||
      !isWElement(paragraph, 'p')
    ) {
      continue;
    }

    const outerRPr = findDirectWChild(outerRun, 'rPr');
    if (outerRPr) {
      const innerRuns = findDirectWChildren(hyperlink, 'r');
      for (const innerRun of innerRuns) {
        mergeOuterRPrIntoInnerRun(doc, outerRPr, innerRun);
      }
    }

    paragraph.insertBefore(hyperlink, outerRun);
    if (isRunEmpty(outerRun)) {
      paragraph.removeChild(outerRun);
    }
  }
}

function normalizeColorAttribute(el: Element): void {
  const colorVal = getWAttr(el, 'color');
  if (colorVal === null) {
    return;
  }
  const trimmed = colorVal.trim();
  if (trimmed.toLowerCase() === 'auto') {
    setWAttr(el, 'color', 'auto');
    return;
  }
  const withoutHash = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  const upper = withoutHash.toUpperCase();
  setWAttr(el, 'color', HEX_COLOR_RE.test(upper) ? upper : 'auto');
}

function normalizeElementAttributes(root: Element): void {
  const elements: Element[] = [
    root,
    ...Array.from(root.getElementsByTagName('*')),
  ];

  for (const el of elements) {
    normalizeColorAttribute(el);

    const localName = el.localName;
    const parentName = el.parentElement?.localName ?? '';

    if (BORDER_ELEMENT_NAMES.has(localName)) {
      const szNum = parseFiniteNumber(getWAttr(el, 'sz'));
      if (szNum !== null) {
        const borderStyle = (getWAttr(el, 'val') ?? '').toLowerCase();
        const isEmptyBorder = borderStyle === 'none' || borderStyle === 'nil';
        const normalizedSz =
          szNum <= 0 && isEmptyBorder ? 0 : clampInt(szNum, 2, 96);
        setWAttr(el, 'sz', String(normalizedSz));
      }
    }

    const isMarginElement =
      MARGIN_ELEMENT_NAMES.has(localName) &&
      (getWAttr(el, 'type') === 'dxa' || MARGIN_PARENT_NAMES.has(parentName));

    if (TWIPS_WIDTH_ELEMENT_NAMES.has(localName) || isMarginElement) {
      const widthNum = parseFiniteNumber(getWAttr(el, 'w'));
      if (widthNum !== null) {
        setWAttr(el, 'w', String(Math.round(widthNum)));
      }
    }

    if (localName === 'w' && parentName === 'rPr') {
      const scaleNum = parseFiniteNumber(getWAttr(el, 'val'));
      if (scaleNum !== null) {
        setWAttr(el, 'val', String(clampInt(scaleNum, 1, 600)));
      }
    }

    if (localName === 'spacing' && parentName === 'rPr') {
      const spacingNum = parseFiniteNumber(getWAttr(el, 'val'));
      if (spacingNum !== null) {
        setWAttr(el, 'val', String(Math.round(spacingNum)));
      }
    }

    if (localName === 'spacing' && parentName === 'pPr') {
      for (const attr of ['before', 'after', 'line']) {
        const num = parseFiniteNumber(getWAttr(el, attr));
        if (num !== null) {
          setWAttr(el, attr, String(Math.round(num)));
        }
      }
    }
  }
}

/**
 * Fixes pdf2docx/python-docx OOXML schema issues in document, style, header, and footer XML.
 */
export function normalizeDocumentXml(xml: string): string {
  const doc = parseXml(xml);
  if (!doc) {
    return xml;
  }
  const root = doc.documentElement;
  if (root.localName === 'document') {
    ensureW15Namespace(root);
  }

  fixMisplacedParagraphRPr(root, doc);
  hoistNestedHyperlinks(root, doc);
  normalizeElementAttributes(root);

  return serializeXml(doc);
}

function findFirstByLocalName(
  root: Element,
  localName: string
): Element | null {
  if (root.localName === localName) {
    return root;
  }
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    if (all[i].localName === localName) {
      return all[i];
    }
  }
  return null;
}

/**
 * Updates `docProps/app.xml` to report standard modern Microsoft Office Word metadata.
 */
export function normalizeAppPropsXml(xml: string): string {
  const doc = parseXml(xml);
  if (!doc) {
    return xml;
  }
  const root = doc.documentElement;
  const updates: ReadonlyArray<readonly [string, string]> = [
    ['Application', 'Microsoft Office Word'],
    ['AppVersion', '16.0000'],
    ['DocSecurity', '0'],
  ];
  for (const [tag, value] of updates) {
    const el = findFirstByLocalName(root, tag);
    if (el) {
      el.textContent = value;
    }
  }
  return serializeXml(doc);
}

/**
 * Cleans legacy `python-docx` defaults and updates timestamps/title in `docProps/core.xml`.
 */
export function normalizeCorePropsXml(
  xml: string,
  options?: NormalizeDocxOptions
): string {
  const doc = parseXml(xml);
  if (!doc) {
    return xml;
  }
  const root = doc.documentElement;
  const timestamp = (options?.now ?? new Date())
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z');

  const creator = findFirstByLocalName(root, 'creator');
  if (creator && creator.textContent?.trim() === 'python-docx') {
    creator.textContent = '';
  }

  const description = findFirstByLocalName(root, 'description');
  if (
    description &&
    description.textContent?.trim() === 'generated by python-docx'
  ) {
    description.textContent = '';
  }

  const titleValue = options?.title
    ? stripIllegalXmlLiteralChars(options.title).trim()
    : '';
  const titleEl = findFirstByLocalName(root, 'title');
  if (titleValue && titleEl && !titleEl.textContent?.trim()) {
    titleEl.textContent = titleValue;
  }

  const created = findFirstByLocalName(root, 'created');
  if (created) {
    created.textContent = timestamp;
  }

  const modified = findFirstByLocalName(root, 'modified');
  if (modified) {
    modified.textContent = timestamp;
  }

  return serializeXml(doc);
}

/**
 * Repackages a raw PDF-to-Word `.docx` Blob with OOXML schema fixes and Word 2013+ settings.
 * Falls back to the original Blob if the archive cannot be parsed as a valid `.docx`.
 */
export async function normalizeDocxForWord(
  docxBlob: Blob,
  options?: NormalizeDocxOptions
): Promise<Blob> {
  try {
    const JSZip = (await import('jszip')).default;
    const buffer = await docxBlob.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    if (!zip.file('word/document.xml')) {
      console.warn(
        '[DOCX Normalizer] Skipping normalization: word/document.xml not found.'
      );
      return docxBlob;
    }

    const partNames = Object.keys(zip.files);
    for (const partName of partNames) {
      if (!Object.prototype.hasOwnProperty.call(zip.files, partName)) {
        continue;
      }
      const entry = zip.files[partName];
      if (entry.dir) {
        continue;
      }

      if (partName === 'word/settings.xml') {
        const xml = await entry.async('string');
        zip.file(partName, normalizeSettingsXml(xml));
      } else if (
        partName === 'word/document.xml' ||
        partName === 'word/styles.xml' ||
        PART_HEADER_FOOTER_RE.test(partName)
      ) {
        const xml = await entry.async('string');
        zip.file(partName, normalizeDocumentXml(xml));
      } else if (partName === 'docProps/app.xml') {
        const xml = await entry.async('string');
        zip.file(partName, normalizeAppPropsXml(xml));
      } else if (partName === 'docProps/core.xml') {
        const xml = await entry.async('string');
        zip.file(partName, normalizeCorePropsXml(xml, options));
      }
    }

    // Native Microsoft Word OPC archives omit explicit trailing-slash directory entries.
    for (const partName of Object.keys(zip.files)) {
      if (
        Object.prototype.hasOwnProperty.call(zip.files, partName) &&
        zip.files[partName].dir
      ) {
        delete zip.files[partName];
      }
    }

    return await zip.generateAsync({
      type: 'blob',
      mimeType: DOCX_MIME_TYPE,
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  } catch (error: unknown) {
    console.warn(
      '[DOCX Normalizer] Failed to normalize DOCX; returning original blob:',
      error
    );
    return docxBlob;
  }
}
