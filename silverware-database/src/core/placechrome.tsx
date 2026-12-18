// What a place draws around its view (docs/silverware-preact.md, *Steps* 6): its bar (the database's name and how
// many items show, the view's picker, the tools), the filter's panel under it and the body the view is drawn into, by
// Preact. Drawn once by the place (core/place.ts), and again as the state it shows changes (its signals: what each part
// shows and what a press does, read as it is drawn); what the place does after a change is drawn it does once it is
// (core/placetools.ts `drawnNow`). The body is the view's: Preact gives it none of its own children but the place's notes, and draws a new one
// for each drawing of a view (`body`), as the view's contract starts from an element of its own.
import type { ComponentChild, ComponentChildren, Ref } from "preact";
import { useRef } from "preact/hooks";
import type { FilterHint, FilterValue } from "../../../shared/filterhelp.ts";
import { FilterHelp } from "../../../shared/filterhelp.tsx";
import { ICONS } from "./icons.ts";
import type { ToolMenu } from "./placemenu.ts";

/** The view's picker: the views on, the one shown, its menu */
export type PickerShown = {
  readonly shown: { readonly name: string; readonly label: string; readonly icon: string } | undefined;
  readonly title: string;
  readonly disabled: boolean;
  readonly menu: ToolMenu;
};

/** A filter's field: its property, and why what is typed does not read (none: it reads) */
export type FilterField = { readonly key: string; readonly label: string; readonly problem: string | undefined };

/**
 * The help under the filter's field with the focus (docs/archive/silverware-database-filter-helpers.md): its field, its text,
 * its hints and values to tick, and what a press makes the field's text (as typed)
 */
export type FieldHelpShown = {
  readonly key: string;
  readonly text: string;
  readonly hints: readonly FilterHint[];
  readonly values: readonly FilterValue[];
  readonly apply: (text: string) => void;
};

/** What the tools show, and what their presses and fields do */
export type ToolsShown = {
  readonly filter: { readonly conditions: readonly string[]; readonly open: boolean; readonly press: () => void };
  readonly sort: { readonly by: { readonly label: string; readonly direction: "asc" | "desc" } | undefined; readonly menu: ToolMenu };
  readonly undo: { readonly at: { readonly done: number; readonly of: number } | undefined; readonly press: () => void };
  readonly modules: readonly { readonly key: string; readonly icon: string; readonly label: string; readonly pressed?: boolean; readonly ref: (button: HTMLButtonElement | null) => void; readonly press: () => void }[];
  readonly more: ToolMenu;
  readonly fields: readonly FilterField[];
  readonly help: FieldHelpShown | undefined;
  // The panel's element (a focus leaving its fields told as it goes out of it), each field's text (the place's: as typed,
  // or the condition kept) and its element, its fields' events
  readonly panel: Ref<HTMLDivElement>;
  readonly text: (key: string) => string;
  readonly fieldRef: (key: string) => (input: HTMLInputElement | null) => void;
  readonly field: {
    readonly input: (input: HTMLInputElement) => void;
    readonly caret: (input: HTMLInputElement) => void;
    readonly changed: (input: HTMLInputElement) => void;
    readonly blurred: (input: HTMLInputElement, event: FocusEvent) => void;
    readonly key: (input: HTMLInputElement, event: KeyboardEvent) => void;
    readonly focusIn: (event: FocusEvent) => void;
    readonly focusOut: (event: FocusEvent) => void;
  };
};

/** What a place shows: its database's bar and view, or a note alone (no database) */
export type PlaceShown = {
  readonly name: string;
  readonly count: string;
  readonly picker: PickerShown;
  readonly tools: ToolsShown | undefined;
  // A drawing of the view: a body of its own each
  readonly body: number;
  readonly bodyRef: (body: HTMLDivElement | null) => void;
  // The view drawn in it (core/viewframe.tsx), drawn with the body in the same step: nothing sees the body empty
  readonly view: ComponentChild;
};

