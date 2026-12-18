import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAllowedMetaMediaUrl, openMediaStream, sendMediaMessage } from "./meta-api";

// Capture the JSON body each helper POSTs to Meta so we can assert the
// exact payload shape per media kind without hitting the network.
interface CapturedBody {
  type?: string;
  image?: Record<string, unknown>;
  video?: Record<string, unknown>;
  document?: Record<string, unknown>;
  audio?: Record<string, unknown>;
}
let captured: CapturedBody | null = null;

function okFetch() {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    captured = init?.body ? (JSON.parse(init.body as string) as CapturedBody) : null;
    return {
      ok: true,
      json: async () => ({ messages: [{ id: "wamid.TEST" }] }),
    } as Response;
  });
}

const BASE = {
  phoneNumberId: "test-phone",
  accessToken: "test-token",
  to: "1234567890",
  link: "https://cdn.example.com/file",
} as const;

describe("sendMediaMessage — payload shape", () => {
  beforeEach(() => {
    captured = null;
    vi.stubGlobal("fetch", okFetch());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends image with a caption and no filename", async () => {
    await sendMediaMessage({ ...BASE, kind: "image", caption: "hello", filename: "x.png" });
    expect(captured?.type).toBe("image");
    expect(captured?.image).toEqual({ link: BASE.link, caption: "hello" });
    expect(captured?.image?.filename).toBeUndefined();
  });

  it("sends document with both caption and filename", async () => {
    await sendMediaMessage({
      ...BASE,
      kind: "document",
      caption: "invoice",
      filename: "invoice.pdf",
    });
    expect(captured?.type).toBe("document");
    expect(captured?.document).toEqual({
      link: BASE.link,
      caption: "invoice",
      filename: "invoice.pdf",
    });
  });

  it("sends audio with NO caption and NO filename (Meta rejects both)", async () => {
    await sendMediaMessage({
      ...BASE,
      kind: "audio",
      caption: "should be dropped",
      filename: "voice.ogg",
    });
    expect(captured?.type).toBe("audio");
    expect(captured?.audio).toEqual({ link: BASE.link });
  });

  it("throws when no link is provided", async () => {
    await expect(
      sendMediaMessage({ ...BASE, link: "", kind: "image" }),
    ).rejects.toThrow(/requires a link/);
  });
});

describe("WhatsApp media streaming & host allowlist", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("allows official Meta media hosts and rejects non-Meta or HTTP URLs", () => {
    expect(isAllowedMetaMediaUrl("https://lookaside.fbsbx.com/whatsapp_business/attachments/1")).toBe(true);
    expect(isAllowedMetaMediaUrl("https://scontent.whatsapp.net/v/file.jpg")).toBe(true);
    expect(isAllowedMetaMediaUrl("http://lookaside.fbsbx.com/file")).toBe(false);
    expect(isAllowedMetaMediaUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
  });

  it("streams response body directly when downloading trusted media", async () => {
    const mockStream = new ReadableStream<Uint8Array>();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        body: mockStream,
        headers: new Headers({
          "content-type": "video/mp4",
          "content-length": "1024",
        }),
      }) as Response)
    );

    const result = await openMediaStream({
      downloadUrl: "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1",
      accessToken: "token",
    });

    expect(result.stream).toBe(mockStream);
    expect(result.contentType).toBe("video/mp4");
    expect(result.contentLength).toBe("1024");
  });
});
