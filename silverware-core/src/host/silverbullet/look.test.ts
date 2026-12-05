// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { editorSampleLook, lookSideOf, textLook } from "./look.ts";
import { pageLook } from "../../look.ts";

afterEach(() => {
  document.body.replaceChildren();
  document.head.replaceChildren();
});

/** SilverBullet's editor as it is in the page: its content in its scroller, its rules in the page */
function page(rules: string): HTMLElement {
  document.head.append(Object.assign(document.createElement("style"), { textContent: rules }));
  document.body.innerHTML = '<div id="sb-main"><div class="cm-editor"><div class="cm-scroller"><div class="cm-content" style="--editor-column: 9px"></div></div></div></div>';
  return document.querySelector<HTMLElement>(".cm-scroller")!;
}

describe("the page's editor's look, sampled", () => {
  it("reads what SilverBullet's editor's rules give its headings, strong text, code and rule, its sizes in em, the sample taken out again", () => {
    const scroller = page(`
      #sb-main .cm-editor .sb-line-h1 { font-size: 25px; padding-top: 2px; }
      #sb-main .cm-editor .sb-h1 { color: rgb(1, 2, 3); }
      #sb-main .cm-editor .sb-strong { font-weight: 900; }
      #sb-main .cm-editor .sb-code { background-color: rgb(4, 5, 6); }
      #sb-main .cm-editor .sb-line-fenced-code { padding-left: 16px; }
    `);
    const look = editorSampleLook(document);
    // (A font's size in em of the text round it, 16 px; the rest in em of its own: a heading's 25 px)
    expect(look.heading1).toMatchObject({ "font-size": "1.5625em", "padding-top": "0.08em", color: "rgb(1, 2, 3)" });
    expect(look.strong).toEqual({ "font-weight": "900" });
    expect(look.inlineCode).toMatchObject({ "background-color": "rgb(4, 5, 6)" });
    expect(look.codeBlock).toMatchObject({ "padding-left": "1em" });
    expect(look.rule).toBeUndefined();
    expect(scroller.children).toHaveLength(1);
  });

  it("reads a rule's line only where the page draws one", () => {
    page("#sb-main .cm-editor .sb-line-hr { border-top: 1px solid red; margin-top: 1em; }");
    expect(editorSampleLook(document).rule).toMatchObject({ "border-top-width": "1px", "margin-top": "1em" });
  });

  it("reads none where SilverBullet's editor is not there", () => {
    expect(editorSampleLook(document)).toEqual({});
  });
});

describe("the page's text, for a panel beside the page", () => {
  it("is its content's font, its column and its content's scale (a panel's files zoomed as its text is)", () => {
    document.body.innerHTML = '<div id="sb-main"><div class="cm-editor"><div class="cm-content" style="font-size: 30px; --editor-column: 9px; --sw-content-scale: 1.6"></div></div></div>';
    expect(textLook(document)).toMatchObject({ "font-size": "30px", "--editor-column": "9px", "--sw-content-scale": "1.6" });
  });

  it("is none where the editor is not there", () => {
    expect(textLook(document)).toBeUndefined();
  });
});

describe("the page's look, one per window", () => {
  /** The page's look over SilverBullet's page, its reads and renders counted */
  function counted() {
    page("#sb-main .cm-editor .sb-strong { font-weight: 900; } li input { width: 13px; }");
    const side = lookSideOf(document);
    const counts = { editor: 0, text: 0, rendered: 0 };
    const made = pageLook(
      { ...side, editor: () => (counts.editor++, side.editor()), text: () => (counts.text++, side.text()) },
      async () => (counts.rendered++, '<ul><li><input type="checkbox"> a</li></ul>'),
    );
    return { ...made, counts };
  }

  it("samples the look once a load, however many ask (two plugins' fields, a panel), read where each asks", async () => {
    const { look, loading, counts } = counted();
    const cell = document.createElement("div");
    document.body.append(cell);
    const [inPage, inCell] = await Promise.all([look.at(), look.at(cell)]);
    expect(inPage?.checkbox).toMatchObject({ width: "13px" });
    expect(inCell?.strong).toEqual({ "font-weight": "900" });
    expect(look.editor().strong).toEqual({ "font-weight": "900" });
    look.text();
    look.text();
    expect(counts).toEqual({ editor: 1, text: 1, rendered: 1 });
    // A load of Space Lua: rendered once again, as first asked
    loading();
    await look.at();
    await look.at(cell);
    expect(counts.rendered).toBe(2);
    // (A place taken out of the page meanwhile: nothing read there)
    cell.remove();
    expect(await look.at(cell)).toBeUndefined();
  });

  it("tells who follows it once the theme is switched, and reads the look again once a style changes", async () => {
    const { look, counts } = counted();
    let told = 0;
    const stop = look.onChanged(() => told++);
    look.editor();
    document.documentElement.setAttribute("data-sb-scheme", "dark");
    await vi.waitFor(() => expect(told).toBe(1));
    // A style's rules changed (nothing its fingerprint counts): read again, as told
    document.head.querySelector("style")!.textContent += " .x { color: red; }";
    await vi.waitFor(() => expect(told).toBe(2));
    look.editor();
    expect(counts.editor).toBe(2);
    // The page's name written into the title as a page opens, a style's text written again as it was (Silverware
    // Table's hidden header tags, as its tables change): no change of its look
    document.title = "Another page";
    const style = document.head.querySelector("style")!;
    style.textContent = String(style.textContent);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(told).toBe(2);
    look.editor();
    expect(counts.editor).toBe(2);
    stop();
    document.documentElement.removeAttribute("data-sb-scheme");
  });

  it("reads the look again as asked once the page's text is drawn otherwise (a zoom), before any watcher is told", () => {
    const { look, counts } = counted();
    look.text();
    document.querySelector<HTMLElement>(".cm-content")!.style.fontSize = "30px";
    expect(look.text()).toMatchObject({ "font-size": "30px" });
    expect(counts.text).toBe(2);
  });

  it("renders nothing and reads nothing where the host gives no page", async () => {
    let rendered = 0;
    const { look } = pageLook(undefined, async () => (rendered++, undefined));
    expect(look.editor()).toEqual({});
    expect(look.text()).toBeUndefined();
    expect(await look.at()).toBeUndefined();
    // (Not rendered: rendered again next time)
    await look.at();
    expect(rendered).toBe(2);
  });
});
