// @vitest-environment jsdom
// The pivot's dialog: the form drawn anew as a field is picked keeps the focus on the field of its key (its elements
// known by refs), Another page… focuses the page's field, Insert hands the definition over.
import { afterEach, describe, expect, it, vi } from "vitest";
import { tableDialogs } from "../core/dialog.ts";
import type { ModelHost } from "../core/feature.ts";
import type { PivotDefinition } from "../pivot/definition.ts";
import { fieldsOf } from "../pivot/fields.ts";
import { openPivotDialog } from "./pivotdialog.tsx";

const SALES = { name: "sales", columns: ["Region", "Date", "Amount"] };

function opened(readPage?: (page: string) => Promise<readonly { name: string; columns: readonly string[] }[] | string>) {
  const submitted: PivotDefinition[] = [];
  const dialogs = tableDialogs(document);
  const host = { doc: document, openDialog: (options: Parameters<ModelHost["openDialog"]>[0]) => dialogs.open(options) } as unknown as ModelHost;
  const dialog = openPivotDialog(host, {
    sources: [SALES],
    ...(readPage ? { readPage } : {}),
    fields: fieldsOf({ source: "sales", rows: ["Region"], columns: [], values: ["SUM([@Amount])"], sort: [], totals: "both" }),
    // (A table: a preview that does not read keeps Insert off)
    preview: () => ({ columns: [{ id: "region", header: "Region", numeric: false }], body: [["North"]], totalRow: false, totalColumns: 0 }),
    submit: (definition) => void submitted.push(definition),
    submitLabel: "Insert",
  });
  return { dialog, submitted };
}

const field = <T extends HTMLElement = HTMLSelectElement>(label: string) => document.querySelector<T>(`[aria-label="${label}"]`);
const pick = (select: HTMLSelectElement, value: string) => {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the pivot's dialog", () => {
  it("keeps the focus on a field picked as the form is drawn anew from it", async () => {
    opened();
    await vi.waitFor(() => expect(field("Row 1 grouping")).not.toBeNull());
    const grouping = field("Row 1 grouping")!;
    grouping.focus();
    pick(grouping, "year");
    // (The row a formula's of a column by year now, its form drawn anew: the field of the same key focused)
    await vi.waitFor(() => expect(field("Row 1 grouping")?.value).toBe("year"));
    await vi.waitFor(() => expect((document.activeElement as HTMLElement | null)?.getAttribute("aria-label")).toBe("Row 1 grouping"));
  });

  it("focuses the page's field as Another page is picked for the source", async () => {
    opened(async () => [SALES]);
    await vi.waitFor(() => expect(field("Source")).not.toBeNull());
    const source = field("Source")!;
    const another = [...source.options].find((option) => option.value !== "sales" && option.value.startsWith("\u0000"));
    expect(another).toBeDefined();
    pick(source, another!.value);
    await vi.waitFor(() => expect((document.activeElement as HTMLElement | null)?.getAttribute("aria-label")).toBe("Source page"));
  });

  it("hands the definition over as it is inserted", async () => {
    const { submitted } = opened();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="swt-dialog-primary"]')).not.toBeNull());
    pick(field("Row 1 grouping")!, "year");
    await vi.waitFor(() => expect(field("Row 1 grouping")?.value).toBe("year"));
    document.querySelector<HTMLButtonElement>('[data-testid="swt-dialog-primary"]')!.click();
    await vi.waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({ source: "sales", rows: ["YEAR([@Region])"], values: ["SUM([@Amount])"] });
  });
});
