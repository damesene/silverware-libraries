// The properties' dialog: a database's schema as a list, as Notion shows it, a
// property a row (its grip, its type's icon, its name, its type), dragged to its
// place (or Alt+↑ ↓ on its grip); a press on a row opens it: its name, icon,
// type, a select's options (a list: each its grip, its color, its name, ×; one
// added), required, its name in views, locked and its key under Advanced,
// Remove. Every change is the dialog's draft (a property changed marked in the
// list) until Save at its foot, which hands the draft to the core as one edit
// (`editSchema`): one transaction, shown first where it changes items or the
// views of it (how many items, which values are kept as they are), written
// whole, undone as one. Cancel, Esc or × ask first where the draft holds
// changes. The values outside the database have a screen of their own.
//
// Drawn by Preact in Silverware Core's dialog (docs/silverware-preact.md, *State in an island*): its body and its foot
// `Part`s of the dialog's tree, drawn from its state in signals as it changes (the draft, a list made anew at each
// change of it, its entries changed in place; what is open, said, proposed). `fromDraft` is a drawing from the draft
// anew, as every change but a text typed was before: the pickers closed, the details drawn from the draft as it is then
// (`drawnFrom`: what a text typed changes shows in its row's head and the foot alone, as before), every element kept that
// is still there, the focus where it was (put back once drawn, `afterDrawn`, where a drawing took it away). Its elements
// are known by refs (`parts`), never looked for. A field's text is the browser's (typed, it stays), but the new
// property's name (the dialog's, as a system property picked names it); the draft made anew (`epoch`: opened, followed)
// draws every field anew. shared/'s controls (switches, the segments, a formula's field) are components it draws.
import { Fragment } from "preact";
import { signal } from "@preact/signals";
import { afterDrawn } from "../../../../shared/afterdrawn.ts";
import { Part } from "../../../../shared/part.tsx";
import { typeOf } from "../../domain/listing.ts";
import { systemKind, systemProperties } from "../../domain/system.ts";
import { calculated, paramsKept } from "../../domain/calculated.ts";
import { formulaCompletion, formulaFunctionHelp, validateTypedFormula } from "../../domain/formulas/help.ts";
import { formulaOptions } from "../../domain/formulas/options.ts";
import { FormulaField, type FormulaHelpers } from "../../../../shared/formulafield.tsx";
import { formulaErrorsSaid } from "../../domain/formulas/calculate.ts";
import { FormulaDetails } from "./formula.tsx";
import { Segments, Switch } from "../../../../shared/controls.tsx";
import { type Dialogs, type Overlay, overlays } from "silverware-core";
import { reorder } from "../../../../shared/drag.ts";
import type { ItemConflict, Proposal, Refused, Result, SchemaEdit } from "../../core/core.ts";
import { labelOfKey } from "../../domain/loose.ts";
import { builtProperty, draftChanged, type Entry, entryChanged, optionDrafts, type OptionDraft, schemaEditOf, sortedKeys } from "./draft.ts";
import { type Loose, LooseScreen } from "./loose.tsx";
import { type Review, ReviewScreen } from "./review.tsx";
import type { ModuleHost } from "../../core/module.ts";
import { OPTION_COLORS, type OptionColor } from "../../domain/types/options.ts";
import type { PropertyType } from "../../domain/types/type.ts";
import type { Database, Item, Property } from "../../model/database.ts";
import { ownIcon, PropertyIcon } from "../../views/icons.tsx";
import { IconChoice, Popover } from "../../views/popover.tsx";
import { OptionPill, Pill } from "../../views/values.tsx";
import { CHEVRON_RIGHT } from "../../../../shared/glyphs.ts";
import type { ComponentChildren, TargetedEvent } from "preact";
import { Button } from "../../../../shared/button.tsx";

/** An ARIA state's value */
const aria = (on: boolean): "true" | "false" => (on ? "true" : "false");

// A system property's choice among the new property's types: `system:<kind>`
const SYSTEM_PREFIX = "system:";

/** The types offered for a property of the user's (not those only the system's properties have) */
const offered = (all: readonly PropertyType[]) => all.filter((one) => one.offered !== false);

/** A list of types to pick from: those of typed values, then apart under Calculated those whose values are calculated (a formula) */
function typeChoices(all: readonly PropertyType[], selected: string) {
  const option = (one: PropertyType) => (
    <option key={one.name} value={one.name} selected={one.name === selected}>
      {one.label}
    </option>
  );
  const typed = offered(all).filter((one) => !calculated({ type: one.name }));
  const calculatedOnes = offered(all).filter((one) => calculated({ type: one.name }));
  return (
    <>
      {typed.map(option)}
      {calculatedOnes.length ? <optgroup label="Calculated">{calculatedOnes.map(option)}</optgroup> : null}
    </>
  );
}

// The settings dialog's look: the same rows, cards and switches
const BASE = "swd-settings";
const CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

const isRefused = (result: Result | Proposal | Refused): result is Refused => "problem" in result;

// A grip: six dots, what a row is dragged by
const GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>';
const CHEVRON = CHEVRON_RIGHT;
const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';

/** An option's colors open under its row: the option it picks for, its color as the palette opened, the stack's overlay */
type PaletteOpen = { readonly entry: string; readonly draft: OptionDraft; readonly option: string; readonly given: OptionColor | undefined; readonly part: string; overlay?: Overlay };

/** The options a property's formula gives the items as they are, as shown under its field: none shown yet, an error, or the options */
type Given = { readonly error: string } | { readonly options: readonly string[]; readonly property: Property } | undefined;

