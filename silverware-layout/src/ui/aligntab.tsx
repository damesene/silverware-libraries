// The Alignment tab of the settings dialog (docs/archive/silverware-layout-align.md): where each kind of widget stands where
// it says nothing itself, a row per kind of the providers registered (a medium's preview and a file shown full, a table, a
// chart), each a pick list, its kind's own default named. A widget's own (its handle's menu) wins. Saved on Save, as
// every tab. Drawn by the dialog (Preact) from its state, the value picked in each row (a signal: the dialog's Save
// follows it).
import { signal } from "@preact/signals";
import type { LayoutAlign, LayoutKind } from "../../../shared/layout.ts";
import { ALIGN_NAMES, ALIGNS } from "../model/settings.ts";
import type { DialogTabPart } from "./pagedialog.tsx";

const OWN_DEFAULT = "";

/** A kind of widget as the tab lists it: its key (`<provider>/<kind>`), its name, its own default */
export type AlignKind = { readonly key: string; readonly kind: LayoutKind };

export function alignTab(kinds: readonly AlignKind[], alignments: Readonly<Record<string, LayoutAlign>>, save: (alignments: Readonly<Record<string, LayoutAlign>>) => Promise<string | undefined>): DialogTabPart {
  // Each row's value picked (its kind's own default: none)
  const picked = signal<ReadonlyMap<string, string>>(new Map(kinds.map(({ key, kind }) => [key, alignments[key] && alignments[key] !== (kind.align ?? "center") ? alignments[key] : OWN_DEFAULT] as const)));
  // (The saved ones of kinds not shown, their plugin not registered now, kept: saving the rows shown takes none of them off)
  const current = (): Readonly<Record<string, LayoutAlign>> => {
    const kept = Object.entries(alignments).filter(([key]) => !picked.value.has(key));
    return Object.fromEntries([...kept, ...[...picked.value].filter(([, value]) => value !== OWN_DEFAULT).map(([key, value]) => [key, value as LayoutAlign] as const)]);
  };
  const was = JSON.stringify(current());
  return {
    id: "alignment",
    title: "Alignment",
    class: "swl-align",
    view: () => (
      <>
        <p class="swl-align-note">Default alignment for each kind of widget. An alignment set in a widget's own menu overrides it.</p>
        {kinds.length ? (
          kinds.map(({ key, kind }) => {
            const own = kind.align ?? "center";
            return (
              <label key={key} class="swl-align-row">
                <span class="swl-align-name">{kind.name}</span>
                <select
                  class="swl-align-select"
                  aria-label={`${kind.name}: where it stands`}
                  value={picked.value.get(key)}
                  onChange={(event) => (picked.value = new Map(picked.peek()).set(key, event.currentTarget.value))}
                >
                  <option value={OWN_DEFAULT}>{`${ALIGN_NAMES[own]} (default)`}</option>
                  {ALIGNS.filter((align) => align !== own).map((align) => (
                    <option key={align} value={align}>
                      {ALIGN_NAMES[align]}
                    </option>
                  ))}
                </select>
              </label>
            );
          })
        ) : (
          <p class="swl-align-note">No installed plugin has widgets to align.</p>
        )}
      </>
    ),
    changed: () => JSON.stringify(current()) !== was,
    save: () => save(current()),
  };
}
