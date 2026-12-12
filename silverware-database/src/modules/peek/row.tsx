// A property's row in the peek (modules/peek/panel.tsx): its grip (dragged to its place, Alt+↑ ↓), its label (opening
// it in Properties where that module is on), its value as it shows, edited in place as the views edit it (views/editors.tsx
// `ValueEditor`); files dropped or pasted on a value of files added to the item. Drawn by the panel, what it does told
// back to it (`PeekPanel`: the value edited, a move, a drag's start and end).
import { useLayoutEffect, useRef } from "preact/hooks";
import { reorder } from "../../../../shared/drag.ts";
import { formulaOf, isFormula } from "../../domain/formulas/model.ts";
import type { Property } from "../../model/database.ts";
import { ValueEditor } from "../../views/editors.tsx";
import { PropertyIcon, typeIcon, VIEW_ICONS } from "../../views/icons.tsx";
import { takeFiles, uploadInto } from "../../views/takefiles.ts";
import { Value, drawsNothing, missing, pressableValue, problemOf } from "../../views/values.tsx";
import type { PropertiesOffer } from "../properties/index.ts";
import type { EditorHost, PeekPanel, Showing } from "./panel.tsx";

// A grip: six dots, what a property's row is dragged by
const GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>';

/** A button's press taking no focus (a field being edited stays so until what it opens takes the focus): its click not lost to a redraw */
export const keepFocus = (event: MouseEvent) => event.preventDefault();

/** A click's own handler, as el()'s `run` was: its default prevented */
export const run = (act: () => void) => (event: MouseEvent) => {
  event.preventDefault();
  act();
};

type RowProps = {
  readonly panel: PeekPanel;
  readonly shown: Showing;
  readonly property: Property;
  /** The rows' keys as drawn, in their order */
  readonly keys: readonly string[];
  readonly editor: EditorHost;
  readonly properties: PropertiesOffer | undefined;
  /** The view that hides it, where the view it was opened from does */
  readonly hiddenIn: string | undefined;
};