/** The place's parts, or its notes alone (no database: nothing else); its notes in its view's body, or after it where it draws none now (a failure as it is drawn anew) */
export function PlaceChrome({ shown, notes, inBody }: { readonly shown: PlaceShown | undefined; readonly notes: readonly string[]; readonly inBody: boolean }) {
  if (!shown) return <>{notes.map(Note)}</>;
  const { tools } = shown;
  return (
    <>
      <nav class="swd-place-bar" data-testid="swd-place-bar" aria-label={`${shown.name}: views and tools`}>
        <span class="swd-place-head" data-testid="swd-place-head">
          <span class="swd-place-name" data-testid="swd-place-name" title={shown.name}>
            {shown.name}
          </span>
          <span class="swd-place-count" data-testid="swd-place-count">{shown.count}</span>
        </span>
        <Picker picker={shown.picker} />
        {tools ? <Tools tools={tools} /> : null}
      </nav>
      {tools ? <FilterPanel tools={tools} /> : null}
      <Body key={shown.body} shown={shown}>
        {inBody ? notes.map(Note) : null}
        {shown.view}
      </Body>
      {inBody ? null : notes.map(Note)}
    </>
  );
}

/** The view's body: a drawing of the view's own */
function Body({ shown, children }: { readonly shown: PlaceShown; readonly children: ComponentChildren }) {
  const body = useRef<HTMLDivElement | null>(null);
  // (One ref for its life, as its drawing's: given again on each drawing, it would be told again)
  const ref = useRef<((element: HTMLDivElement | null) => void) | null>(null);
  ref.current ??= (element) => {
    body.current = element;
    shown.bodyRef(element);
  };
  return (
    <div class="swd-place-body" data-testid="swd-place-body" ref={ref.current}>
      {children}
    </div>
  );
}

function Note(text: string, at: number) {
  return (
    <p key={at} class="swd-place-note">
      {text}
    </p>
  );
}

/** A tool's button opening its menu, in its box (the menu lies under it) */
function MenuTool({ menu, ...button }: { readonly menu: ToolMenu; readonly class: string; readonly title?: string; readonly "aria-label"?: string; readonly "data-view"?: string; readonly "aria-disabled"?: "true"; readonly disabled?: boolean; readonly children: ComponentChildren; readonly box?: string }) {
  const { box, children, ...attributes } = button;
  return (
    <span class={box ? `swd-tool-box ${box}` : "swd-tool-box"}>
      <button type="button" {...attributes} aria-haspopup="menu" aria-expanded={menu.expanded.value} ref={menu.at} onClick={(event) => menu.toggle(event.currentTarget)}>
        {children}
      </button>
    </span>
  );
}

