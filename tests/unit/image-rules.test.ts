import { describe, expect, it } from "vitest";
import { inspectImage } from "@/features/images/rules";

const png = (w: number, h: number, extra = 0) => {
  const b = new Uint8Array(33 + extra);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const jpeg = (w: number, h: number) => {
  const b = new Uint8Array(30);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8]);
  new DataView(b.buffer).setUint16(13, h);
  new DataView(b.buffer).setUint16(15, w);
  return b;
};
const webpLossy = (w: number, h: number) => {
  const b = new Uint8Array(40);
  b.set([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);
  b.set([0x9d, 0x01, 0x2a], 23);
  new DataView(b.buffer).setUint16(26, w, true);
  new DataView(b.buffer).setUint16(28, h, true);
  return b;
};
const webpExtended = (w: number, h: number) => {
  const b = new Uint8Array(40);
  b.set([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8X")]);
  const v = new DataView(b.buffer);
  v.setUint16(24, (w - 1) & 0xffff, true);
  v.setUint8(26, (w - 1) >> 16);
  v.setUint16(27, (h - 1) & 0xffff, true);
  v.setUint8(29, (h - 1) >> 16);
  return b;
};

describe("inspectImage", () => {
  it("reads PNG, JPEG and WebP by content and returns type and size", () => {
    expect(inspectImage(png(400, 300), "logo")).toMatchObject({ ok: true, mime: "image/png", extension: "png", width: 400, height: 300 });
    expect(inspectImage(jpeg(640, 480), "photo")).toMatchObject({ ok: true, mime: "image/jpeg", extension: "jpg", width: 640, height: 480 });
    expect(inspectImage(webpLossy(500, 500), "photo")).toMatchObject({ ok: true, mime: "image/webp", width: 500, height: 500 });
    expect(inspectImage(webpExtended(1200, 800), "cover")).toMatchObject({ ok: true, mime: "image/webp", width: 1200, height: 800 });
  });

  it("refuses SVG, scripts, GIF and empty or renamed files", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(inspectImage(enc('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "logo").ok).toBe(false);
    expect(inspectImage(enc("GIF89a" + "x".repeat(40)), "logo").ok).toBe(false);
    expect(inspectImage(enc("<html></html>"), "logo").ok).toBe(false);
    expect(inspectImage(new Uint8Array(), "logo")).toEqual({ ok: false, message: "Escolha um arquivo." });
  });

  it("enforces the size limit per purpose", () => {
    expect(inspectImage(png(400, 400, 2 * 1024 * 1024), "logo")).toMatchObject({ ok: false });
    expect(inspectImage(png(1200, 400, 2 * 1024 * 1024), "cover").ok).toBe(true);
    expect(inspectImage(png(1200, 400, 4 * 1024 * 1024), "cover").ok).toBe(false);
  });

  it("enforces dimensions, with a wider minimum for the cover", () => {
    expect(inspectImage(png(99, 400), "logo").ok).toBe(false);
    expect(inspectImage(png(400, 5000), "logo").ok).toBe(false);
    expect(inspectImage(png(500, 300), "cover").ok).toBe(false);
    expect(inspectImage(png(600, 200), "cover").ok).toBe(true);
  });

  it("does not hang or throw on truncated or hostile input", () => {
    expect(inspectImage(new Uint8Array([0xff, 0xd8, 0xff]), "photo").ok).toBe(false);
    expect(inspectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, ...new Array(40).fill(0xff)]), "photo").ok).toBe(false);
    expect(inspectImage(new Uint8Array(40).fill(0x89), "photo").ok).toBe(false);
  });
});