export class PropertiesDialog {
  private readonly dialogs: Dialogs;
  // What the dialog shows, in signals (a change draws it): each read and set by its accessor below, the draft the list of
  // its entries (`draft`, a new list at each change: `publish`)
  private readonly state = {
    said: signal<string | undefined>(undefined),
    invalid: signal<ReadonlySet<OptionDraft> | undefined>(undefined),
    iconOpen: signal<string | undefined>(undefined),
    palette: signal<PaletteOpen | undefined>(undefined),
    database: signal<Database | undefined>(undefined),
    draft: signal<Entry[]>([]),
    added: signal(0),
    epoch: signal(0),
    drawnFrom: signal<{ readonly count: number; readonly as: ReadonlyMap<string, Property> }>({ count: 0, as: new Map() }),
    optionTyped: signal<ReadonlyMap<string, boolean>>(new Map()),
    given: signal<ReadonlyMap<string, Given>>(new Map()),
    stale: signal(false),
    conflict: signal<ItemConflict | undefined>(undefined),
    proposal: signal<Review | undefined>(undefined),
    loose: signal<Loose | undefined>(undefined),
    adding: signal({ label: "", type: "" }),
    opened: signal<string | undefined>(undefined),
    busy: signal(false),
    bodyFocusable: signal(false),
  };
  // What the foot says while a change is planned or written (how far it is); none: what the draft is
  private get said(): string | undefined {
    return this.state.said.value;
  }
  private set said(said: string | undefined) {
    this.state.said.value = said;
  }
  // Two options of one name, marked as Save refused them (their fields), until the dialog is drawn anew
  private get invalid(): ReadonlySet<OptionDraft> | undefined {
    return this.state.invalid.value;
  }
  private set invalid(invalid: ReadonlySet<OptionDraft> | undefined) {
    this.state.invalid.value = invalid;
  }
  // The property whose icon's picker is open (by its id)
  private get iconOpen(): string | undefined {
    return this.state.iconOpen.value;
  }
  private set iconOpen(id: string | undefined) {
    this.state.iconOpen.value = id;
  }
  // An option's colors open under its row, an overlay of the stack over the dialog in its place (its Esc, a press beside
  // it closing it alone): closed as the dialog is drawn anew
  private get palette(): PaletteOpen | undefined {
    return this.state.palette.value;
  }
  private set palette(palette: PaletteOpen | undefined) {
    this.state.palette.value = palette;
  }
  private get database(): Database | undefined {
    return this.state.database.value;
  }
  private set database(database: Database | undefined) {
    this.state.database.value = database;
  }
  // The database's revision the draft is made of: Save against another is a conflict
  private revision = "";
  // The draft: every property as edited, in its order (removed ones too, in their places, until Save); changed in place,
  // then told (`publish`)
  private get entries(): Entry[] {
    return this.state.draft.value;
  }
  private set entries(entries: Entry[]) {
    this.state.draft.value = entries;
  }
  /** A change of the draft made in place told: the list made anew, what shows it drawn */
  private publish(): void {
    this.state.draft.value = [...this.state.draft.peek()];
  }
  // Properties added counted (a new one's id, `new:<n>`; the field adding one drawn anew, empty)
  private get added(): number {
    return this.state.added.value;
  }
  private set added(added: number) {
    this.state.added.value = added;
  }
  // The draft made anew (opened, followed, read again): every field drawn anew from it
  private get epoch(): number {
    return this.state.epoch.value;
  }
  private set epoch(epoch: number) {
    this.state.epoch.value = epoch;
  }
  // How many times the dialog was drawn from its draft (`fromDraft`), and each property as it was then: what its details
  // show (its labels, its switches), as a text typed changes its row's head and the foot alone
  private get drawnCount(): number {
    return this.state.drawnFrom.value.count;
  }
  // An option's text as the dialog was drawn (its grip's and ×'s names), and what its color's button shows (its name and
  // the property then: followed as its name's field is left, the draft told then)
  private readonly optionDrawn = new WeakMap<OptionDraft, string>();
  private readonly colorShown = new WeakMap<OptionDraft, { readonly text: string; readonly property: Property }>();
  private readonly optionKeys = new WeakMap<OptionDraft, number>();
  private optionKeyNext = 0;
  // Whether a property's field adding an option holds text (its Add on), until the dialog is drawn anew from its draft
  private get optionTyped(): ReadonlyMap<string, boolean> {
    return this.state.optionTyped.value;
  }
  private set optionTyped(typed: ReadonlyMap<string, boolean>) {
    this.state.optionTyped.value = typed;
  }
  // The options a property's formula gives, as shown (by the property's id), the last asked of each, and the pause in typing
  private get given(): ReadonlyMap<string, Given> {
    return this.state.given.value;
  }
  private set given(given: ReadonlyMap<string, Given>) {
    this.state.given.value = given;
  }
  private readonly givenAsked = new Map<string, number>();
  private readonly givenTimers = new Map<string, ReturnType<typeof setTimeout>>();
  // The draft made of properties that changed elsewhere since: Save is refused, said under the list
  private get stale(): boolean {
    return this.state.stale.value;
  }
  private set stale(stale: boolean) {
    this.state.stale.value = stale;
  }
  // What Save left as the properties changed elsewhere since: shown by Show conflict in the foot, written over them by its Write mine
  private get conflict(): ItemConflict | undefined {
    return this.state.conflict.value;
  }
  private set conflict(conflict: ItemConflict | undefined) {
    this.state.conflict.value = conflict;
  }
  // A change of items proposed (the draft saved, or values outside the database taken off), shown over the properties until
  // applied or put aside
  private get proposal(): Review | undefined {
    return this.state.proposal.value;
  }
  private set proposal(proposal: Review | undefined) {
    this.state.proposal.value = proposal;
  }
  // The keys the items keep that the schema has none of, shown on their own screen as asked (read then: every item looked
  // through), the type picked for each; undefined: the properties shown
  private get loose(): Loose | undefined {
    return this.state.loose.value;
  }
  private set loose(loose: Loose | undefined) {
    this.state.loose.value = loose;
  }
  // The new property's label and type as typed, kept as the dialog is drawn anew
  private get adding(): { readonly label: string; readonly type: string } {
    return this.state.adding.value;
  }
  private set adding(adding: { readonly label: string; readonly type: string }) {
    this.state.adding.value = adding;
  }
  // The property open (its details shown), by its id
  private get opened(): string | undefined {
    return this.state.opened.value;
  }
  private set opened(id: string | undefined) {
    this.state.opened.value = id;
  }
  // Told as the dialog closes (what opened it waits on `whenClosed`)
  private whenClosed: Promise<void> = Promise.resolve();
  private closedNow: () => void = () => {};
  // The properties whose Advanced is open (by id), as its box tells it: kept as the dialog is drawn anew
  private readonly advancedOpen = new Set<string>();
  // A change being planned or written: nothing else offered meanwhile (Apply twice wrote nothing the second time and said so)
  private get busy(): boolean {
    return this.state.busy.value;
  }
  private set busy(busy: boolean) {
    this.state.busy.value = busy;
  }
  // The items, read once a formula's result is shown while the dialog is open; the item it is shown for
  private items: Promise<readonly Item[]> | undefined;
  private readonly shownFor: { item: string | undefined } = { item: undefined };
  // The options each property's formula gave last (by its id), a list to edit from as it is turned back to a fixed list
  private readonly lastOptions = new Map<string, readonly string[]>();
  // An options' formula left for a fixed list (by the property's id), back as From a formula is pressed again
  private readonly formulasLeft = new Map<string, string>();
  // What the dialog draws, known by refs: its body, and each part by its name (`<id>|<part>` for a property's: its row,
  // head, grip, name's field, icon's button, formula's field; an option's by its key; the field adding a property, the way
  // back from the keys outside the schema…), and each part's name by its element (what had the focus)
  private body: HTMLElement | undefined;
  private readonly parts = new Map<string, HTMLElement>();
  private readonly partOf = new WeakMap<Element, string>();
  private readonly partRefs = new Map<string, (element: HTMLElement | null) => void>();

