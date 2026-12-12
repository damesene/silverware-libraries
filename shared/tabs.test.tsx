// @vitest-environment jsdom
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { TabPanel } from "./tabs.tsx";

afterEach(() => {
  for (const holder of document.body.children) render(null, holder);
  document.body.replaceChildren();
});

const panelOf = (attrs?: Readonly<Record<`data-${string}`, string>>) => {
  const holder = document.body.appendChild(document.createElement("div"));
  render(
    <TabPanel base="x-dialog" prefix="x" id="files" selected="files" class="x-files" {...(attrs ? { attrs } : {})}>
      text
    </TabPanel>,
    holder,
  );
  return holder.firstElementChild as HTMLElement;
};

describe("a tab's panel", () => {
  it("is marked by its tab, its own data attributes beside its marks, none where it has none", () => {
    const plain = panelOf();
    expect([...plain.attributes].map((one) => [one.name, one.value])).toEqual([
      ["class", "x-files x-dialog-panel"],
      ["role", "tabpanel"],
      ["data-x-panel", "files"],
    ]);
    const marked = panelOf({ "data-x-tab": "assets", "data-x-panel": "other" });
    expect([marked.getAttribute("data-x-tab"), marked.getAttribute("data-x-panel"), marked.hidden]).toEqual(["assets", "files", false]);
  });
});