/** A property's row: its grip, its label, its value as it shows, edited in place as the views edit it */
export function PeekRow({ panel, shown, property, keys, editor, properties, hiddenIn }: RowProps) {
  const row = useRef<HTMLDivElement>(null);
  const value = useRef<HTMLDivElement>(null);
  const latest = useRef(editor);
  latest.current = editor;
  const type = editor.type(property);
  const writable = !property.readonly;
  // A value of files: files dropped on its row, or pasted while it has the focus, uploaded and added to the item shown (the
  // row keyed by its type and whether it is read only: one taking files is made so, never unmade)
  useLayoutEffect(() => {
    if (writable && type.look === "media" && value.current) takeFiles(value.current, (given) => uploadInto(latest.current, shown.item, property.key, property.label, given), { paste: true });
  }, []);
  const edit = panel.editedIn(property.key);
  const now = shown.item;
  const check = type.look === "check";
  const shownNothing = !check && drawsNothing(editor, now, property, { files: "small" });
  // (A formula's error: its code shown, why over it, as a table's cell has it)
  const problem = !check && !shownNothing ? problemOf(editor, now, property) : undefined;
  const lacking = missing(editor, now, property);
  const on = now.values[property.key] === true;
  // Its name: opens it in Properties (its name, type, options, required, hidden, removed) where that module is on
  const labelParts = (
    <>
      {PropertyIcon({ looks: panel.looks, property, type, className: "swd-peek-type" })}
      <span class="swd-peek-label-name">{property.label}</span>
      {property.required ? (
        <span class="swd-prop-required" data-testid="swd-prop-required" aria-hidden="true">
          *
        </span>
      ) : null}
      {/* (Hidden in the view it was opened from: an eye struck through after its name, its title saying which view) */}
      {hiddenIn === undefined ? null : <span class="swd-peek-hidden-mark" data-testid="swd-peek-hidden-mark" title={`Hidden in ${hiddenIn}`} role="img" aria-label={`hidden in ${hiddenIn}`} dangerouslySetInnerHTML={{ __html: VIEW_ICONS.hidden }} />}
    </>
  );
  const hiddenSaid = hiddenIn === undefined ? "" : `, hidden in ${hiddenIn}`;
  // (A row's place in a list of keys: the rows' order as drawn before the move, a drag moving the row in the list as it goes)
  const at = (order: readonly string[], index: number) => order[Math.max(0, Math.min(order.length - 1, index))];
  return (
    <div ref={row} class={`swd-peek-row${hiddenIn === undefined ? "" : " swd-peek-hidden"}`} data-testid="swd-peek-row" data-property={property.key}>
      <button
        type="button"
        ref={panel.partRef(`grip:${property.key}`)}
        class="swd-peek-grip" data-testid="swd-peek-grip"
        title="Drag to move (Alt+↑ ↓)"
        aria-label={`Move ${property.label} (Alt+Up, Alt+Down)`}
        dangerouslySetInnerHTML={{ __html: GRIP }}
        onPointerDown={(event) => {
          const dragged = row.current;
          const list = panel.rowsList;
          if (event.button !== 0 || !dragged || !list) return;
          // (No focus moved yet: a field being edited is written, and the panel drawn anew, only once the row is let go)
          event.preventDefault();
          const before = keys;
          // Where it was: put back there as it ends, its drawing's place (the order let go in drawn by the panel)
          const next = dragged.nextSibling;
          panel.dragBegan();
          reorder(event, {
            element: dragged,
            base: "swd-props",
            layer: panel.layer,
            flow: "block",
            containers: () => [list],
            items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > .swd-peek-row")],
            done: (to) => {
              // (The order it was let go in: the row taken out of the order before, put in at the place it ended at)
              const moved = to ? before.filter((one) => one !== property.key) : undefined;
              moved?.splice(to!.index, 0, property.key);
              if (dragged.parentElement === list && dragged.nextSibling !== next) list.insertBefore(dragged, next);
              panel.dragEnded(shown, property.key, moved, to ? at(before, to.index) : undefined);
            },
          });
        }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          const step = event.key === "ArrowUp" ? -1 : 1;
          const shownKeys = new Set(keys);
          // (Its neighbour among the rows shown, in the schema as it is then: a move before may have changed it)
          panel.moveProperty(shown, property.key, (schema) => {
            const order = schema.filter((key) => shownKeys.has(key));
            const from = order.indexOf(property.key);
            return from < 0 ? undefined : at(order, from + step);
          });
        }}
      />
      {properties ? (
        <button
          ref={panel.partRef(`label:${property.key}`)}
          type="button"
          class="swd-peek-label" data-testid="swd-peek-label"
          title={isFormula(property) ? `${property.label} = ${(formulaOf(property.params) ?? "(no formula yet)").replace(/^\s*=\s*/, "")}\nEdit its formula` : `Edit ${property.label} (name, type, options…)`}
          aria-label={`Edit the property ${property.label}${hiddenSaid}`}
          onMouseDown={keepFocus}
          onClick={run(() => panel.openProperty(shown, properties, property.key))}
        >
          {labelParts}
        </button>
      ) : (
        <span class="swd-peek-label" data-testid="swd-peek-label">
          {labelParts}
        </span>
      )}
      <div
        ref={(element) => {
          value.current = element;
          panel.partRef(`value:${property.key}`)(element);
        }}
        class={`swd-peek-value${writable ? "" : " swd-peek-readonly"}${problem ? " swd-invalid" : ""}`} data-testid="swd-peek-value"
        aria-invalid={problem ? "true" : undefined}
        data-key={property.key}
        // (Read only: a group named by its property; written to, a button, below)
        role="group"
        aria-label={property.label}
        title={problem}
        {...(writable
          ? {
              tabIndex: 0,
              role: "button",
              onClick: () => panel.editValue(shown, latest.current, property),
              onKeyDown: (event: KeyboardEvent) => {
                if (event.target !== event.currentTarget || !["Enter", "F2", " "].includes(event.key)) return;
                event.preventDefault();
                panel.editValue(shown, latest.current, property);
              },
            }
          : {})}
      >
        {edit && value.current ? (
          <ValueEditor host={editor} item={edit.item} property={property} anchor={value.current!} onDone={() => panel.valueEnded(shown, edit)} />
        ) : check ? (
          <span class={`swd-peek-check${on ? " swd-on" : ""}`} role="img" aria-label={on ? "Yes" : "No"} dangerouslySetInnerHTML={{ __html: on ? typeIcon("checkbox") : "" }} />
        ) : shownNothing ? (
          <span class={`swd-peek-empty${lacking ? " swd-peek-missing" : ""}`}>{lacking ? "Required" : "Empty"}</span>
        ) : (
          <>
            {Value({ host: editor, item: now, property, files: "small" })}
            {/* A value drawn as a link or as files takes its press, so a pencil after it edits it whatever room is left beside it:
                only a pointer's way, the value itself being the button the keys edit (Enter, F2), its press reaching it */}
            {writable && pressableValue(editor, now, property, { files: "small" }) ? <span class="swd-peek-edit" data-testid="swd-peek-edit" title={`Edit ${property.label}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: VIEW_ICONS.edit }} /> : null}
          </>
        )}
      </div>
    </div>
  );
}
