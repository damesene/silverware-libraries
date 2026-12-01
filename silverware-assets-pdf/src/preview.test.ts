// @vitest-environment jsdom
// A PDF's preview and the content's scale (Silverware Core's `page.contentScale`): the box follows it as CSS, and the
// page is drawn sharp for the scale it has as it is drawn. pdf.js is stood in for here (it is a file beside the built
// bundle, not beside src/): the scale a page is drawn at is what is checked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page as pageGeometry } from "silverware-core";
import type { PdfPage, PdfTask } from "./pdfjs/load.ts";

const drawn = vi.hoisted(() => [] as number[]);

vi.mock("./pdfjs/load.ts", () => {
  const page = { getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 200 * scale }) } as unknown as PdfPage;
  return {
    screenRatio: () => 1,
    openPdf: async (): Promise<PdfTask> => ({ promise: Promise.resolve({ getPage: async () => page }), destroy: async () => undefined }),
    drawPage: async (_doc: Document, _page: PdfPage, scale: number) => {
      drawn.push(scale);
      return { toBlob: (done: (blob: Blob | null) => void) => done(new Blob(["page"], { type: "image/png" })) } as unknown as HTMLCanvasElement;
    },
  };
});

const { pdfPreview } = await import("./preview.ts");

describe("a PDF's preview and the content's scale", () => {
  // (A file's version answered here, not by the network; the image's URL made here: jsdom makes none)
  beforeEach(() => {
    vi.stubGlobal("fetch", async () => new Response(null, { headers: { etag: "one" } }));
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: () => "blob:page", revokeObjectURL: () => undefined }));
    drawn.length = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pageGeometry.setContentScale(1);
  });

  const preview = (url: string) => pdfPreview(document, url, "doc.pdf", { width: 300, height: 160 }, new AbortController().signal);

  it("is a box that follows the scale as CSS, nothing drawn again", async () => {
    const shown = preview("/box.pdf");
    expect(shown.style.getPropertyValue("--swa-pdf-box-width")).toBe("calc(300px * var(--sw-content-scale, 1))");
    expect(shown.style.getPropertyValue("--swa-pdf-box-height")).toBe("calc(160px * var(--sw-content-scale, 1))");
    await vi.waitFor(() => expect(shown.dataset.swaPdfState).toBe("page"), { timeout: 5_000 });
    pageGeometry.setContentScale(1.5);
    expect(document.documentElement.style.getPropertyValue("--sw-content-scale")).toBe("1.5");
    expect(drawn).toHaveLength(1);
  });

  it("draws its page sharp for the core's scale as it is drawn: twice the box at 1, three times at 1.5", async () => {
    // (The page 100 by 200 points fitted into 300 by 160: 0.8 to a point, times the pixels drawn to one of the box's)
    const first = preview("/a.pdf");
    await vi.waitFor(() => expect(first.dataset.swaPdfState).toBe("page"), { timeout: 5_000 });
    expect(drawn.at(-1)).toBeCloseTo(0.8 * 2);
    pageGeometry.setContentScale(1.5);
    const larger = preview("/b.pdf");
    await vi.waitFor(() => expect(larger.dataset.swaPdfState).toBe("page"), { timeout: 5_000 });
    expect(drawn.at(-1)).toBeCloseTo(0.8 * 3);
  });

  it("reads a scale another script wrote on the root, and none below 1 (a box drawn twice at least)", async () => {
    document.documentElement.style.setProperty("--sw-content-scale", "2");
    // (The core's observer of the root's style tells it within a microtask)
    await vi.waitFor(() => expect(pageGeometry.contentScale.peek()).toBe(2), { timeout: 5_000 });
    const zoomed = preview("/c.pdf");
    await vi.waitFor(() => expect(zoomed.dataset.swaPdfState).toBe("page"), { timeout: 5_000 });
    expect(drawn.at(-1)).toBeCloseTo(0.8 * 4);
    pageGeometry.setContentScale(0.5);
    const smaller = preview("/d.pdf");
    await vi.waitFor(() => expect(smaller.dataset.swaPdfState).toBe("page"), { timeout: 5_000 });
    expect(drawn.at(-1)).toBeCloseTo(0.8 * 2);
  });
});