  constructor(
    private readonly host: ModuleHost,
    private readonly id: string,
    private readonly changed: () => void,
  ) {
    this.dialogs = overlays.dialogs(host.document, { base: BASE, closeIcon: CLOSE });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /**
   * Opened (at a property, its details shown; or at the field adding one; `item`, the item it was opened from: a formula's
   * result shown for it); open already: shown there. Resolved as it closes
   */
  async open(at?: { readonly property?: string; readonly add?: boolean; readonly item?: string }): Promise<void> {
    if (at?.item !== undefined) this.shownFor.item = at.item;
    if (this.dialogs.isOpen) {
      // (A change being written: its review and progress stay as they are)
      if (this.busy) return this.whenClosed;
      if (at?.property) this.opened = at.property;
      this.fromDraft();
      this.focusAt(at);
      return this.whenClosed;
    }
    const read = await this.host.schema(this.id);
    if (!read || this.dialogs.isOpen) return this.whenClosed;
    this.whenClosed = new Promise((resolve) => (this.closedNow = resolve));
    this.database = read.value;
    this.revision = read.revision;
    this.entries = this.entriesOf(read.value);
    this.epoch++;
    this.stale = false;
    this.conflict = undefined;
    this.proposal = undefined;
    // (Opened anew: on the properties, not on the screen of the keys outside the schema it was closed on)
    this.loose = undefined;
    this.adding = { label: "", type: "" };
    this.opened = at?.property;
    this.items = undefined;
    this.lastOptions.clear();
    this.formulasLeft.clear();
    this.given = new Map();
    this.optionTyped = new Map();
    this.said = undefined;
    this.state.bodyFocusable.value = false;
    const dialog = this.dialogs.open({
      title: `${read.value.name}: properties`,
      subtitle: `Each item's values are kept in its ${this.host.noun.one}; nothing is written until Save`,
      content: (
        <Part
          part={() => (
            <div class="swd-properties" data-testid="swd-properties" tabIndex={this.state.bodyFocusable.value ? -1 : undefined} ref={(element) => void (this.body = element ?? undefined)}>
              {this.content()}
            </div>
          )}
        />
      ),
      footer: <Part part={() => this.footContent()} />,
      // (A draft with changes: lost only once the user agrees; not while a change is written: it would go on unseen)
      dismiss: async () => {
        if (this.busy) {
          this.host.ui.notify("Wait until the change is shown or written: closed now, it would go on unseen", { type: "info" });
          return false;
        }
        return !this.dirty() || !!(await this.host.ui.ask?.("Close the properties? What you changed is not saved.", { destructive: true }));
      },
      closed: () => {
        this.iconOpen = undefined;
        this.palette?.overlay?.close();
        this.palette = undefined;
        for (const timer of this.givenTimers.values()) clearTimeout(timer);
        this.givenTimers.clear();
        // (Its parts unmounted with the dialog's tree: their listeners and effects ended with them)
        this.dialog = undefined;
        this.closedNow();
      },
    });
    this.dialog = dialog;
    this.fromDraft();
    this.focusAt(at);
    return this.whenClosed;
  }

  private dialog: { readonly element: HTMLElement; dismiss(): Promise<void>; close(): void } | undefined;

  /** The draft of a schema as it is: each property as saved */
  private entriesOf(database: Database): Entry[] {
    return database.properties.map((property) => ({ id: property.key, saved: property, property, options: this.hasOptions(property.type) ? optionDrafts(property) : undefined }));
  }

  private hasOptions(type: string): boolean {
    return this.host.types.named(type)?.look === "options";
  }

  /** The focus where the dialog was opened at, once drawn: a property's name, the field adding one */
  private focusAt(at?: { readonly property?: string; readonly add?: boolean }): void {
    const target = at?.add ? "new-label" : at?.property ? `${at.property}|label` : undefined;
    if (target) afterDrawn(() => this.partNow(target)?.focus());
  }

  /** A part's ref as an object, for a component taking one (`{ current }`) */
  private refObject<T extends HTMLElement>(part: string): { current: T | null } {
    const set = this.partRef(part);
    const parts = this.parts;
    return {
      get current() {
        return (parts.get(part) as T | undefined) ?? null;
      },
      set current(element: T | null) {
        set(element);
      },
    };
  }

  /** A part as drawn now (none: not in the page) */
  private partNow(part: string): HTMLElement | undefined {
    const element = this.parts.get(part);
    return element?.isConnected ? element : undefined;
  }

  /**
   * The ref of a part (`<id>|<part>`, or the dialog's own: `new-label`, `loose-back`…), the same function for the same
   * part. Never taken off as a part goes: one drawn anew may set its new element before its old one is let go, so a part
   * is looked up as one still in the page (`partNow`)
   */
  private partRef(part: string): (element: HTMLElement | null) => void {
    let made = this.partRefs.get(part);
    if (!made)
      this.partRefs.set(
        part,
        (made = (element) => {
          if (!element) return;
          this.parts.set(part, element);
          this.partOf.set(element, part);
        }),
      );
    return made;
  }

  close(): void {
    this.dialogs.close();
  }

  /**
   * The database as it is now, after a change made elsewhere (another place, an Undo): a draft of no change follows it; one
   * of changes is kept, made of the database as it was (its revision), Save then a conflict
   */
  async follow(): Promise<void> {
    if (!this.dialogs.isOpen || this.busy) return;
    const read = await this.host.schema(this.id);
    // (Drawn anew only where it changed: the focus and what is typed stay)
    if (!read || read.revision === this.revision) return;
    if (this.dirty()) {
      this.stale = true;
      return this.drawFoot();
    }
    this.adopt(read.value, read.revision);
    this.fromDraft();
  }

  /** The draft made anew of the database as it is (no change in it) */
  private adopt(database: Database, revision: string): void {
    this.database = database;
    this.revision = revision;
    this.entries = this.entriesOf(database);
    this.epoch++;
    // (A result asked of the draft before is not this one's)
    for (const timer of this.givenTimers.values()) clearTimeout(timer);
    this.givenTimers.clear();
    this.stale = false;
    this.conflict = undefined;
  }

  /** A property as the draft has it: its options and their colors in its params (draft.ts) */
  private built(entry: Entry): Property {
    return builtProperty(entry, (type) => this.hasOptions(type));
  }

  /** A property as the dialog was last drawn from the draft (what its details show) */
  private drawnOf(entry: Entry): Property {
    return this.state.drawnFrom.value.as.get(entry.id) ?? this.built(entry);
  }

  /** Whether a property of the draft differs from it as saved (one added or removed: always) */
  private changedEntry(entry: Entry): boolean {
    return entryChanged(entry, (type) => this.hasOptions(type));
  }

  /** Whether the draft holds any change: a property changed, added, removed, or the order */
  private dirty(): boolean {
    return draftChanged(this.entries, this.database, (type) => this.hasOptions(type));
  }

  /** The draft as the core's edit of the schema (draft.ts) */
  private schemaEdit(): SchemaEdit {
    return schemaEditOf(this.entries, { revision: this.revision, name: this.database?.name ?? this.id, showsConflict: !!this.host.showConflict }, (type) => this.hasOptions(type));
  }

  /** A change of the draft: drawn anew (the focus kept where it was), the foot told */
  private edited(change: () => void): void {
    change();
    this.publish();
    this.fromDraft();
  }

  /**
   * Save: the draft handed to the core as one edit. Nothing to write, or the
   * schema alone: written at once and the dialog closed; what changes items or
   * views: shown first (Apply writes it)
   */
  private async save(): Promise<void> {
    if (this.busy || !this.dirty()) return;
    // Two options of one name: not saved (one would go, and its color with it), both marked, said
    for (const entry of this.entries) {
      if (entry.removed || !entry.options || !this.hasOptions(entry.property.type)) continue;
      const names = entry.options.map((one) => one.text.trim()).filter(Boolean);
      const twice = names.find((one, at) => names.indexOf(one) !== at);
      if (twice === undefined) continue;
      this.opened = entry.id;
      this.fromDraft();
      // (Marked until the dialog is drawn anew from its draft)
      this.invalid = new Set(entry.options.filter((one) => one.text.trim() === twice));
      return this.host.ui.notify(`${entry.property.label}: "${twice}" is two options: give each a name of its own`, { type: "error" });
    }
    // A formula that does not read (or reads outside the database), a property's or its options': not saved, its field
    // shown, why said
    for (const entry of this.entries) {
      if (entry.removed || entry.property.system !== undefined) continue;
      const options = !calculated({ type: entry.property.type }) && this.hasOptions(entry.property.type);
      const formula = options ? entry.property.params.optionsFormula : calculated({ type: entry.property.type }) ? entry.property.params.formula : undefined;
      const problem = typeof formula === "string" ? (options && !formula.trim() ? "its options' formula is empty: write one, or pick Fixed list" : validateTypedFormula(formula)) : undefined;
      if (!problem) continue;
      this.opened = entry.id;
      this.fromDraft();
      afterDrawn(() => (this.partNow(`${entry.id}|formula`) ?? this.partNow(`${entry.id}|options-formula`))?.focus());
      return this.host.ui.notify(`${entry.property.label}: ${problem}`, { type: "error" });
    }
    this.busy = true;
    this.drawFoot();
    let result: Proposal | Refused;
    try {
      result = await this.host.core.editSchema(this.id, this.schemaEdit(), (done, of) => this.say(`Looking for views of it: ${done.toLocaleString("en-US")} of ${of.toLocaleString("en-US")} ${this.host.noun.many}…`));
    } finally {
      this.busy = false;
    }
    this.say("");
    if (isRefused(result)) {
      // (Nothing to write: closed, as Save of nothing; refused, said: the draft kept, the properties changed meanwhile marked)
      if (result.cause === "unchanged") return this.close();
      // (The properties changed elsewhere since: the conflict offered in the foot, the draft kept)
      if (result.conflict) {
        this.stale = true;
        this.conflict = result.conflict;
      }
      return this.fromDraft();
    }
    const items = result.plan.planned.some((one) => "item" in one.target);
    if (!items && !result.places) return void this.apply(result);
    this.proposal = { proposal: result, what: "Save the properties", saving: true, pressed: false, progress: undefined };
    this.fromDraft();
  }

  /** A proposal written; the draft's: the dialog closed once it stands, else shown as the database is now */
  private async apply(proposal: Proposal): Promise<void> {
    if (this.busy) return;
    const shown = this.proposal;
    const saving = !shown || shown.saving;
    this.busy = true;
    this.drawFoot();
    let result: Result;
    try {
      result = await this.host.core.apply(proposal, (done, of) => {
        // (How far it is, told where the change was shown first)
        const now = this.proposal;
        if (!shown || now?.proposal !== shown.proposal) return;
        this.proposal = { ...now, progress: `Written ${done.toLocaleString("en-US")} of ${of.toLocaleString("en-US")}${proposal.documents?.count ? ` ${this.host.noun.many}` : ""}…` };
      });
    } finally {
      this.busy = false;
      this.proposal = undefined;
    }
    this.changed();
    if (saving && !isRefused(result)) {
      // (Each property as it was saved before, by the key the draft gave it: one renamed is still the one it was)
      const before = new Map(this.entries.filter((one) => one.saved && !one.removed).map((one) => [one.property.key || one.saved!.key, one.saved!]));
      this.close();
      return this.sayFormulaErrors(before);
    }
    // (Values outside the database taken off, or the draft not written: the database read again, the draft kept, made of what
    // it was made of)
    const read = await this.host.schema(this.id);
    if (read && read.revision !== this.revision) {
      if (this.dirty()) this.stale = true;
      else this.adopt(read.value, read.revision);
    }
    if (this.loose) await this.readLoose();
    this.fromDraft();
  }

  /**
   * A formula saved (added, or its params changed since it was as `before` has it, by its key now) that some items give
   * an error for (`#DIV/0!`): said, from the items as the views calculate them; the save stands (decided 3)
   */
  private async sayFormulaErrors(before: ReadonlyMap<string, Property>): Promise<void> {
    const read = await this.host.schema(this.id);
    if (!read) return;
    const params = (property: Property | undefined) => JSON.stringify(sortedKeys(property?.params));
    const changed = read.value.properties.filter((one) => one.system === undefined && calculated(one) && params(before.get(one.key)) !== params(one));
    if (!changed.length) return;
    const items = await this.host.items(this.id);
    for (const property of changed) {
      const said = formulaErrorsSaid(items, property.key);
      if (said) this.host.ui.notify(`${property.label}: ${said}`, { type: "info" });
    }
  }

  /** What the foot says, as a change is planned or written */
  private say(text: string): void {
    this.said = text;
  }

  /** The foot told what the draft is now (not while a change is planned or written: what it says then stays) */
  private drawFoot(): void {
    if (!this.busy) this.said = undefined;
  }

  /** The conflict's Write mine done: written over them, the draft's work is done (closed); not (changed again since), the draft kept, Save offering the new one */
  private conflictDone(conflict: ItemConflict): void {
    if (this.conflict !== conflict) return;
    this.changed();
    if (conflict.written()) return this.close();
    this.conflict = undefined;
    this.fromDraft();
  }

  /** The keys outside the schema shown, read now */
  private async showLoose(): Promise<void> {
    this.loose = { list: undefined, types: new Map() };
    this.fromDraft();
    await this.readLoose();
    this.fromDraft();
    afterDrawn(() => this.partNow("loose-back")?.focus());
  }

  private async readLoose(): Promise<void> {
    const loose = this.loose;
    if (!loose) return;
    const read = await this.host.core.looseProperties(this.id);
    if (this.loose === loose) this.loose = { ...loose, list: Array.isArray(read) ? read : [] };
  }

  /**
   * The dialog drawn anew from its draft: its pickers closed, each property's details as the draft has it now, the focus
   * kept where it was once drawn (on what had it, else on its property's head, else the dialog's body, so its keys stay
   * the dialog's)
   */
  private fromDraft(): void {
    this.iconOpen = undefined;
    this.invalid = undefined;
    // (The fields adding an option drawn anew, empty, their Add off)
    this.optionTyped = new Map();
    const palette = this.palette;
    this.palette = undefined;
    palette?.overlay?.close();
    if (!this.busy) this.said = undefined;
    const as = new Map(this.entries.map((entry) => [entry.id, this.built(entry)]));
    for (const entry of this.entries) {
      const property = as.get(entry.id)!;
      for (const draft of entry.options ?? []) {
        this.optionDrawn.set(draft, draft.text);
        this.colorShown.set(draft, { text: draft.text.trim(), property });
      }
    }
    this.state.drawnFrom.value = { count: this.state.drawnFrom.peek().count + 1, as };
    const { document: doc } = this.host;
    const body = this.body;
    if (!body || !this.database) return;
    if (this.proposal) return afterDrawn(() => this.partNow("apply")?.focus());
    const active = doc.activeElement;
    const had = active && body.contains(active) ? active : undefined;
    if (this.loose) {
      // (The focus kept in the screen: on its row where it is still there, else on its way back)
      const row = had ? this.partOf.get(had) : undefined;
      return afterDrawn(() => {
        if (!body.contains(doc.activeElement)) ((row?.startsWith("loose-add:") ? this.partNow(row) : undefined) ?? this.partNow("loose-back"))?.focus();
      });
    }
    // (The focus kept on what had it: a row's head or grip, a field, by its part and property; an option's color by its
    // option too: a color picked gives the focus back to its own, not the first option's)
    const focused = had ? { part: this.partOf.get(had), id: this.entries.find((entry) => this.partNow(`${entry.id}|row`)?.contains(had))?.id } : undefined;
    void this.showGiven();
    // (What had it gone, a switch drawn anew: its property's head, else the dialog's body, so its keys stay the dialog's)
    afterDrawn(() => {
      if (!focused || body.contains(doc.activeElement)) return;
      const enabled = (one: HTMLElement | undefined) => (one && !(one as HTMLButtonElement).disabled ? one : undefined);
      const again = enabled(focused.part === undefined ? undefined : this.partNow(focused.part)) ?? (focused.id ? this.partNow(`${focused.id}|head`) : undefined);
      if (again) return again.focus({ preventScroll: true });
      this.state.bodyFocusable.value = true;
      // (Unless what drew it took the focus into the body meanwhile: Add's field of the property it added)
      afterDrawn(() => {
        if (!body.contains(doc.activeElement)) this.body?.focus({ preventScroll: true });
      });
    });
  }

  /** The foot: what it says (how far a Save is, the draft made of properties changed elsewhere), Cancel, Save */
  private footContent() {
    const conflict = this.conflict;
    const note =
      this.said !== undefined ? (
        this.said
      ) : this.stale && conflict && this.host.showConflict ? (
        <>
          {"The properties were changed elsewhere since: "}
          <Button class="swd-properties-conflict" data-testid="swd-properties-conflict" title="What writing yours over them would change, each page's lines; Write mine there" run={() => this.host.showConflict?.(conflict, () => this.conflictDone(conflict))}>
            Show conflict
          </Button>
        </>
      ) : this.stale ? (
        "The properties were changed elsewhere since: Save writes nothing"
      ) : this.dirty() ? (
        "Not saved yet"
      ) : (
        ""
      );
    return (
      <>
        <span class={`${BASE}-note swd-properties-note`} data-testid="swd-properties-note" aria-live="polite">
          {note}
        </span>
        <Button class={`${BASE}-cancel swd-properties-cancel`} data-testid="swd-properties-cancel" run={() => void this.dialog?.dismiss()}>
          Cancel
        </Button>
        <Button class={`${BASE}-save swd-properties-save`} data-testid="swd-properties-save" disabled={this.busy || !!this.proposal || !this.dirty()} run={() => void this.save()}>
          Save
        </Button>
      </>
    );
  }

  /** What the body shows: a change shown first, the keys outside the schema, or the properties and the field adding one */
  private content() {
    if (!this.database) return null;
    if (this.proposal) return this.review(this.proposal);
    if (this.loose) return this.looseScreen(this.loose);
    const iconOpen = this.iconOpen !== undefined ? this.entries.find((one) => one.id === this.iconOpen) : undefined;
    return (
      <Fragment key={this.epoch}>
        {this.entries.length ? (
          <div class="swd-props" role="list" aria-label="Properties" ref={this.partRef("props")}>
            {this.entries.map((entry, at) => this.property(entry, at))}
          </div>
        ) : (
          <p class={`${BASE}-hint`}>No property yet: an item has its name alone.</p>
        )}
        {/* (Its own part: what is typed in it draws it alone) */}
        <Part part={() => this.adder()} />
        {iconOpen ? this.iconPicker(iconOpen) : null}
      </Fragment>
    );
  }

  /** A property's row opened (its details shown), or closed where it is open */
  private toggleOpen(entry: Entry): void {
    this.opened = this.opened === entry.id ? undefined : entry.id;
    this.fromDraft();
  }

  /** A property's row's head as the draft has it now: its icon, name, * where required, a mark where the draft changes it, a lock, its type */
  private head(entry: Entry, open: boolean) {
    const { types } = this.host;
    const property = this.built(entry);
    // (Its type as the views have it: a system property's its kind's)
    const type = typeOf(types, property);
    const kind = systemKind(property.system, this.host.noun);
    const mark = entry.removed ? "Removed" : !entry.saved ? "New" : this.changedEntry(entry) ? "Changed" : undefined;
    // (A formula's values are read only as calculated, not locked by the user: no lock, its type says it)
    const locked = property.readonly && (property.system !== undefined || !calculated(property));
    return (
      <button
        ref={this.partRef(`${entry.id}|head`)}
        type="button"
        class="swd-prop-head" data-testid="swd-prop-head"
        aria-expanded={aria(open)}
        aria-label={`${property.label}, ${type?.label ?? property.type}${property.required ? ", required" : ""}${property.system ? ", given by the system" : locked ? ", locked in views" : ""}${mark ? `, ${mark.toLowerCase()} (on Save)` : ""}`}
        onClick={() => this.toggleOpen(entry)}
      >
        {PropertyIcon({ looks: this.host.look, property, type, className: "swd-prop-icon" })}
        <span class="swd-prop-name">
          {property.label || "(no name)"}
          {property.required ? (
            <span class="swd-prop-required" data-testid="swd-prop-required" title="Required" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        {mark ? (
          <span class={`swd-prop-mark swd-prop-mark-${mark.toLowerCase()}`} data-testid="swd-prop-mark" title={`${mark}: written on Save`}>
            {mark}
          </span>
        ) : null}
        {locked ? <span class="swd-prop-lock" title={property.system ? "Given by the system" : "Locked in views"} dangerouslySetInnerHTML={{ __html: LOCK }} /> : null}
        <span class="swd-prop-type">{kind?.label ? `System: ${kind.label}` : (type?.label ?? property.type)}</span>
      </button>
    );
  }

  /**
   * A text of the draft typed (a name, an option's, a key): drawn, its row's head and the foot told, the details as the
   * dialog was drawn from the draft (`drawnAs`), every field kept (made anew under a press on another, the text typed
   * next would go to a field no longer there)
   */
  private typed(_entry: Entry): void {
    this.publish();
    this.drawFoot();
  }

  /** A property: its row (grip, type, name, type's name, a mark where the draft changes it; a press opens it), its details where open */
  private property(entry: Entry, at: number) {
    const property = this.drawnOf(entry);
    const open = this.opened === entry.id;
    // Dragged by its grip to its place in the draft; Alt+↑ ↓ the same from the keys
    const moveTo = (index: number) => {
      const to = Math.max(0, Math.min(this.entries.length - 1, index));
      if (to === at) return this.fromDraft();
      this.edited(() => {
        this.entries.splice(at, 1);
        this.entries.splice(to, 0, entry);
      });
    };
    return (
      <div key={entry.id} ref={this.partRef(`${entry.id}|row`)} class={`swd-prop${open ? " swd-prop-open" : ""}${entry.removed ? " swd-prop-removed" : ""}`} role="listitem" data-property={entry.id}>
        <div class="swd-prop-row">
          <button
            ref={this.partRef(`${entry.id}|grip`)}
            type="button"
            class="swd-prop-grip"
            title="Drag to move (Alt+↑ ↓)"
            aria-label={`Move ${property.label} (Alt+Up, Alt+Down)`}
            dangerouslySetInnerHTML={{ __html: GRIP }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              const grip = event.currentTarget;
              const row = this.partNow(`${entry.id}|row`);
              const list = this.partNow("props");
              if (!row || !list) return;
              // (An option's colors open go before the drag measures the rows: none moved under it, none in its ghost)
              this.palette?.overlay?.close();
              grip.focus();
              // (Where it was: put back there as it ends, the draft drawn in the order let go in)
              const next = row.nextSibling;
              reorder(event, {
                element: row,
                base: "swd-props",
                layer: this.body,
                flow: "block",
                containers: () => [list],
                items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > .swd-prop")],
                done: (to) => {
                  if (row.parentElement === list && row.nextSibling !== next) list.insertBefore(row, next);
                  if (to) moveTo(to.index);
                  else this.fromDraft();
                },
              });
            }}
            onKeyDown={(event) => {
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              moveTo(at + (event.key === "ArrowUp" ? -1 : 1));
            }}
          />
          {this.head(entry, open)}
          {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a wider target of the head's button beside it, which the keys press */}
          <span
            class="swd-prop-chevron"
            dangerouslySetInnerHTML={{ __html: CHEVRON }}
            onClick={() => this.toggleOpen(entry)}
          />
        </div>
        {open ? (entry.removed ? this.removedDetails(entry) : this.details(entry)) : null}
      </div>
    );
  }

  /** A property the draft removes: so said, its values taken off the items too by its switch (not a system property's: they are none of the items'), or kept after all */
  private removedDetails(entry: Entry) {
    const removed = entry.removed!;
    return (
      <div key="removed" class="swd-prop-detail">
        <p class="swd-prop-system">Removed on Save.</p>
        {entry.property.system === undefined ? (
          <SwitchRow
            class="swd-prop-field swd-prop-switch-row swd-property-values-off" data-testid="swd-property-values-off"
            name="Also take its values off the items"
            hint={`Off: its values stay in the ${this.host.noun.many} (shown again if it comes back). On: taken off the items holding one; Undo puts them back.`}
            on={removed.values}
            label={`Also take the values of ${entry.property.label} off the items`}
            changed={(on) => this.edited(() => (removed.values = on))}
          />
        ) : null}
        <div class="swd-prop-actions">
          <Button class="swd-property-keep" title="Not removed after all" buttonRef={this.partRef(`${entry.id}|keep`)} run={() => this.edited(() => delete entry.removed)}>
            Keep it
          </Button>
        </div>
      </div>
    );
  }

  /** A property's details: its name, icon, type, a select's options and their colors, required, its name in views, locked and its key, Remove */
  private details(entry: Entry) {
    const { types } = this.host;
    const property = this.drawnOf(entry);
    // (A flag turned off taken off, as the schema keeps it: a change turned back is no change)
    const set = (change: Partial<Property>) =>
      this.edited(() => {
        const next: Record<string, unknown> = { ...entry.property, ...change };
        for (const flag of ["required", "showName"] as const) if (next[flag] === false) delete next[flag];
        entry.property = next as Property;
      });
    // (Kept as typed; the list's row named so as the field is left)
    const named = (event: TargetedEvent<HTMLInputElement>) => {
      entry.property = { ...entry.property, label: event.currentTarget.value };
      this.typed(entry);
    };
    const label = <input ref={this.partRef(`${entry.id}|label`)} class="swd-property-label" data-testid="swd-property-label" aria-label={`Name of ${property.label}`} defaultValue={property.label} data-key={entry.id} onInput={named} onChange={named} />;
    // (One added now goes from the draft; one saved is marked, removed on Save)
    const remove = (
      <Button
        buttonRef={this.partRef(`${entry.id}|remove`)}
        class="swd-property-remove" data-testid="swd-property-remove"
        aria-label={`Remove ${property.label}`}
        run={() =>
          this.edited(() => {
            if (entry.saved) entry.removed = { values: false };
            else this.entries.splice(this.entries.indexOf(entry), 1);
          })
        }
      >
        Remove property
      </Button>
    );
    // Its own icon (an emoji, an icon picked) where the views name it, picked under its button (the icons' choice, Remove: its type's again)
    const own = ownIcon(property);
    // (Not a label: a press on its name would open the picker again as it closes it)
    const iconField = (
      <div class="swd-prop-field">
        <span class="swd-prop-field-name">Icon</span>
        <Button
          buttonRef={this.partRef(`${entry.id}|icon`)}
          class="swd-property-icon" data-testid="swd-property-icon"
          title={own ? "Change its icon" : "Give it an icon of its own"}
          aria-label={`Icon of ${property.label}`}
          aria-haspopup="dialog"
          aria-expanded={aria(this.iconOpen === entry.id)}
          run={() => void (this.iconOpen = this.iconOpen === entry.id ? undefined : entry.id)}
        >
          {PropertyIcon({ looks: this.host.look, property, type: typeOf(types, property), className: "swd-property-icon-shown" })}
          <span class="swd-property-icon-text">{own ? "Change" : "Its type's: choose an icon"}</span>
        </Button>
      </div>
    );
    // Its name shown with its values where they stand alone (a card's line, a list's row), any property's, a system one's too
    const nameShown = (
      <SwitchRow
        class="swd-prop-field swd-prop-switch-row swd-property-show-name" data-testid="swd-property-show-name"
        title={`Its name before its value on a card, in a list (${property.label}: …); a table's header names it already`}
        name="Name in views"
        hint={`Shown as ${property.label}: value, on cards and in lists`}
        on={property.showName ?? false}
        label={`${property.label}: name shown with its values`}
        changed={(on) => set({ showName: on })}
      />
    );
    // A system property: its name (and shown or hidden, its place, from the list); what it is, its key under Advanced as any
    // property's; no type, setting or value to change
    if (property.system !== undefined) {
      const kind = systemKind(property.system, this.host.noun);
      return (
        <div key="system" class="swd-prop-detail">
          <Field name="Name">{label}</Field>
          {iconField}
          <p class="swd-prop-system">{kind ? `Given by the system: ${kind.hint}. Read only.` : `Given by the system ("${property.system}", not known to this version): no values.`}</p>
          {typeOf(types, property).look === "check" ? null : nameShown}
          {entry.saved
            ? this.advanced(
                entry,
                <Field name="Key" hint="How queries name it">
                  <input ref={this.partRef(`${entry.id}|key`)} class="swd-property-key" data-testid="swd-property-key" aria-label={`Key of ${property.label}`} defaultValue={property.key} readOnly />
                </Field>,
              )
            : null}
          <div class="swd-prop-actions">{remove}</div>
        </div>
      );
    }
    const changeType = (event: TargetedEvent<HTMLSelectElement>) => {
      const to = event.currentTarget.value;
      this.edited(() => {
        // (Its params kept as the core keeps them; its options as edited, where it has some. A formula read only and never
        // required; one turned from a formula not read only, its read only the formula's: as the core saves them)
        const { required: _required, ...rest } = entry.property;
        const toFormula = calculated({ type: to });
        const readonly = toFormula ? true : calculated({ type: entry.saved?.type ?? "" }) ? false : entry.property.readonly;
        entry.property = { ...(toFormula ? rest : entry.property), type: to, params: paramsKept(property, types.named(to)), readonly };
        if (this.hasOptions(to)) entry.options ??= optionDrafts(entry.property);
      });
    };
    // Its key: one added now gets one made from its name on Save, unless typed (shown as the draft keeps it)
    const keyChanged = (event: TargetedEvent<HTMLInputElement>) => {
      const field = event.currentTarget;
      const key = field.value.trim() || (entry.saved?.key ?? "");
      entry.property = { ...entry.property, key };
      // (Its own text, as the change of it is told: the key as the draft keeps it, empty given its saved one)
      if (field.value !== key) field.value = key;
      this.typed(entry);
    };
    // (A formula's values are calculated: read only always, none missing to require)
    const formula = calculated({ type: property.type });
    return (
      <div key="details" class="swd-prop-detail">
        <Field name="Name">{label}</Field>
        {iconField}
        <Field name="Type">
          <select ref={this.partRef(`${entry.id}|type`)} class="swd-property-type" data-testid="swd-property-type" aria-label={`Type of ${property.label}`} onChange={changeType}>
            {typeChoices(types.all(), property.type)}
            {/* (A type not defined now, or not offered, kept as it is) */}
            {offered(types.all()).some((one) => one.name === property.type) ? null : (
              <option value={property.type} selected>
                {types.named(property.type)?.label ?? property.type}
              </option>
            )}
          </select>
        </Field>
        {formula ? this.formula(entry) : null}
        {/* (Options where its values are picked from them: a select's, a type of the user's so) */}
        {this.hasOptions(property.type) ? this.optionsBy(entry) : null}
        {/* (Its type's switches: a select's Multiple) */}
        {formula ? null : this.switches(entry)}
        {/* (A value turned by a press has no empty one to require) */}
        {formula || typeOf(types, property).editor === "toggle" ? null : (
          <SwitchRow
            class="swd-prop-field swd-prop-switch-row swd-property-required" data-testid="swd-property-required"
            title="Required: an item without a value shows it missing; a value is never taken off"
            name="Required"
            hint="An item without a value shows it missing"
            on={property.required ?? false}
            label={`${property.label} required`}
            changed={(on) => set({ required: on })}
          />
        )}
        {/* (A box shows its name already: ✓ Done) */}
        {typeOf(types, property).look === "check" ? null : nameShown}
        {/* What is seldom set, folded away: open while a property is (kept so as it is drawn anew) */}
        {this.advanced(
          entry,
          <>
            {formula ? null : (
              <SwitchRow
                class="swd-prop-field swd-prop-switch-row swd-property-locked"
                title={`Locked: no view offers to change it (its ${this.host.noun.one} can still be edited by hand, a script can still write it)`}
                name="Locked in views"
                hint="For values a script or another tool keeps"
                on={property.readonly}
                label={`${property.label} locked in views`}
                changed={(on) => set({ readonly: on })}
              />
            )}
            <Field name="Key" hint={`How ${this.host.noun.many} and queries name it`}>
              <input ref={this.partRef(`${entry.id}|key`)} class="swd-property-key" data-testid="swd-property-key" aria-label={`Key of ${property.label}`} defaultValue={property.key} placeholder={entry.saved ? "" : "Made from its name on Save"} onChange={keyChanged} />
            </Field>
          </>,
        )}
        <div class="swd-prop-actions">{remove}</div>
      </div>
    );
  }

  /** A formula property's formula, its result for an item, the type it is shown as (formula.tsx) */
  private formula(entry: Entry) {
    const property = this.drawnOf(entry);
    const key = entry.saved?.key ?? entry.id;
    // (The properties a formula offers and reads: those saved, by their keys as saved, as the items hold their values; one
    // added now has its key made on Save, so a reference to it could not be written yet; the formula's own as edited)
    const properties = this.entries.filter((one) => !one.removed && (one.saved || one === entry)).map((one) => ({ ...this.drawnOf(one), key: one.saved?.key ?? key }));
    return (
      <FormulaDetails
        key={`formula-${entry.id}`}
        doc={this.host.document}
        types={this.host.types}
        iconOf={(one) => PropertyIcon({ looks: this.host.look, property: one, type: typeOf(this.host.types, one), className: "swd-formula-property-icon", hidden: true })}
        property={property}
        propertyKey={key}
        database={{ ...this.database!, properties }}
        items={() => (this.items ??= this.host.items(this.id))}
        shownFor={this.shownFor}
        typed={(params) => {
          entry.property = { ...entry.property, params };
          this.typed(entry);
        }}
        picked={(params) => this.edited(() => (entry.property = { ...entry.property, params }))}
        drawn={this.drawnCount}
        fieldRef={this.partRef(`${entry.id}|formula`)}
        boxRef={this.partRef(`${entry.id}|formula-box`)}
      />
    );
  }

  /** A property's type's switches (a select's Multiple), each a logical param: on, true; off, left out */
  private switches(entry: Entry) {
    const { types } = this.host;
    const property = this.drawnOf(entry);
    return (types.named(property.type)?.settings ?? []).map((setting) => (
      <SwitchRow
        key={`setting-${setting.param}`}
        class="swd-prop-field swd-prop-switch-row swd-property-setting" data-testid="swd-property-setting"
        data-param={setting.param}
        name={setting.label}
        hint={setting.hint}
        on={property.params[setting.param] === true}
        label={`${property.label}: ${setting.label}`}
        changed={(on) =>
          this.edited(() => {
            const { [setting.param]: _was, ...rest } = entry.property.params;
            entry.property = { ...entry.property, params: on ? { ...rest, [setting.param]: true } : rest };
          })
        }
      />
    ));
  }

  /**
   * Advanced: what is seldom set (locked in views, the key), folded under its summary; open as long as the dialog is for that
   * property, and from the start where the property is locked (so its switch is seen), not a system property's (locked always)
   */
  private advanced(entry: Entry, fields: ComponentChildren) {
    const open = this.advancedOpen.has(entry.id) || (entry.property.readonly && entry.property.system === undefined);
    return (
      <details
        class="swd-prop-advanced"
        open={open}
        onToggle={(event) => void (event.currentTarget.open ? this.advancedOpen.add(entry.id) : this.advancedOpen.delete(entry.id))}
      >
        <summary class="swd-prop-advanced-summary" data-testid="swd-prop-advanced-summary">Advanced</summary>
        {fields}
      </details>
    );
  }

  /**
   * Where a property's options come from: a list (Fixed list, `options`) or a formula (From a formula, `optionsFormula`:
   * its field, the options it gives the items as they are). From a formula back to a list: the list it gave, to edit
   */
  private optionsBy(entry: Entry) {
    const property = this.drawnOf(entry);
    const byFormula = typeof entry.property.params.optionsFormula === "string";
    const head = (
      <OptionsBy
        key={`by-${byFormula}`}
        name={`Where the options of ${property.label} come from`}
        value={byFormula ? "formula" : "list"}
        changed={(to) =>
          this.edited(() => {
            const { optionsFormula: was, ...rest } = entry.property.params;
            if (to === "formula") entry.property = { ...entry.property, params: { ...rest, optionsFormula: this.formulasLeft.get(entry.id) ?? "" } };
            else {
              if (typeof was === "string" && was.trim()) this.formulasLeft.set(entry.id, was);
              entry.property = { ...entry.property, params: rest };
              // (The list the formula gave, where none was listed, to edit from)
              if (!entry.options?.length && this.lastOptions.get(entry.id)?.length) entry.options = this.lastOptions.get(entry.id)!.map((text) => ({ was: undefined, text, color: undefined }));
            }
          })
        }
      />
    );
    if (!byFormula) return this.options(entry, head);
    // The formula's options, calculated over the items (read once) after a pause in typing, the database as kept
    const given = this.given.get(entry.id);
    return (
      <OptionsFormula
        key="options-formula"
        head={head}
        formula={typeof entry.property.params.optionsFormula === "string" ? entry.property.params.optionsFormula : ""}
        helpers={{ complete: (text, caret) => formulaCompletion(this.database!, text, caret, entry.saved?.key), help: formulaFunctionHelp, validate: validateTypedFormula }}
        label={`Formula of the options of ${property.label}`}
        input={this.refObject(`${entry.id}|options-formula`)}
        changed={(text) => {
          entry.property = { ...entry.property, params: { ...entry.property.params, optionsFormula: text } };
          this.typed(entry);
          clearTimeout(this.givenTimers.get(entry.id));
          this.givenTimers.set(
            entry.id,
            setTimeout(() => void this.showGiven(entry), 300),
          );
        }}
      >
        <div class="swd-options-given" aria-live="polite">
          {given && "error" in given ? (
            <span class="swd-options-given-error">{given.error}</span>
          ) : given ? (
            <>
              <span class="swd-options-given-count">{given.options.length ? `${given.options.length} option${given.options.length === 1 ? "" : "s"}:` : "No options: the formula gives none for the items as they are"}</span>
              {given.options.slice(0, 20).map((one) => (
                <Fragment key={one}>{OptionPill({ property: { ...given.property, params: { ...given.property.params, options: [...given.options] } }, value: one, type: typeOf(this.host.types, given.property) })}</Fragment>
              ))}
              {given.options.length > 20 ? <span class="swd-options-given-more">{`and ${given.options.length - 20} more`}</span> : null}
            </>
          ) : null}
        </div>
      </OptionsFormula>
    );
  }

  /**
   * The options a property's formula gives the items as they are, shown under its field (the open property's, or `only`):
   * as each drawing from the draft showed them, and after a pause in typing
   */
  private async showGiven(only?: Entry): Promise<void> {
    const entry = only ?? this.entries.find((one) => one.id === this.opened);
    if (!entry || entry.removed || entry.property.system !== undefined || calculated({ type: entry.property.type }) || !this.hasOptions(entry.property.type)) return;
    const formula = entry.property.params.optionsFormula;
    if (typeof formula !== "string") return;
    const asked = (this.givenAsked.get(entry.id) ?? 0) + 1;
    this.givenAsked.set(entry.id, asked);
    const epoch = this.state.epoch.peek();
    // (Only the last asked of a draft still shown: none of a dialog closed or its draft made anew since; its list kept for
    // Fixed list alike, so a preview overtaken by a newer one leaves the newer one's)
    const current = () => this.givenAsked.get(entry.id) === asked && this.state.epoch.peek() === epoch && !!this.dialog;
    const shown = (given: Given) => {
      if (!current()) return;
      this.given = new Map(this.given).set(entry.id, given);
    };
    if (!formula.trim() || validateTypedFormula(formula)) {
      this.lastOptions.delete(entry.id);
      return shown(undefined);
    }
    const property = this.drawnOf(entry);
    const items = await (this.items ??= this.host.items(this.id));
    // (Without the spaces round it, as its check reads it and the views calculate it: optionsFormulaOf)
    const made = formulaOptions(this.database!, items, formula.trim());
    if (!current()) return;
    if ("code" in made) {
      this.lastOptions.delete(entry.id);
      return shown({ error: `${made.code}: ${made.detail}` });
    }
    // (As the views have them: each read as its type reads one typed, a person's @ada as ada; a multiple select's none
    // with a comma)
    const type = this.host.types.of(entry.property.type, entry.property.params);
    const read = [...new Set(type?.optionRead ? made.map((one) => type.optionRead!(one)).filter(Boolean) : made)];
    const options = entry.property.params.multiple === true ? read.filter((one) => !one.includes(",")) : read;
    this.lastOptions.set(entry.id, options);
    shown({ options, property });
  }

  /** A select's options as a list: each its grip (dragged to its place, Alt+↑ ↓), its color, its name, ×; one added under them */
  private options(entry: Entry, head: ComponentChildren) {
    const drafts = (entry.options ??= optionDrafts(entry.property));
    const property = this.drawnOf(entry);
    const palette = this.palette?.entry === entry.id ? this.palette : undefined;
    const keyOf = (draft: OptionDraft) => {
      let key = this.optionKeys.get(draft);
      if (key === undefined) this.optionKeys.set(draft, (key = ++this.optionKeyNext));
      return key;
    };
    const optionRow = (draft: OptionDraft) => {
      const part = `${entry.id}|option:${keyOf(draft)}`;
      const drawnText = this.optionDrawn.get(draft) ?? draft.text;
      const shown = this.colorShown.get(draft) ?? { text: draft.text.trim(), property };
      const move = (to: number) => {
        const from = drafts.indexOf(draft);
        if (to < 0 || to >= drafts.length || to === from) return;
        this.edited(() => {
          drafts.splice(from, 1);
          drafts.splice(to, 0, draft);
        });
        afterDrawn(() => this.partNow(`${part}|grip`)?.focus());
      };
      const named = (event: TargetedEvent<HTMLInputElement>) => {
        draft.text = event.currentTarget.value;
        this.typed(entry);
      };
      return (
        <div key={keyOf(draft)} ref={this.partRef(`${part}|row`)} class="swd-option" data-testid="swd-option" role="listitem">
          <button
            ref={this.partRef(`${part}|grip`)}
            type="button"
            class="swd-prop-grip swd-option-grip" data-testid="swd-option-grip"
            title="Drag to move (Alt+↑ ↓)"
            aria-label={`Move ${drawnText || "the new option"}`}
            dangerouslySetInnerHTML={{ __html: GRIP }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              const grip = event.currentTarget;
              const row = this.partNow(`${part}|row`);
              const rows = this.partNow(`${entry.id}|options`);
              if (!row || !rows) return;
              // (The colors open go before the drag measures the rows, the palette among them)
              this.palette?.overlay?.close();
              grip.focus();
              // (Where it was: put back there as it ends, the options drawn in the order let go in)
              const next = row.nextSibling;
              reorder(event, {
                element: row,
                base: "swd-props",
                layer: this.body,
                flow: "block",
                containers: () => [rows],
                items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > .swd-option")],
                done: (to) => {
                  if (row.parentElement === rows && row.nextSibling !== next) rows.insertBefore(row, next);
                  if (to) move(to.index);
                },
              });
            }}
            onKeyDown={(event) => {
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              move(drafts.indexOf(draft) + (event.key === "ArrowUp" ? -1 : 1));
            }}
          />
          {/* Its color: picked under its row (an option of a name only: one emptied has none to show) */}
          {shown.text ? (
            <Button
              buttonRef={this.partRef(`${part}|color`)}
              class="swd-option-color" data-testid="swd-option-color"
              title={`The color of ${shown.text}`}
              aria-expanded={aria(palette?.draft === draft)}
              aria-label={`Color of ${shown.text}`}
              data-option={shown.text}
              run={(event) => this.openPalette(entry, draft, event.currentTarget, part)}
            >
              {OptionPill({ property: shown.property, value: shown.text, type: typeOf(this.host.types, shown.property) })}
            </Button>
          ) : (
            <span class="swd-option-color swd-option-color-none" data-testid="swd-option-color" title="Its color can be picked once it has a name">
              {Pill({ text: " ", color: undefined })}
            </span>
          )}
          <input
            ref={this.partRef(`${part}|name`)}
            class={`swd-option-name${this.invalid?.has(draft) ? " swd-invalid" : ""}`} data-testid="swd-option-name"
            aria-label="Option"
            defaultValue={draft.text}
            placeholder="Option"
            onInput={named}
            onChange={(event) => {
              // (Its color's button follows its name, told with it: the palette picks for the option as typed)
              draft.text = event.currentTarget.value;
              if (this.colorShown.get(draft)?.text && draft.text.trim()) this.colorShown.set(draft, { text: draft.text.trim(), property: this.built(entry) });
              this.typed(entry);
            }}
          />
          <Button
            buttonRef={this.partRef(`${part}|remove`)}
            class="swd-option-remove"
            html={CLOSE}
            title="Take this option away"
            aria-label={`Take away ${drawnText || "the option"}`}
            run={() => {
              const at = drafts.indexOf(draft);
              this.edited(() => drafts.splice(at, 1));
              // (The focus on the option now in its place, else on the field adding one)
              const next = drafts[at];
              afterDrawn(() => ((next ? this.partNow(`${entry.id}|option:${keyOf(next)}|name`) : undefined) ?? this.partNow(`${entry.id}|option-new`))?.focus({ preventScroll: true }));
            }}
          />
        </div>
      );
    };
    // A new option: typed, then Enter or Add beside the field (off while nothing is typed); the field focused again, for another
    const typedNow = this.optionTyped.get(entry.id);
    const add = (field: HTMLInputElement | null | undefined) => {
      const text = field?.value.trim();
      if (!text) return;
      this.edited(() => drafts.push({ was: undefined, text, color: undefined }));
      afterDrawn(() => this.partNow(`${entry.id}|option-new`)?.focus());
    };
    return (
      <div key="options" class="swd-prop-field swd-prop-options">
        <span class="swd-prop-field-name">Options</span>
        <div class="swd-options-box">
          {head}
          <div class="swd-options" role="list" aria-label={`Options of ${property.label}`} ref={this.partRef(`${entry.id}|options`)}>
            {drafts.map((draft) => (
              <Fragment key={keyOf(draft)}>
                {optionRow(draft)}
                {palette?.draft === draft ? this.paletteOf(entry, palette) : null}
              </Fragment>
            ))}
          </div>
          {palette ? null : <div class="swd-option-palette" data-testid="swd-option-palette" hidden />}
          {/* (Drawn anew with the dialog from its draft: its field empty, its Add off) */}
          <div key={`add-${this.drawnCount}`} class="swd-option-add-row">
            <input
              ref={this.partRef(`${entry.id}|option-new`)}
              class="swd-option-new" data-testid="swd-option-new"
              placeholder="+ Add option"
              aria-label={`Add an option to ${property.label}`}
              onInput={(event) => {
                const typed = !!event.currentTarget.value.trim();
                if (typed === !!typedNow) return;
                this.optionTyped = new Map(this.optionTyped).set(entry.id, typed);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || !event.currentTarget.value.trim()) return;
                event.preventDefault();
                add(event.currentTarget);
              }}
            />
            <Button
              class="swd-option-add" data-testid="swd-option-add"
              title="Add the option typed (Enter)"
              disabled={!typedNow}
              aria-label={`Add the option typed to ${property.label}`}
              run={() => add(this.partNow(`${entry.id}|option-new`) as HTMLInputElement | undefined)}
            >
              Add
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /**
   * An option's colors to pick, under its row (Auto: its place's; Custom…: one of your own): an overlay of the stack in
   * its place, over the dialog, so Esc or a press beside it closes it alone; its button pressed again closes it
   */
  private openPalette(entry: Entry, draft: OptionDraft, button: HTMLElement, part: string): void {
    const option = draft.text.trim();
    const was = this.palette;
    const shown = was?.draft === draft && was.option === option;
    this.palette = undefined;
    was?.overlay?.close();
    if (shown) return;
    const palette: PaletteOpen = { entry: entry.id, draft, option, given: draft.color, part };
    this.palette = palette;
    // (An overlay of the stack once it is drawn)
    afterDrawn(() => this.paletteDrawn(palette, button));
  }

  /** An option's colors drawn: laid as an overlay of the stack in their place */
  private paletteDrawn(palette: PaletteOpen, button: HTMLElement): void {
    const element = this.partNow(`${palette.entry}|palette`);
    if (!element || this.palette !== palette) return;
    const open = overlays.open(element, {
      kind: "menu",
      // (Its button is no press beside it: pressed again, it closes it)
      keeps: [button],
      // (In the dialog's flow: a press below it, on another option's color, lands where it began, closed as it ends)
      besideOnRelease: true,
      returnFocus: button,
      // (Taken out of the dialog by the stack: drawn closed, its button told)
      closed: () => {
        if (this.palette === palette) this.palette = undefined;
      },
    });
    palette.overlay = open;
  }

  /** The colors open under an option's row: Auto, the palette's, its own */
  private paletteOf(entry: Entry, palette: PaletteOpen) {
    const { option, draft, given, part } = palette;
    const pick = (color: OptionColor | undefined) => {
      this.edited(() => (draft.color = color));
      // The focus back on the option's color, the dialog drawn anew (a keyboard's user goes on from there)
      afterDrawn(() => this.partNow(`${part}|color`)?.focus({ preventScroll: true }));
    };
    const custom = given?.startsWith("#") ? (given as `#${string}`) : undefined;
    return (
      <div key="palette" ref={this.partRef(`${entry.id}|palette`)} class="swd-option-palette" data-testid="swd-option-palette" data-option={option}>
        <Button class="swd-option-swatch swd-option-auto" data-testid="swd-option-auto" title="The color of its place among the options" aria-pressed={aria(!given)} run={() => pick(undefined)}>
          Auto
        </Button>
        {OPTION_COLORS.map((color) => (
          <Button key={color} class="swd-option-swatch" data-testid="swd-option-swatch" title={color} aria-label={`${option}: ${color}`} aria-pressed={aria(given === color)} data-color-name={color} run={() => pick(color)}>
            {Pill({ text: color, color })}
          </Button>
        ))}
        <label class="swd-option-swatch swd-option-own" data-testid="swd-option-own" title="A color of your own" aria-current={custom ? "true" : undefined}>
          <input class="swd-option-own-input" data-testid="swd-option-own-input" type="color" aria-label={`${option}: a color of your own`} defaultValue={custom ?? "#3a7bd5"} onChange={(event) => pick(event.currentTarget.value.toLowerCase() as OptionColor)} />
          {custom ? Pill({ text: custom, color: custom }) : <span>Custom…</span>}
        </label>
      </div>
    );
  }

  /** A property's icon picked under its button, the last of the body (its holder) */
  private iconPicker(entry: Entry) {
    const own = ownIcon(this.drawnOf(entry));
    const buttonOf = () => this.partNow(`${entry.id}|icon`) ?? null;
    const setIcon = (icon: string | undefined) => {
      this.iconOpen = undefined;
      this.edited(() => {
        const { icon: _was, ...rest } = entry.property;
        entry.property = icon === undefined ? rest : { ...rest, icon };
      });
      afterDrawn(() => buttonOf()?.focus({ preventScroll: true }));
    };
    return (
      <Popover
        key={`icon-${entry.id}`}
        button={buttonOf}
        label="Icon"
        close={(refocus) => {
          if (this.iconOpen !== entry.id) return;
          this.iconOpen = undefined;
          if (refocus) afterDrawn(() => buttonOf()?.focus({ preventScroll: true }));
        }}
      >
        <IconChoice icons={this.host.icons} title="Icon" pick={(icon) => setIcon(icon)} remove={own ? () => setIcon(undefined) : undefined} />
      </Popover>
    );
  }

  /** A property added to the draft: its label and type (kept as typed while the dialog is drawn anew) */
  private adder() {
    const { types } = this.host;
    // (A kind once: one the draft has, not removed, offered no more)
    const there = new Set(this.entries.filter((one) => !one.removed).map((one) => one.property.system).filter((one): one is string => one !== undefined));
    const kindOf = (value: string) => (value.startsWith(SYSTEM_PREFIX) ? systemKind(value.slice(SYSTEM_PREFIX.length), this.host.noun) : undefined);
    // (The type as picked, else the first offered: the one its list shows first)
    const typeNow = () => this.adding.type || offered(types.all()).find((one) => !calculated({ type: one.name }))?.name || "";
    const add = () => {
      const { label } = this.adding;
      const type = typeNow();
      const kind = kindOf(type);
      if (!label.trim() && !kind) return this.partNow("new-label")?.focus();
      const property: Property = kind
        ? { key: "", label: label.trim() || kind.label, type: kind.type, params: {}, readonly: true, system: kind.kind }
        : { key: "", label: label.trim(), type, params: {}, readonly: calculated({ type }) };
      this.adding = { label: "", type: "" };
      const id = `new:${++this.added}`;
      // (A formula opened, its field focused: what it is for is written there)
      const formula = !kind && calculated({ type: property.type });
      this.edited(() => {
        this.entries.push({ id, saved: undefined, property, options: this.hasOptions(property.type) ? [] : undefined });
        if (formula) this.opened = id;
      });
      afterDrawn(() => {
        if (!formula) return this.partNow("new-label")?.focus();
        // (Its formula and its panel at the top of the dialog's body, as much of them in sight as it holds)
        this.partNow(`${id}|formula-box`)?.scrollIntoView?.({ block: "start" });
        this.partNow(`${id}|formula`)?.focus({ preventScroll: true });
      });
    };
    return (
      <div class="swd-property-adder-box">
        {/* (Drawn anew as a property is added: its fields empty) */}
        <div key={`adder-${this.added}`} class="swd-property-adder">
          <input
            ref={this.partRef("new-label")}
            class="swd-property-new-label" data-testid="swd-property-new-label"
            placeholder="+ Add a property"
            aria-label="New property's name"
            value={this.adding.label}
            onInput={(event) => void (this.adding = { ...this.adding, label: event.currentTarget.value })}
            onChange={(event) => void (this.adding = { ...this.adding, label: event.currentTarget.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
            }}
          />
          <select
            class="swd-property-new-type" data-testid="swd-property-new-type"
            aria-label="New property's type"
            onChange={(event) => {
              // A system property picked: its own name offered, which may be changed
              const type = event.currentTarget.value;
              const kind = kindOf(type);
              this.adding = { type, label: kind && !this.adding.label.trim() ? kind.label : this.adding.label };
            }}
          >
            {typeChoices(types.all(), this.adding.type)}
            <optgroup label="System (read only)">
              {systemProperties(this.host.noun).map((one) => (
                <option key={one.kind} value={`${SYSTEM_PREFIX}${one.kind}`} selected={`${SYSTEM_PREFIX}${one.kind}` === this.adding.type} disabled={there.has(one.kind)} title={there.has(one.kind) ? `${one.label} is there already` : one.hint}>
                  {one.label}
                </option>
              ))}
            </optgroup>
          </select>
          <Button class="swd-property-add" data-testid="swd-property-add" run={() => add()}>
            Add
          </Button>
        </div>
        {/* The keys the items keep that the schema has none of: on a screen of their own, read only as it is asked for */}
        <Button
          class="swd-property-loose-open" data-testid="swd-property-loose-open"
          title={`Keys the items keep that no property is (a property removed with its values kept, a key typed in a ${this.host.noun.one}): add them again, or take them off`}
          run={() => void this.showLoose()}
        >
          Values outside the database…
        </Button>
      </div>
    );
  }

  /**
   * The keys the items keep that the schema has none of, on a screen of their own (loose.tsx): Add (a property of that
   * key in the draft, its values back in the views on Save), Remove from pages (shown first, as any change of items)
   */
  private looseScreen(loose: Loose) {
    const { core, types } = this.host;
    return (
      <LooseScreen
        key="loose"
        loose={loose}
        types={types}
        noun={this.host.noun}
        drafted={new Set(this.entries.filter((one) => !one.saved).map((one) => one.property.key))}
        partRef={(part) => this.partRef(part)}
        back={() => {
          this.loose = undefined;
          this.fromDraft();
        }}
        add={(one, picked) =>
          this.edited(() => {
            const guessed = picked === one.type ? (one.params ?? {}) : {};
            const property: Property = { key: one.key, label: labelOfKey(one.key), type: picked, params: types.named(picked)?.look === "options" ? { ...guessed, options: [...one.options] } : guessed, readonly: false };
            this.entries.push({ id: `new:${++this.added}`, saved: undefined, property, options: this.hasOptions(property.type) ? optionDrafts(property) : undefined });
          })
        }
        remove={(one) => void this.takeOff(() => core.removeLooseProperty(this.id, one.key), `Take "${one.key}" off the items`)}
      />
    );
  }

  /** Values outside the database taken off the items: the change planned and shown first (no draft's: the schema stays) */
  private async takeOff(plan: () => Promise<Proposal | Refused>, what: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    let result: Proposal | Refused;
    try {
      result = await plan();
    } finally {
      this.busy = false;
    }
    if (isRefused(result)) {
      await this.readLoose();
      return this.fromDraft();
    }
    this.proposal = { proposal: result, what, saving: false, pressed: false, progress: undefined };
    this.fromDraft();
  }

  /** A change of items shown before it is written (review.tsx): Back to the draft, Apply writing it */
  private review(shown: Review) {
    return (
      <ReviewScreen
        key="review"
        shown={shown}
        noun={this.host.noun}
        applyRef={this.partRef("apply")}
        back={() => {
          if (this.busy) return;
          this.proposal = undefined;
          this.fromDraft();
        }}
        apply={() => {
          this.proposal = { ...shown, pressed: true };
          void this.apply(shown.proposal);
        }}
      />
    );
  }
}


/** A field of a property's details: its name (a hint under it) and its control, a press on the name focusing it */
function Field({ name, hint, children }: { readonly name: string; readonly hint?: string | undefined; readonly children: ComponentChildren }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the field it labels is its children, one field (a name's, a key's, a type's)
    <label class="swd-prop-field">
      <span class="swd-prop-field-name">
        {name}
        {hint ? <span class={`${BASE}-hint`}>{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

type SwitchRowProps = {
  readonly class: string;
  readonly title?: string;
  readonly "data-param"?: string;
  readonly name: string;
  readonly hint?: string | undefined;
  readonly on: boolean;
  /** What the switch is called (its box's label) */
  readonly label: string;
  readonly changed: (on: boolean) => void;
};

/** A row of a switch: its name (a hint under it) and shared/controls.tsx' switch, on as the draft has it */
function SwitchRow({ class: className, title, name, hint, on, label, changed, ...data }: SwitchRowProps) {
  return (
    <label class={className} title={title} {...data}>
      <span class="swd-prop-field-name">
        {name}
        {hint ? <span class={`${BASE}-hint`}>{hint}</span> : null}
      </span>
      <Switch base={BASE} on={on} changed={changed} box={{ "aria-label": label }} />
    </label>
  );
}

const OPTIONS_BY = [
  { value: "list", label: "Fixed list" },
  { value: "formula", label: "From a formula" },
] as const;

/** Where a property's options come from, Fixed list or From a formula: shared/controls.tsx' segments in their box */
function OptionsBy({ name, value, changed }: { readonly name: string; readonly value: "list" | "formula"; readonly changed: (to: "list" | "formula") => void }) {
  return (
    <div class="swd-prop-options-by">
      <Segments base="swd" name={name} segments={OPTIONS_BY} value={value} changed={changed} />
    </div>
  );
}

type OptionsFormulaProps = {
  readonly head: ComponentChildren;
  /** Its field, as drawn */
  readonly input: { current: HTMLInputElement | null };
  readonly formula: string;
  readonly helpers: FormulaHelpers;
  readonly label: string;
  readonly changed: (text: string) => void;
  /** What it gives, under its field */
  readonly children: ComponentChildren;
};

/** The options' formula: its field (shared/formulafield.tsx', its text the browser's) between where the options come from and what it gives the items as they are */
function OptionsFormula({ head, formula, helpers, label, input, changed, children }: OptionsFormulaProps) {
  return (
    <div class="swd-prop-field swd-prop-options swd-prop-options-formula">
      <span class="swd-prop-field-name">Options</span>
      <div class="swd-formula-box">
        {head}
        <FormulaField helpers={helpers} value={formula} changed={changed} options={{ base: "swd", label, focus: "options-formula", placeholder: "=UNIQUE([category])" }} input={input} />
        {children}
        <p class="swd-formula-panel-foot swd-options-given-note">A value none of them is kept, shown as none; the options follow the items as they change</p>
      </div>
    </div>
  );
}
