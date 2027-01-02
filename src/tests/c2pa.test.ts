import { describe, expect, it } from 'vitest';
import { sniffFormat, stripImageStore } from '../js/utils/c2pa';

const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
const store = [
  0,
  0,
  0,
  35,
  ...ascii('jumb'),
  0,
  0,
  0,
  27,
  ...ascii('jumdc2pa'),
  0,
  17,
  0,
  16,
  128,
  0,
  0,
  170,
  0,
  56,
  155,
  113,
  0,
  0,
  0,
];
const png = ascii('\x89PNG\r\n\x1a\n');
const chunk = (tag: string, data: number[]) => [
  0,
  0,
  0,
  data.length,
  ...ascii(tag),
  ...data,
  0,
  0,
  0,
  0,
];
const segment = (sequence: number, body: number[]) => [
  255,
  235,
  0,
  10 + body.length,
  74,
  80,
  2,
  17,
  0,
  0,
  0,
  sequence,
  ...body,
];

describe('local C2PA inspection', () => {
  it('identifies PDF and standalone stores but never rewrites them', () => {
    for (const [bytes, format] of [
      [ascii('%PDF-1.7'), 'application/pdf'],
      [store, 'application/c2pa'],
    ] as const) {
      const input = Uint8Array.from(bytes);
      expect(sniffFormat(input)).toBe(format);
      expect(stripImageStore(input)).toBeNull();
    }
    expect(sniffFormat(Uint8Array.from(ascii('C2PA')))).toBeNull();
  });

  it('recognizes extended standalone headers only with a complete C2PA UUID', () => {
    const extended = new Uint8Array(store.length + 8);
    const view = new DataView(extended.buffer);
    view.setUint32(0, 1);
    extended.set(ascii('jumb'), 4);
    view.setBigUint64(8, BigInt(extended.length));
    extended.set(store.slice(8), 16);

    expect(sniffFormat(extended)).toBe('application/c2pa');
    expect(sniffFormat(extended.subarray(0, 39))).toBeNull();
    extended[39] ^= 1;
    expect(sniffFormat(extended)).toBeNull();
  });

  it('retains unrelated JPEG APP11 segments, scan bytes and the original', () => {
    const prefix = [255, 216, ...segment(1, ascii('other data'))];
    const scan = [255, 218, 0, 2, 255, 217];
    const first = segment(1, store.slice(0, 32));
    const last = segment(2, [...store.slice(0, 8), ...store.slice(32)]);
    const bytes = [...prefix, ...first, ...last, ...scan];
    const input = Uint8Array.from(bytes);
    expect(stripImageStore(input)).toEqual(
      Uint8Array.from([...prefix, ...scan])
    );
    expect([...input]).toEqual(bytes);
    last[11] = 3;
    expect(
      stripImageStore(Uint8Array.from([...prefix, ...first, ...last, ...scan]))
    ).toBeNull();
  });

  it('leaves other PNG chunks byte-identical and refuses partial or unrelated stores', () => {
    const tail = [...chunk('tEXt', ascii('caBX C2PA')), ...chunk('IEND', [])];
    const input = Uint8Array.from([...png, ...chunk('caBX', store), ...tail]);
    expect(stripImageStore(input)).toEqual(Uint8Array.from([...png, ...tail]));
    expect(stripImageStore(input.slice(0, 50))).toBeNull();
    input[32] = 0;
    expect(stripImageStore(input)).toBeNull();
  });

  it('removes WebP padding and adjusts the RIFF size', () => {
    const riff = (length: number) => [
      ...ascii('RIFF'),
      length,
      0,
      0,
      0,
      ...ascii('WEBP'),
    ];
    const image = [...ascii('VP8 '), 2, 0, 0, 0, 1, 2];
    const data = [...ascii('C2PA'), store.length, 0, 0, 0, ...store, 0];
    const input = Uint8Array.from([
      ...riff(14 + data.length),
      ...image,
      ...data,
    ]);
    expect(stripImageStore(input)).toEqual(
      Uint8Array.from([...riff(14), ...image])
    );
    input[4]--;
    expect(stripImageStore(input)).toBeNull();
  });
});
