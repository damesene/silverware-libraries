// The keys the items keep that the properties' dialog's schema has none of (modules/properties/dialog.tsx), on a screen
// of their own, read only as it is asked for: each with how many items keep it and a few of their values, a type (the one
// they look like first), Add and Remove from pages. Drawn from what the dialog gives, its presses told back.
import type { ComponentChildren, Ref } from "preact";
import { Button } from "../../../../shared/button.tsx";
import type { LooseProperty } from "../../core/core.ts";
import type { PropertyType } from "../../domain/types/type.ts";

const BASE = "swd-settings";
const BACK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m10 4-4 4 4 4"/></svg>';

/** The keys the items keep that the schema has none of, as their screen shows them (read then; undefined: being read), the type picked for each */
export type Loose = { readonly list: readonly LooseProperty[] | undefined; readonly types: Map<string, string> };

type LooseProps = {
  readonly loose: Loose;
  readonly types: { all(): readonly PropertyType[] };
  readonly noun: { readonly one: string; readonly many: string };
  /** The keys of the properties the draft adds: left out (added on Save) */
  readonly drafted: ReadonlySet<string>;
  /** The ref of a part (`loose-back`, `loose-add:<key>`): what the dialog focuses */
  readonly partRef: (part: string) => Ref<HTMLButtonElement>;
  readonly back: () => void;
  /** A key added to the draft as a property of the type picked */
  readonly add: (one: LooseProperty, type: string) => void;
  /** A key taken off the items keeping it (shown first) */
  readonly remove: (one: LooseProperty) => void;
};

/** The types offered for a property of the user's (not those only the system's properties have) */
const offered = (all: readonly PropertyType[]) => all.filter((one) => one.offered !== false);

/** The keys outside the schema, each with Add and Remove from pages, or what is said where there are none (yet) */
export function LooseScreen({ loose, types, noun, drafted, partRef, back, add, remove }: LooseProps) {
  const head = (
    <div class="swd-loose-head">
      <Button
        class="swd-loose-back" data-testid="swd-loose-back"
        html={BACK}
        title="Back to the properties"
        aria-label="Back to the properties"
        buttonRef={partRef("loose-back")}
        run={back}
      />
      <span class="swd-loose-title">Values outside the database</span>
    </div>
  );
  const hint = <p class={`${BASE}-hint`}>{`Keys the items keep in their ${noun.many} that no property of the database is: a property removed with its values kept, a key typed in a ${noun.one} or another tool's.`}</p>;
  const screen = (children: ComponentChildren) => (
    <div class="swd-loose">
      {head}
      {hint}
      {children}
    </div>
  );
  if (!loose.list) return screen(<p class="swd-loose-reading">Reading the items…</p>);
  // (Those added to the draft already left out: added on Save)
  const list = loose.list.filter((one) => !drafted.has(one.key));
  if (!list.length) return screen(<p class="swd-loose-none" data-testid="swd-loose-none">{loose.list.length ? "Every key the items keep is a property of the database, or added to it on Save." : "Every key the items keep is a property of the database."}</p>);
  return screen(
    <div class="swd-loose-list" role="list" aria-label="Values outside the database">
      {list.map((one) => (
        <div key={one.key} class="swd-loose-row" data-testid="swd-loose-row" role="listitem" data-key={one.key}>
          <span class="swd-loose-key">
            <code>{one.key}</code>
            <span class="swd-loose-count">{one.items === 1 ? "1 item" : `${one.items} items`}</span>
          </span>
          <span class="swd-loose-samples" title={one.samples.join(", ")}>
            {one.samples.join(", ")}
          </span>
          <span class="swd-loose-actions">
            {/* (Its type picked kept as the screen's: what Add makes) */}
            <select class="swd-loose-type" data-testid="swd-loose-type" aria-label={`Type of ${one.key}`} onChange={(event) => void loose.types.set(one.key, event.currentTarget.value)}>
              {offered(types.all()).map((t) => (
                <option key={t.name} value={t.name} selected={t.name === (loose.types.get(one.key) ?? one.type)}>
                  {t.label}
                </option>
              ))}
            </select>
            <Button
              buttonRef={partRef(`loose-add:${one.key}`)}
              class="swd-loose-add" data-testid="swd-loose-add"
              title={`Add ${one.key} as a property: its values shown again once saved`}
              // (A select taking its values as its options, several where they are lists: none refused as it is added)
              run={() => add(one, loose.types.get(one.key) ?? one.type)}
            >
              Add
            </Button>
            <Button class="swd-loose-remove" data-testid="swd-loose-remove" title={`Take ${one.key} off the items keeping it (shown first)`} run={() => remove(one)}>
              {`Remove from ${noun.many}`}
            </Button>
          </span>
        </div>
      ))}
    </div>,
  );
}
