// A type's icon in every form a definition's icon takes (shared/icons.tsx), and an image by its prefix: url:, data:, file:.
import { afterEach, describe, expect, it } from "vitest";
import type { Icons } from "../../../shared/icons.tsx";
import { iconHtml, iconImage, iconMarkup, takeFileUrl, takeIcons } from "./definedicons.ts";

const icons: Icons = { markup: (value, base) => `<i class="${base}-icon">${value}</i>`, text: (value) => value, pick: () => () => {} };

afterEach(() => {
  takeIcons(undefined);
  takeFileUrl((path) => path);
});

describe("a type's icon", () => {
  it("is SVG's text as it is, an icon of a set or a text of any length by Silverware Icons, an image's address only after image:", () => {
    takeIcons(icons);
    expect(iconMarkup("<svg></svg>")).toBe("<svg></svg>");
    expect(iconMarkup("lucide:file-text")).toBe('<i class="swa-defined-icon">lucide:file-text</i>');
    expect(iconMarkup("📄")).toBe('<i class="swa-defined-icon">📄</i>');
    // (No length rule: a word of five letters and more is text, not an address)
    expect(iconMarkup("Report")).toBe('<i class="swa-defined-icon">Report</i>');
    expect(iconMarkup("Library/me/icon.svg")).toBe('<i class="swa-defined-icon">Library/me/icon.svg</i>');
    // An image only by its prefix: on the web, inline, a file of the space
    expect([iconMarkup("url:https://example.org/icon.png"), iconImage("url:https://example.org/icon.png")]).toEqual([undefined, "https://example.org/icon.png"]);
    expect([iconMarkup("data:image/png;base64,iVBORw0KGgo="), iconImage(" data:image/png;base64,iVBORw0KGgo=")]).toEqual([undefined, "data:image/png;base64,iVBORw0KGgo="]);
    expect([iconMarkup("file:Library/icons/word.png"), iconImage("file:Library/icons/word.png")]).toEqual([undefined, "Library/icons/word.png"]);
    expect([iconImage("lucide:file-text"), iconImage("Report"), iconImage("image:Library/icons/word.png")]).toEqual([undefined, undefined, undefined]);
  });

  it("is drawn by the API taken last, not the one of when it was defined", () => {
    expect(iconMarkup("📄")).toBe('<span class="swa-defined-icon">📄</span>');
    takeIcons(icons);
    expect(iconMarkup("📄")).toBe('<i class="swa-defined-icon">📄</i>');
  });

  it("given as a file of the space is that file from the space's root, as the host serves it, whatever the page", () => {
    // (SilverBullet's: .fs/ under its <base href="/">, the binding's documentUrl)
    takeFileUrl((path) => `.fs/${path}`);
    expect([iconImage("file:Library/icons/word.png"), iconImage("file:/Library/icons/word.png"), iconImage("file: ")]).toEqual([".fs/Library/icons/word.png", ".fs/Library/icons/word.png", undefined]);
  });

  it("is markup whatever its form, where a dialog draws it as markup (the insert dialog, an upload's progress)", () => {
    takeIcons(icons);
    expect(iconHtml("<svg></svg>")).toBe("<svg></svg>");
    expect(iconHtml("📄")).toBe('<i class="swa-defined-icon">📄</i>');
    expect(iconHtml('url:https://example.org/a.png?x="1"')).toBe('<img src="https://example.org/a.png?x=&quot;1&quot;" alt="" width="16" height="16">');
    // (A prefix with no address: nothing, no broken image)
    expect([iconHtml("url:"), iconHtml("file:/")]).toEqual(["", ""]);
  });
});