function Picker({ picker }: { readonly picker: PickerShown }) {
  const { shown } = picker;
  return (
    <MenuTool menu={picker.menu} box="swd-view-picker-box" class="swd-view-picker" data-testid="swd-view-picker" title={picker.title} data-view={shown?.name} aria-disabled={picker.disabled ? "true" : undefined} disabled={picker.disabled}>
      {shown ? <span class="swd-view-picker-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shown.icon }} /> : null}
      <span class="swd-view-picker-label" data-testid="swd-view-picker-label">{shown?.label ?? "Pick a view"}</span>
      <span class="swd-view-picker-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS.dropdown }} />
    </MenuTool>
  );
}

function Tools({ tools }: { readonly tools: ToolsShown }) {
  const { filter, sort, undo } = tools;
  const n = filter.conditions.length;
  const sortTitle = sort.by ? `Sorted by ${sort.by.label}, ${sort.by.direction === "desc" ? "descending" : "ascending"}` : "Sort (now in the order by hand)";
  const at = undo.at;
  return (
    <span class="swd-tools" data-testid="swd-tools">
      <button
        type="button"
        class={`swd-tool swd-filter-button${n > 0 ? " swd-tool-on" : ""}`} data-testid="swd-filter-button"
        aria-expanded={filter.open}
        title={n ? `Filter: ${filter.conditions.join(", ")}` : "Filter"}
        aria-label={n ? `Filter (${n})` : "Filter"}
        onClick={filter.press}
      >
        <span class="swd-tool-icon" dangerouslySetInnerHTML={{ __html: ICONS.filter }} />
        {n ? <span class="swd-tool-badge">{String(n)}</span> : null}
      </button>
      <MenuTool menu={sort.menu} class={`swd-tool swd-sort-button${sort.by ? " swd-tool-on" : ""}`} data-testid="swd-sort-button" title={sortTitle} aria-label={sortTitle}>
        <span class="swd-tool-icon" dangerouslySetInnerHTML={{ __html: sort.by ? (sort.by.direction === "desc" ? ICONS.down : ICONS.up) : ICONS.sort }} />
        {sort.by ? <span class="swd-tool-text">{sort.by.label}</span> : null}
      </MenuTool>
      <button
        type="button"
        class="swd-tool swd-undo" data-testid="swd-undo"
        title={at ? "Undoing: keep this window open until it is done" : "Undo this database's last change"}
        aria-label="Undo this database's last change"
        aria-busy={!!at}
        onClick={(event) => {
          event.preventDefault();
          undo.press();
        }}
      >
        <span class="swd-tool-icon" dangerouslySetInnerHTML={{ __html: ICONS.undo }} />
        <span class="swd-tool-text swd-undo-progress" hidden={!at?.of}>
          {at?.of ? `${at.done.toLocaleString("en-US")} / ${at.of.toLocaleString("en-US")}` : ""}
        </span>
      </button>
      {tools.modules.map((tool) => (
        <button
          key={tool.key}
          type="button"
          class={`swd-tool${tool.pressed ? " swd-tool-on" : ""}`} data-testid="swd-tool"
          title={tool.label}
          aria-label={tool.label}
          aria-pressed={tool.pressed}
          data-tool={tool.key}
          ref={tool.ref}
          dangerouslySetInnerHTML={{ __html: tool.icon }}
          onClick={(event) => {
            event.preventDefault();
            tool.press();
          }}
        />
      ))}
      <MenuTool menu={tools.more} class="swd-tool swd-more" data-testid="swd-more" title="More" aria-label="More">
        <span class="swd-tool-icon" dangerouslySetInnerHTML={{ __html: ICONS.more }} />
      </MenuTool>
    </span>
  );
}

/**
 * The filter's panel: a field per property, a condition each (Silverware Table's filter syntax). Each field's text is the
 * place's (`text`: as typed, or the condition kept), its events the place's tools'
 */
function FilterPanel({ tools }: { readonly tools: ToolsShown }) {
  const { field } = tools;
  return (
    <div class="swd-filter" data-testid="swd-filter" hidden={!tools.filter.open} ref={tools.panel} onFocusIn={field.focusIn} onFocusOut={field.focusOut}>
      {tools.fields.map((one) => (
        <div key={one.key} class="swd-filter-row">
          <label class="swd-filter-label">
            <span>{one.label}</span>
            <FilterInput tools={tools} one={one} />
          </label>
          {tools.help?.key === one.key ? <FieldHelp help={tools.help} /> : null}
        </div>
      ))}
    </div>
  );
}

/** A filter's field: its text read here, so what is typed draws the field alone (the same text: nothing changes) */
function FilterInput({ tools, one }: { readonly tools: ToolsShown; readonly one: FilterField }) {
  const { field } = tools;
  return (
    <input
      type="text"
      placeholder="any"
      data-key={one.key}
      aria-label={`Filter ${one.label}`}
      class={one.problem ? "swd-invalid" : undefined}
      title={one.problem ?? ""}
      value={tools.text(one.key)}
      ref={tools.fieldRef(one.key)}
      onInput={(event) => field.input(event.currentTarget)}
      onKeyUp={(event) => field.caret(event.currentTarget)}
      onMouseUp={(event) => field.caret(event.currentTarget)}
      onSelect={(event) => field.caret(event.currentTarget)}
      onChange={(event) => field.changed(event.currentTarget)}
      onBlur={(event) => field.blurred(event.currentTarget, event)}
      onKeyDown={(event) => field.key(event.currentTarget, event)}
    />
  );
}

/**
 * A field's help, in its row under it (in the flow: floated, it lay over the fields under it, which a finger could not
 * reach then), beside the field's label (in it, a press on a value's name was taken by both labels). Its presses take no
 * focus: the field keeps it, as a blur writes the block
 */
function FieldHelp({ help }: { readonly help: FieldHelpShown }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press on the help keeps the field's focus, nothing of its own
    <div class="swd-filter-help" data-testid="swd-filter-help" onMouseDown={(event) => event.preventDefault()}>
      <FilterHelp base="swd" text={help.text} hints={help.hints} values={help.values} apply={help.apply} holdFocus />
    </div>
  );
}
