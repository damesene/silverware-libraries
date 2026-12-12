// The formulas module's Functions dialog (Excel's Insert Function): every
// function formulas can call, built-in and custom, found by its name or what
// it does and by group, each with its syntax, what it does and an example.
// The one picked goes into the formula being edited (Insert, Enter, a double
// click); the dialog is the core's (ModelHost.openDialog), so the cell editor
// stays open behind it.
//
// Drawn by Preact once, from its state (the group, the functions found, the one picked: signals its parts read;
// docs/silverware-preact.md, *State in an island*); the search field's text the browser's.
import { batch, computed, signal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Dialog, ModelHost } from "../core/feature.ts";
import { Part } from "../../../shared/part.tsx";
import { type AnyFunction, findFunctions, FUNCTION_CATEGORIES, type FunctionCategory } from "silverware-core/formulas";

type Group = FunctionCategory | "custom" | undefined;

export class FunctionDialog {
  private dialog: Dialog | undefined;

  constructor(private readonly host: ModelHost) {}

  /**
   * Opens the dialog, over a dialog open (a view's, whose formula it is for); `formula`: the formula being
   * edited (the caret marked), `insert` gets the name picked
   */
  open(formula: string, insert: (name: string) => void): void {
    const group = signal<Group>(undefined);
    let query = "";
    const found = signal<readonly AnyFunction[]>([]);
    const picked = signal(0);
    // (The option picked, as the search field says it)
    const pickedId = computed(() => (found.value.length ? `swt-functions-option-${picked.value}` : undefined));
    let search: HTMLInputElement | null = null;

    const choose = (index: number) => {
      const f = found.peek()[index];
      if (!f) return;
      this.close();
      insert(f.name);
    };
    // The functions found for the text and the group, the first picked
    const find = () =>
      batch(() => {
        found.value = findFunctions(query, group.peek());
        picked.value = 0;
      });
    const pick = (index: number) => {
      picked.value = index;
    };

    // The groups that have functions, All first, Custom last
    const all = findFunctions("");
    const present: Group[] = [
      undefined,
      ...(Object.keys(FUNCTION_CATEGORIES) as FunctionCategory[]).filter((c) => all.some((f) => f.category === c)),
      ...(all.some((f) => f.category === undefined) ? (["custom"] as const) : []),
    ];

    // The list, the one picked scrolled into it as anything changes
    function List() {
      const list = useRef<HTMLDivElement>(null);
      const now = picked.value;
      useLayoutEffect(() => {
        const box = list.current;
        const option = box?.children[now] as HTMLElement | undefined;
        if (box && option) box.scrollTop = Math.max(Math.min(box.scrollTop, option.offsetTop), option.offsetTop + option.offsetHeight - box.clientHeight);
      });
      return (
        <div ref={list} id="swt-functions-list" class="swt-functions-list" role="listbox" aria-label="Functions">
          {found.value.map((f, i) => (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: picked by the keys of the search field, the combobox whose active descendant it is
            <div key={f.name} id={`swt-functions-option-${i}`} class="swt-functions-option" role="option" aria-selected={i === now} onClick={() => pick(i)} onDblClick={() => choose(i)}>
              <code class="">{f.name}</code>
              <span class="">{f.description.split(/(?<=\.)\s/)[0]!}</span>
            </div>
          ))}
          {found.value.length === 0 ? <p class="swt-functions-none">No function matches</p> : null}
        </div>
      );
    }

    function Detail() {
      const f = found.value[picked.value];
      return (
        <div class="swt-functions-detail">
          {f ? (
            <>
              <h3 class="swt-functions-name">{f.name}</h3>
              <code class="swt-functions-syntax">{f.syntax}</code>
              {f.description ? <p class="swt-functions-description">{f.description}</p> : null}
              {f.example ? (
                <div class="swt-functions-example">
                  <span class="swt-functions-label">Example</span>
                  <code class="">{f.example}</code>
                </div>
              ) : null}
              <p class="swt-functions-group-name">{f.category ? FUNCTION_CATEGORIES[f.category] : "Custom function"}</p>
            </>
          ) : null}
        </div>
      );
    }

    find();
    const body = () => (
        <div class="swt-functions">
          {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: a combobox, its role given past JSX's types (below), which Biome does not read */}
          <input
            ref={(input) => void (search = input)}
            class="swt-functions-search"
            type="search"
            placeholder="Search by name or what it does"
            aria-label="Search functions"
            // (The list's combobox, WAI-ARIA's: the list shown with it, the function picked its active descendant. Its
            // `role` as the core's side panel has it: JSX's types allow a search field the role with a `list` alone)
            {...({ role: "combobox" } as object)}
            aria-autocomplete="list"
            aria-controls="swt-functions-list"
            aria-expanded="true"
            aria-activedescendant={pickedId}
            onInput={(event) => {
              query = event.currentTarget.value;
              find();
            }}
            // The list's keys stay in the search field: ↑ ↓ pick, Enter inserts
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                pick(Math.max(0, Math.min(found.peek().length - 1, picked.peek() + (event.key === "ArrowDown" ? 1 : -1))));
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(picked.peek());
              }
            }}
          />
          <div class="swt-functions-groups" role="group">
            {present.map((g) => (
              <button
                key={g ?? ""}
                class="swt-functions-group"
                type="button"
                aria-pressed={g === group.value}
                onClick={() => {
                  group.value = g;
                  find();
                  search?.focus();
                }}
              >
                {g === undefined ? "All" : g === "custom" ? "Custom" : FUNCTION_CATEGORIES[g]}
              </button>
            ))}
          </div>
          <div class="swt-functions-main">
            <List />
            <Detail />
          </div>
        </div>
    );
    // (Its buttons, and how many functions are found, as they change)
    const foot = () => {
      const count = found.value.length;
      return (
        <div class="swt-functions-foot">
          <span class="swt-dialog-note">{`${count} ${count === 1 ? "function" : "functions"}`}</span>
          <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => this.close()}>
            Cancel
          </button>
          <button class="swt-dialog-primary" data-testid="swt-dialog-primary" type="button" disabled={!found.value[picked.value]} onClick={() => choose(picked.peek())}>
            Insert
          </button>
        </div>
      );
    };
    this.dialog = this.host.openDialog({
      title: "Functions",
      subtitle: formula,
      className: "swt-functions-dialog",
      above: true,
      content: <Part part={body} />,
      footer: <Part part={foot} />,
      closed: () => {
        this.dialog = undefined;
      },
    });
    (search as HTMLInputElement | null)?.focus({ preventScroll: true });
  }

  close(): void {
    this.dialog?.close();
  }
}
