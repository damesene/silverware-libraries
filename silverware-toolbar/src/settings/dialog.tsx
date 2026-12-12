// The settings dialog: the command "Silverware Toolbar: Settings" and the last
// item of the popup of every action. Tabs General (the key, the word at the
// cursor), Toolbars (core/toolbars.ts: one edited at a time, named, used for
// Click, Touch, both or neither, where and when it shows, made, duplicated,
// deleted; its rows: items dragged within a row or into another, Alt+arrows
// with the keyboard, a docked one's pinned items in boxes at its rows' ends;
// an action shown as its icon or with its label; removed; added from a search
// of every action, or a separator), Modules (each one's switch).
// It reads the configuration when it opens and writes nothing until Save; a
// module or the key changed: Save and reload (modules are created and the
// command defined when the toolbar starts). Silverware Core's dialog, the shared
// tabs and controls (shared/), in the table's settings' look (classes
// `swb-settings-*`). Drawn by Preact once, from its state (signals its parts
// read: docs/silverware-preact.md, *State in an island*): every element still
// there kept across drawings (an item by its place in its row), a field's text
// the browser's where it is typed in.
import { SettingsForm } from "../../../shared/settingsform.ts";
import { signal } from "@preact/signals";
import { type ComponentChildren, Fragment } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { ElementRefs } from "../../../shared/elementrefs.ts";
import { confirmed } from "../../../shared/ask.ts";
import { Button as SharedButton } from "../../../shared/button.tsx";
import { SettingRow, Switch } from "../../../shared/controls.tsx";
import { escapeMarkup, type Icons, iconsOf } from "../../../shared/icons.tsx";
import { TabButtons, TabPanel } from "../../../shared/tabs.tsx";
import { DEFAULT_SHORTCUT, MODULE_DESCRIPTIONS, MODULE_LABELS, MODULE_NAMES, type ModuleName, PATHS, readSettings, readShortcut } from "../config.ts";
import type { Own, ToolbarHost } from "../host.ts";
import { type Action, type ActionParam, withArgs } from "../core/action.ts";
import { type FavoriteItem, type Favorites, hasAction, pinOf, isActionItem, isKindItem, isSeparator, type KindItem, MAX_ICON, MAX_WIDTH, MIN_WIDTH, OWN_ICON, type Pin, type Show as ItemShow, slotItemOf, slotOf, widthOf } from "../core/favorites.ts";
import type { ItemField, ItemKind, ItemSlot } from "../core/items.ts";
import { defaultToolbars, docks, freeToolbarName, toolbarsSetting, type Input, inputOf, MAX_TOOLBARS, type Placement, PLACEMENTS, type ShowWhen, SHOWS, type Toolbar, toolbarFor, useToolbarFor, validateToolbarName } from "../core/toolbars.ts";
import { type Entry, findEntries } from "../core/search.ts";
import { ICONS } from "../icons.ts";
import { SETTINGS_VERSION } from "../migrations/index.ts";
import { reorder } from "../../../shared/drag.ts";
import { arrowStep } from "../../../shared/keys.ts";
import { addItem, type At, moveItem, moveRow, pinOrdered, placeItem, removeItem, unpinnedOutOfOrder, removeRow, sameRows, setLook, setOwn, setPin, setArg, setSlot, setSlotArg, setSlotField, setSlotOwn, stepOf, withArgRenamed } from "./favorites.ts";

// A zone of a docked toolbar's row: its items pinned left, the others, those pinned right
type Zone = "left" | "middle" | "right";

// The first field of a parameter in the panel open (an action with parameters just added: its values asked)
const BASE = "swb-settings";

/** The id of an item's look's panel (a slot's: its key after the item's), what its item's button controls */
const lookPanelId = (lookKey: string) => `${BASE}-look-${lookKey.replaceAll(":", "-")}`;

const TABS = [
  { id: "general", title: "General" },
  { id: "toolbars", title: "Toolbars" },
  { id: "modules", title: "Modules" },
];

// What the dialog calls the values of a toolbar
const PLACEMENT_LABELS: Readonly<Record<Placement, string>> = { selection: "By the selection", bottom: "Docked at the bottom", top: "Docked at the top" };
const SHOW_LABELS: Readonly<Record<ShowWhen, string>> = { always: "Always", writing: "While writing", selection: "After selecting text" };
const INPUT_LABELS: Readonly<Record<Input, string>> = { click: "Click", touch: "Touch" };

// SilverBullet's command turning its keyboard bar on or off on this device (plugs/editor/editor.plug.yaml)
const KEYBOARD_BAR_COMMAND = "Editor: Toggle Keyboard Bar";

export type SettingsContext = {
  readonly doc: Document;
  // Silverware Core's host: the settings read, the user asked and told, the host's UI option and command (its keyboard bar), the page loaded anew
  readonly host: Pick<ToolbarHost, "platform" | "uiOption" | "runCommand">;
  // What the init page hands over of its own (SilverBullet's own toolbar by a selection)
  readonly own: Pick<Own, "hostSelectionBar">;
  // Every action offered now (the modules turned on, the custom ones, the core's), over the toolbars edited (the
  // switch of toolbars offering and naming them: made or renamed here, before they are saved)
  readonly actions: (toolbars: readonly Toolbar[]) => readonly Action[];
  // The kinds of favourites the modules turned on give (core/items.ts)
  readonly kinds: () => readonly ItemKind[];
  // What draws and picks the favourites' own icons (Silverware Icons, or its stand-in); none: the stand-in
  readonly icons?: Icons;
  // Whether the settings can be saved here (else the dialog only shows them)
  readonly canSave: boolean;
  // Saves settings by path (undefined removes one)
  save(values: Readonly<Record<string, unknown>>): Promise<void>;
  // Saved, nothing to reload for: the toolbar takes the settings now
  saved(): void;
};

type Picking = { readonly row: number } | { readonly at: At; readonly key: string };

type Values = {
  shortcut: string;
  wordAtCaret: boolean;
  // The toolbars, each way of working used by one (core/toolbars.ts)
  toolbars: readonly Toolbar[];
  modules: Record<ModuleName, boolean>;
};

/** A part of the dialog (its tabs, body, foot) drawn by a method of its owner, again as a signal it read changes */
function DialogPart({ part }: { readonly part: () => ComponentChildren }) {
  return <>{part()}</>;
}

/**
 * A button of the dialog (shared/button.tsx): its text, or an icon's markup (`html`, named by `label` then, but where
 * `attrs` say otherwise)
 */
function Button({ class: className, "data-testid": testId, label, html, run, attrs, buttonRef }: { readonly class: string; readonly "data-testid"?: string; readonly label: string; readonly html?: string; readonly run: () => void; readonly attrs?: Readonly<Record<string, string | boolean | undefined>>; readonly buttonRef?: (element: HTMLElement | null) => void }) {
  return (
    <SharedButton class={className} data-testid={testId} buttonRef={buttonRef} title={html ? label : undefined} aria-label={html ? label : undefined} {...attrs} html={html || undefined} run={() => run()}>
      {html ? undefined : label}
    </SharedButton>
  );
}

/** A radio group's arrows (WAI-ARIA's): the radio before or after the one focused (round) focused and pressed */
function radioKeys(event: KeyboardEvent): void {
  const step = arrowStep(event.key);
  if (!step) return;
  const radios = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[role='radio']")];
  const at = radios.indexOf(event.target as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  const to = radios[(at + step + radios.length) % radios.length]!;
  to.focus();
  to.click();
}

/**
 * The box Silverware Icons' picker is drawn in (its own element: Preact gives the box no children), under an icon's
 * line; Esc there closes it, no further
 */
function PickerBox({ icons, picked, close }: { readonly icons: Icons; readonly picked: (value: string) => void; readonly close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // (What it was opened with: the picker made once, as it is drawn first)
  const handlers = useRef({ picked, close });
  handlers.current = { picked, close };
  useLayoutEffect(() => {
    const into = box.current;
    if (!into) return;
    const stop = icons.pick(into, {
      picked: (value) => handlers.current.picked(value),
      searchIcon: ICONS.search,
      shown: () => box.current?.scrollIntoView?.({ block: "nearest" }),
    });
    return stop;
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: its Esc that of the picker in it, caught as it bubbles
    <div
      ref={box}
      class={`${BASE}-icon-picker`} data-testid={`${BASE}-icon-picker`}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        e.preventDefault();
        handlers.current.close();
      }}
    />
  );
}

/**
 * What the Toolbars tab focuses (or measures, or drags) by its key once drawn: a toolbar's tab, its name, its choices,
 * Reset, a row's grip, Add and search, an item, its panel's controls (Show, Width, Pin, Change…, a slot, a parameter,
 * an own icon or label, Choose…, a field), the rows and lists dragged in; one ending in `:` the first of its kind drawn
 */
type FocusKey = string;

export class SettingsDialog {
  // (The tab's elements by their keys: shared/elementrefs.ts)
  private readonly elements = new ElementRefs<FocusKey>();
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  private initial: Values | undefined;
  // What the migrations changed as the settings were read (where the toolbar could not write it back): written with the version
  private migrated: Readonly<Record<string, unknown>> = {};
  // What it shows, signals its parts read (docs/silverware-preact.md, *State in an island*)
  private readonly values = signal<Values | undefined>(undefined);
  // Whether it saves, closing it asked first, a save at a time (shared/settingsform.ts)
  private readonly form = new SettingsForm({
    changed: () => Object.keys(this.changed()).length > 0,
    question: "Close the Silverware Toolbar settings without saving your changes?",
    ask: (question) => this.ask(question),
    failed: (e) => this.context.host.platform.ui.notify(`Silverware Toolbar: the settings could not be saved (${String(e)})`, { type: "error" }),
  });
  private readonly saving = this.form.saving;
  // The tab shown
  private readonly tab = signal("general");
  // The search of actions open: to add to a row, or for a slot of a kind's item; and what is typed in it
  private readonly picking = signal<Picking | undefined>(undefined);
  private readonly pickText = signal("");
  // The item whose look is being set (a panel under its row): its icon or label, the label's width
  private readonly adjusting = signal<(At & { readonly key?: string }) | undefined>(undefined);
  // Silverware Icons' picker open under the icon's line of the panel open (its `data-swb-look`)
  private readonly choosing = signal<string | undefined>(undefined);
  // Where the open panel's arrow points (px from its left; none: the style page's)
  private readonly pointerX = signal<number | undefined>(undefined);
  // The toolbar edited, by its index: the one this device uses first
  private readonly toolbarIndex = signal(0);
  // A name typed for the toolbar edited that cannot be its (said under its field; Save waits for one that can)
  private readonly naming = signal<{ readonly toolbar: number; readonly text: string; readonly problem: string } | undefined>(undefined);
  // SilverBullet's keyboard bar on, on a touch screen: the docked toolbar goes over it, its turning off offered
  private readonly keyboardBar = signal(false);
  // The host's own toolbar by a selection on (`own.hostSelectionBar`)
  private readonly hostBar = signal(false);

  constructor(private readonly context: SettingsContext) {
    this.dialogs = overlays.dialogs(context.doc, { base: BASE, closeIcon: ICONS.close });
    this.icons = context.icons ?? iconsOf(undefined);
  }

  private readonly icons: Icons;

  /** An item's own icon as the toolbar draws it (an emoji, `lucide:house`) */
  private ownIcon(value: string): string {
    return this.icons.markup(value, OWN_ICON);
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /** Reads the settings as configured now and shows them */
  async open(): Promise<void> {
    if (this.isOpen) return;
    const { settings: configured } = this.context.host.platform;
    const settings = await readSettings(configured);
    const modules = Object.fromEntries(MODULE_NAMES.map((name) => [name, settings.modules.has(name)])) as Record<ModuleName, boolean>;
    this.migrated = settings.migrated;
    this.initial = { shortcut: await readShortcut(configured), wordAtCaret: settings.wordAtCaret, toolbars: settings.toolbars, modules };
    // The toolbar this device shows first
    this.toolbarIndex.value = Math.max(0, settings.toolbars.indexOf(toolbarFor(settings.toolbars, inputOf(this.context.doc.defaultView))));
    this.naming.value = undefined;
    this.picking.value = undefined;
    this.adjusting.value = undefined;
    this.choosing.value = undefined;
    this.tab.value = "general";
    this.keyboardBar.value = await this.keyboardBarOn();
    this.hostBar.value = await this.hostBarOn();
    this.values.value = { ...this.initial, toolbars: settings.toolbars.map((toolbar) => ({ ...toolbar, rows: toolbar.rows.map((row) => [...row]) })), modules: { ...modules } };
    this.saving.value = false;
    this.render();
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }

  /** A question answered yes or no: SilverBullet's confirm, else the browser's */
  private ask(question: string): Promise<boolean> {
    const { host, doc } = this.context;
    return confirmed(host.platform.ui, question, { win: doc.defaultView });
  }

  /** A change of the values (a new object: what reads them is drawn again) */
  private setValues(change: Partial<Values>): void {
    const values = this.values.peek();
    if (values) this.values.value = { ...values, ...change };
  }

  private render(): void {
    this.dialog = this.dialogs.open({
      title: "Silverware Toolbar settings",
      subtitle: "For every page in the space: SilverBullet's configuration",
      bar: <DialogPart part={() => this.drawTabs()} />,
      content: <DialogPart part={() => this.drawBody()} />,
      footer: <DialogPart part={() => this.foot()} />,
      dismiss: () => this.form.dismiss(),
    });
    // (Drawn once it is there: where the panel's arrow points is measured)
    this.pointDetail();
  }

  private drawTabs(): ComponentChildren {
    return (
      <div class={`${BASE}-tabs`} role="tablist">
        <TabButtons base={BASE} prefix="swb" tabs={TABS} selected={this.tab.value} select={(id) => (this.tab.value = id)} />
      </div>
    );
  }

  private drawBody(): ComponentChildren {
    const tab = this.tab.value;
    return (
      <>
        <TabPanel base={BASE} prefix="swb" id="general" selected={tab}>
          {this.general()}
        </TabPanel>
        <TabPanel base={BASE} prefix="swb" id="toolbars" selected={tab}>
          {this.toolbarsTab()}
        </TabPanel>
        <TabPanel base={BASE} prefix="swb" id="modules" selected={tab}>
          {this.modules()}
        </TabPanel>
      </>
    );
  }

  /** General: SilverBullet's keyboard bar and its own toolbar by the selection where on, the key, the word at the cursor */
  private general(): ComponentChildren {
    const values = this.values.value!;
    return (
      <>
        {/* SilverBullet's keyboard bar on: said first, as it decides how the docked toolbar looks */}
        {this.keyboardBar.value ? this.keyboardBarNote() : null}
        {/* The host's own toolbar by a selection on: hidden by the style page, its turning off offered */}
        {this.hostBar.value ? this.hostBarNote() : null}
        <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
          <SettingRow base={BASE} name="Key for every action" hint="As SilverBullet writes keys (Ctrl-Shift-q, Alt-k); with nothing selected it shows the toolbar at the cursor. Applies after a reload." attrs={{ "data-swb-setting": PATHS.shortcut }}>
            <input
              class={`${BASE}-key`} data-testid={`${BASE}-key`}
              type="text"
              defaultValue={values.shortcut}
              spellcheck={false}
              placeholder={DEFAULT_SHORTCUT}
              onInput={(e) => this.setValues({ shortcut: e.currentTarget.value.trim() })}
            />
          </SettingRow>
          <SettingRow
            base={BASE}
            name="A word at the cursor as if selected"
            hint="With nothing selected, Bold (any inline format) and Clear formatting work on the word the cursor is in or touches: what spaces separate, without the punctuation at its ends (a period, a comma, quotes). The cursor stays where it was."
            attrs={{ "data-swb-setting": PATHS.wordAtCaret }}
          >
            <Switch
              base={BASE}
              on={values.wordAtCaret}
              changed={(on) => this.setValues({ wordAtCaret: on })}
            />
          </SettingRow>
        </div>
      </>
    );
  }

  /** Modules: each one's switch */
  private modules(): ComponentChildren {
    const values = this.values.value!;
    return (
      <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
        {MODULE_NAMES.map((name) => (
          <SettingRow key={name} base={BASE} name={MODULE_LABELS[name]} hint={MODULE_DESCRIPTIONS[name]}>
            <Switch
              base={BASE}
              on={values.modules[name]}
              box={{ "data-swb-module": name }}
              changed={(on) => this.setValues({ modules: { ...values.modules, [name]: on } })}
            />
          </SettingRow>
        ))}
      </div>
    );
  }

  /** Whether SilverBullet's keyboard bar is on, on a touch screen (its UI option; a release without it: off) */
  private async keyboardBarOn(): Promise<boolean> {
    const { host, doc } = this.context;
    if (!doc.defaultView?.matchMedia?.("(pointer: coarse)").matches) return false;
    try {
      return (await host.uiOption("keyboardBar")) === true;
    } catch {
      return false;
    }
  }

  /** Whether the host's own toolbar by a selection is on, on a computer, where the host draws it (none to ask: off) */
  private async hostBarOn(): Promise<boolean> {
    const host = this.context.own.hostSelectionBar;
    if (!host || this.context.doc.defaultView?.matchMedia?.("(pointer: coarse)").matches) return false;
    try {
      return (await host.shown()) === true;
    } catch {
      return false;
    }
  }

  /** The host's own toolbar by a selection is on: hidden (one toolbar by the selection), its turning off offered, so it is not drawn at all */
  private hostBarNote(): ComponentChildren {
    const { host, own } = this.context;
    const hint = "Silverware Toolbar hides it, so one toolbar shows by the text you select; turned off, SilverBullet does not draw it at all. For every device (SilverBullet's Configuration turns it on again).";
    return (
      <div key="host-bar" class={`${BASE}-card ${BASE}-advice`} data-testid={`${BASE}-advice`} data-swb-advice="host-selection-bar">
        <SettingRow base={BASE} name="SilverBullet's own toolbar by the selection is on" hint={hint} group>
          <Button
            class={`${BASE}-advice-button`} data-testid={`${BASE}-advice-button`}
            label="Turn it off"
            run={() => {
              void (async () => {
                try {
                  await own.hostSelectionBar!.turnOff();
                  this.hostBar.value = false;
                } catch (e) {
                  host.platform.ui.notify(`Silverware Toolbar: SilverBullet's toolbar by the selection could not be turned off (${String(e)})`, { type: "error" });
                }
              })();
            }}
          />
        </SettingRow>
      </div>
    );
  }

  /** SilverBullet's keyboard bar is on: one bar over the keyboard is enough, its turning off offered (on this device, at once: its own command) */
  private keyboardBarNote(): ComponentChildren {
    const { host } = this.context;
    const hint = "It shows over the keyboard too: the docked toolbar goes over it. Turned off here, on this device, at once (SilverBullet's command Editor: Toggle Keyboard Bar turns it on again).";
    return (
      <div key="keyboard-bar" class={`${BASE}-card ${BASE}-advice`} data-testid={`${BASE}-advice`}>
        <SettingRow base={BASE} name="SilverBullet's keyboard bar is on" hint={hint} group>
          <Button
            class={`${BASE}-advice-button`} data-testid={`${BASE}-advice-button`}
            label="Turn it off"
            run={() => {
              void (async () => {
                try {
                  await host.runCommand(KEYBOARD_BAR_COMMAND);
                  this.keyboardBar.value = false;
                } catch (e) {
                  host.platform.ui.notify(`Silverware Toolbar: SilverBullet's keyboard bar could not be turned off (${String(e)})`, { type: "error" });
                }
              })();
            }}
          />
        </SettingRow>
      </div>
    );
  }

  // ---- Favorites -------------------------------------------------------------

  /** Every action offered, over the toolbars edited */
  private actions(): readonly Action[] {
    return this.context.actions(this.values.value?.toolbars ?? []);
  }

  /** Every action and every list's choice, by id (the popup's search finds them the same way) */
  private known(): Map<string, Action> {
    const known = new Map<string, Action>();
    for (const action of this.actions()) {
      known.set(action.id, action);
      for (const choice of action.choices ?? []) known.set(choice.id, choice);
    }
    return known;
  }

  /** The toolbar edited */
  private get edited(): Toolbar {
    const toolbars = this.values.value!.toolbars;
    return toolbars[Math.min(this.toolbarIndex.value, toolbars.length - 1)]!;
  }

  /** Whether the toolbar edited docks: its rows lines, its pinned items at their ends (by the selection, pins only order a row) */
  private get docked(): boolean {
    return docks(this.edited.placement);
  }

  /** The rows of the toolbar edited, each in the order its pins say (as it shows them): its pinned items at its ends */
  private get rows(): Favorites {
    return pinOrdered(this.edited.rows);
  }

  /**
   * The toolbars changed, the tab drawn anew; `rowsKept`: the rows edited are
   * the same (renamed, its use, where or when changed), so an item's panel
   * or a search open stays
   */
  private setToolbars(toolbars: readonly Toolbar[], focus?: FocusKey, rowsKept = false): void {
    this.setValues({ toolbars });
    if (!rowsKept) {
      this.picking.value = undefined;
      this.adjusting.value = undefined;
    }
    this.drawToolbars(focus);
  }

  /** The toolbar at `i` shown, its tab focused (another's panels and searches closed) */
  private showToolbar(i: number): void {
    this.toolbarIndex.value = i;
    this.naming.value = undefined;
    this.picking.value = undefined;
    this.adjusting.value = undefined;
    this.drawToolbars(`toolbar:${i}`);
  }

  /**
   * The toolbars: one tab each (its name and, small, what shows it; the one
   * edited checked), New toolbar, Reset to defaults (every toolbar, asked
   * first); under them the one edited's card
   */
  private toolbarBar(): ComponentChildren {
    const values = this.values.value!;
    const full = values.toolbars.length >= MAX_TOOLBARS;
    return (
      <div class={`${BASE}-toolbars-bar`}>
        <div class={`${BASE}-toolbars-top`}>
          <div class={`${BASE}-toolbar-tabs-line`}>
            <div class={`${BASE}-toolbar-tabs`} role="radiogroup" aria-label="Toolbars">
              {values.toolbars.map((toolbar, i) => {
                // What it is used for, small after its name (none: kept to switch to)
                const uses = toolbar.useFor.map((input) => INPUT_LABELS[input]).join(" · ");
                return (
                  <button
                    key={i}
                    class={`${BASE}-toolbar-tab`} data-testid={`${BASE}-toolbar-tab`}
                    type="button"
                    data-swb-toolbar={String(i)}
                    ref={this.elements.ref(`toolbar:${i}`)}
                    aria-label={uses ? `${toolbar.name}, used for ${uses.replace(" · ", " and ")}` : `${toolbar.name}, not used`}
                    role="radio"
                    aria-checked={i === this.toolbarIndex.value ? "true" : "false"}
                    // (One stop of Tab, the toolbar shown; the arrows another, as a radio group's)
                    tabIndex={i === this.toolbarIndex.value ? 0 : -1}
                    onClick={(e) => {
                      e.preventDefault();
                      this.showToolbar(i);
                    }}
                    onKeyDown={(e) => {
                      const step = arrowStep(e.key);
                      if (!step) return;
                      e.preventDefault();
                      this.showToolbar((i + step + values.toolbars.length) % values.toolbars.length);
                    }}
                  >
                    <span class={`${BASE}-toolbar-tab-name`} data-testid={`${BASE}-toolbar-tab-name`}>{toolbar.name}</span>
                    {uses ? <span class={`${BASE}-toolbar-tab-for`} data-testid={`${BASE}-toolbar-tab-for`}>{uses}</span> : null}
                  </button>
                );
              })}
            </div>
            <Button
              class={`${BASE}-toolbar-new`} data-testid={`${BASE}-toolbar-new`}
              label="+ New toolbar"
              attrs={{ disabled: full, title: full ? `${MAX_TOOLBARS} toolbars at most` : undefined }}
              run={() => {
                const toolbars = [...values.toolbars, { name: freeToolbarName(values.toolbars, "Toolbar"), useFor: [], placement: "selection" as const, show: "selection" as const, rows: [[]] }];
                this.toolbarIndex.value = toolbars.length - 1;
                this.setToolbars(toolbars, "toolbar-name");
              }}
            />
          </div>
          <div class={`${BASE}-toolbars-actions`}>
            <Button
              class={`${BASE}-reset`} data-testid={`${BASE}-reset`}
              buttonRef={this.elements.ref("reset")}
              label="Reset to defaults"
              run={() => {
                void (async () => {
                  if (!(await this.ask("Put the default toolbars back (Float and Docked), in place of every toolbar?"))) return;
                  const toolbars = defaultToolbars(values.modules.gestures);
                  this.toolbarIndex.value = toolbars.indexOf(toolbarFor(toolbars, inputOf(this.context.doc.defaultView)));
                  this.naming.value = undefined;
                  this.setToolbars(
                    toolbars.map((toolbar) => ({ ...toolbar, rows: toolbar.rows.map((row) => [...row]) })),
                    "reset",
                  );
                })();
              }}
            />
          </div>
        </div>
        {this.toolbarCard()}
      </div>
    );
  }

  /**
   * The toolbar edited: its name (a field: renamed), what it is used for
   * (Click, Touch: given here, the toolbar showing it before no longer does),
   * where and when it shows, Duplicate, Delete (not the last; one in use asked
   * first, what it was used for going to the first left)
   */
  private toolbarCard(): ComponentChildren {
    const values = this.values.value!;
    const index = Math.min(this.toolbarIndex.value, values.toolbars.length - 1);
    const toolbar = values.toolbars[index]!;
    const naming = this.naming.value?.toolbar === index ? this.naming.value : undefined;
    const rename = (name: HTMLInputElement) => {
      const wrong = validateToolbarName(name.value, values.toolbars, index);
      if (wrong) {
        this.naming.value = { toolbar: index, text: name.value, problem: wrong };
        return;
      }
      this.naming.value = undefined;
      if (name.value.trim() === toolbar.name) {
        return;
      }
      // (Values of actions' parameters naming it, in any toolbar, follow it: a button switching to it)
      const refs = this.actions().flatMap((action) => (action.params ?? []).filter((param) => param.refersTo === "toolbar").map((param) => [action.id, param.key] as const));
      const follow = (rows: Favorites) => refs.reduce((all, [id, key]) => withArgRenamed(all, id, key, toolbar.name, name.value.trim()), rows);
      const renamed = values.toolbars.map((one, i) => ({ ...one, ...(i === index ? { name: name.value.trim() } : {}), rows: follow(one.rows) }));
      this.setToolbars(renamed, "toolbar-name", true);
    };
    // Where and when it shows (docked: its rows lines, its pinned items at their ends)
    const choice = <T extends string>(key: "placement" | "show", text: string, options: readonly T[], labels: Readonly<Record<T, string>>, value: T) => (
      <label class={`${BASE}-toolbar-choice`}>
        <span class={`${BASE}-look-name`}>{text}</span>
        <select
          class={`${BASE}-toolbar-${key}`}
          ref={this.elements.ref(`toolbar-${key}`)}
          value={value}
          onChange={(e) => {
            const picked = e.currentTarget.value;
            // (Docked or not: its rows drawn otherwise, its pinned items in boxes or not; an item's panel open stays)
            this.setToolbars(
              values.toolbars.map((one, i) => (i === index ? { ...one, [key]: picked } : one)),
              `toolbar-${key}`,
              true,
            );
          }}
        >
          {options.map((option) => (
            <option key={option} value={option} selected={option === value}>
              {labels[option]}
            </option>
          ))}
        </select>
      </label>
    );
    const full = values.toolbars.length >= MAX_TOOLBARS;
    const last = values.toolbars.length <= 1;
    return (
      <div class={`${BASE}-toolbar-line`}>
        <div class={`${BASE}-toolbar-head`}>
          <label class={`${BASE}-toolbar-label`}>
            <span class={`${BASE}-look-name`}>Name</span>
            <input
              class={`${BASE}-toolbar-name`} data-testid={`${BASE}-toolbar-name`}
              ref={this.elements.ref("toolbar-name")}
              type="text"
              value={naming?.text ?? toolbar.name}
              spellcheck={false}
              aria-label="The toolbar's name"
              onChange={(e) => rename(e.currentTarget)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                rename(e.currentTarget);
              }}
            />
          </label>
          <div class={`${BASE}-toolbar-buttons`}>
            <Button
              class={`${BASE}-toolbar-duplicate`} data-testid={`${BASE}-toolbar-duplicate`}
              label="Duplicate"
              attrs={{ disabled: full }}
              run={() => {
                const toolbars = [...values.toolbars, { ...toolbar, name: freeToolbarName(values.toolbars, `${toolbar.name} copy`), useFor: [], rows: toolbar.rows.map((row) => [...row]) }];
                this.toolbarIndex.value = toolbars.length - 1;
                this.setToolbars(toolbars, "toolbar-name");
              }}
            />
            <Button
              class={`${BASE}-toolbar-delete`} data-testid={`${BASE}-toolbar-delete`}
              label="Delete"
              attrs={{ disabled: last, title: last ? "One toolbar at least" : undefined }}
              run={() => {
                void (async () => {
                  const used = toolbar.useFor.map((input) => INPUT_LABELS[input]).join(" and ");
                  const question = used ? `Delete the toolbar ${toolbar.name}? ${used} then show ${values.toolbars.find((_, i) => i !== index)!.name}.` : `Delete the toolbar ${toolbar.name}?`;
                  if (!(await this.ask(question))) return;
                  let toolbars = values.toolbars.filter((_, i) => i !== index);
                  for (const input of toolbar.useFor) toolbars = useToolbarFor(toolbars, 0, input);
                  this.toolbarIndex.value = Math.max(0, index - 1);
                  this.naming.value = undefined;
                  this.setToolbars(toolbars, `toolbar:${this.toolbarIndex.value}`);
                })();
              }}
            />
          </div>
        </div>
        <span class={`${BASE}-toolbar-problem`} data-testid={`${BASE}-toolbar-problem`} role="status">
          {naming?.problem ?? ""}
        </span>
        {/* What it is used for: picked here (the toolbar using it before no longer is); used already: told how to change it */}
        <div class={`${BASE}-toolbar-use-line`}>
          <span class={`${BASE}-look-name`}>Used for</span>
          <div class={`${BASE}-look-shows ${BASE}-toolbar-uses`} role="group" aria-label="Used for">
            {(["click", "touch"] as const).map((input) => {
              const text = INPUT_LABELS[input];
              const on = toolbar.useFor.includes(input);
              return (
                <Button
                  key={input}
                  class={`${BASE}-look-show ${BASE}-toolbar-use`}
                  data-testid={`${BASE}-toolbar-use`}
                  buttonRef={this.elements.ref(`toolbar-use:${input}`)}
                  label={text}
                  attrs={{ "data-swb-use": input, "aria-pressed": on ? "true" : "false", title: on ? `${text} shows this toolbar: pick another for ${text} to change it` : `Show this toolbar for ${text} (in place of ${toolbarFor(values.toolbars, input).name})` }}
                  run={() => {
                    if (!on) this.setToolbars(useToolbarFor(values.toolbars, index, input), `toolbar-use:${input}`, true);
                  }}
                />
              );
            })}
          </div>
        </div>
        <div class={`${BASE}-toolbar-choices`}>
          {choice("placement", "Where", PLACEMENTS, PLACEMENT_LABELS, toolbar.placement)}
          {choice("show", "When", SHOWS, SHOW_LABELS, toolbar.show)}
        </div>
      </div>
    );
  }

  /**
   * The Toolbars tab drawn anew from the values (Silverware Icons' picker closed); `focus`: the element to focus after it,
   * by its key (`FocusKey`; one ending in `:` the first of those, a panel's first field)
   */
  private drawToolbars(focus?: FocusKey): void {
    this.choosing.value = undefined;
    // (Once Preact has drawn the change)
    afterDrawn(() => {
      this.pointDetail();
      const focused = focus?.endsWith(":") ? this.elements.all(focus)[0] : focus ? this.elements.get(focus) : undefined;
      focused?.focus({ preventScroll: true });
      // A search opened: in view with its list, above an on-screen keyboard already there; an item's panel in view
      const detail = this.elements.get("detail");
      (focused?.closest<HTMLElement>("[data-sw-reveal]") ?? (focused && detail?.contains(focused) ? detail : undefined))?.scrollIntoView?.({ block: "nearest" });
    });
  }

  /** The Toolbars tab: the toolbars, the one edited's card, its rows */
  private toolbarsTab(): ComponentChildren {
    const known = this.known();
    return (
      <>
        {this.toolbarBar()}
        {/* … is a toolbar's: one without it anywhere gets it at its end */}
        {hasAction(this.rows, "actions.more", this.context.kinds()) ? null : this.moreWarning()}
        <p class={`${BASE}-intro`}>Click an item to change how it shows. Drag items and rows to reorder them (by finger, hold an item a moment first).</p>
        <div class={`${BASE}-rows`} ref={this.elements.ref("rows")}>{this.rows.map((row, r) => this.rowBlock(row, r, known))}</div>
        <Button
          class={`${BASE}-add-row`}
          buttonRef={this.elements.ref("add-row")}
          label="Add row"
          run={() => {
            const rows = [...this.rows, []];
            this.picking.value = { row: rows.length - 1 };
            this.pickText.value = "";
            this.edit(rows, `pick-field:${rows.length - 1}`);
          }}
        />
      </>
    );
  }

  /** A row: its grip, name and ×, its items (docked: in its zones), Add, an item's panel and the search where open for it */
  private rowBlock(row: readonly FavoriteItem[], r: number, known: Map<string, Action>): ComponentChildren {
    const picking = this.picking.value;
    const open = !!picking && "row" in picking && picking.row === r;
    const detail = this.detailOf(r);
    // An item's panel where the row's item is: under its line in its list, or for an item pinned (docked), under the
    // row's two boxes of pinned items, as they are narrow; else after the row
    const item = detail ? row[detail.at.index] : undefined;
    const where = !detail ? undefined : !item ? "row" : this.docked && pinOf(item) ? "pins" : "item";
    return (
      <div key={r} class={`${BASE}-favrow`} data-testid={`${BASE}-favrow`} data-swb-row={String(r)} ref={this.elements.ref(`favrow:${r}`)}>
        <div class={`${BASE}-favhead`}>
          {this.rowGrip(r)}
          <span>{`Row ${r + 1}`}</span>
          {/* The row gone, its items with it */}
          <Button
            class={`${BASE}-row-remove`} data-testid={`${BASE}-row-remove`}
            label={`Remove row ${r + 1}`}
            html={ICONS.close}
            run={() => {
              this.picking.value = undefined;
              this.edit(removeRow(this.rows, r), "add-row");
            }}
          />
        </div>
        {/* Docked: its pinned items in boxes at its ends; by the selection one list (a pinned item marked) */}
        {this.docked ? this.zones(row, r, known, where === "pins" ? detail : undefined, where === "item" ? detail : undefined) : this.itemList(row, r, undefined, known, where === "item" ? detail : undefined)}
        <Button class={`${BASE}-add`} data-testid={`${BASE}-add`} buttonRef={this.elements.ref(`add:${r}`)} label={open ? "Close" : "Add"} attrs={{ "aria-expanded": open ? "true" : "false" }} run={() => this.openPicking({ row: r })} />
        {where === "row" ? this.detailPanel(detail!, known) : null}
        {/* The search for the row (Add): under its Add */}
        {open ? this.picker(picking) : null}
      </div>
    );
  }

  /** The item a panel or a slot's search is open for in a row, and the slot */
  private detailOf(r: number): { readonly at: At; readonly key: string | undefined; readonly look: boolean; readonly slotPicking: Extract<Picking, { at: At }> | undefined } | undefined {
    const adjusting = this.adjusting.value;
    const picking = this.picking.value;
    const slotPicking = picking && "at" in picking && picking.at.row === r ? picking : undefined;
    if (adjusting?.row !== r && !slotPicking) return undefined;
    const look = adjusting?.row === r;
    const at = look ? { row: adjusting.row, index: adjusting.index } : slotPicking!.at;
    return { at, key: look ? adjusting.key : slotPicking!.key, look, slotPicking };
  }

  /** An item's panel (its look, a slot's) and the search for its slot, said whose it is: the item's icon and name (a slot's: its name after the item's) */
  private detailPanel(detail: NonNullable<ReturnType<SettingsDialog["detailOf"]>>, known: Map<string, Action>): ComponentChildren {
    const { at, key } = detail;
    const shown = this.rows[at.row]?.[at.index];
    const kind = shown && isKindItem(shown) ? this.context.kinds().find((k) => k.type === shown.type) : undefined;
    const slot = key ? kind?.slots.find((one) => one.key === key)?.label : undefined;
    const look = shown ? this.itemLook(shown, known) : undefined;
    // (A kind's item by its kind: its chip's name is its first slot's action)
    const name = kind?.label ?? look?.name ?? "";
    return (
      <div key="detail" class={`${BASE}-detail`} ref={this.elements.ref("detail")} style={this.pointerX.value === undefined ? undefined : { "--swb-pointer-x": `${this.pointerX.value}px` }}>
        <div class={`${BASE}-detail-head`}>
          <span class={`${BASE}-item-icon`} data-testid={`${BASE}-item-icon`} dangerouslySetInnerHTML={{ __html: look?.icon ?? "" }} />
          <span class={`${BASE}-detail-name`}>{slot ? `${name} · ${slot}` : name}</span>
        </div>
        {detail.look ? this.lookPanel({ ...at, ...(key ? { key } : {}) }) : null}
        {detail.slotPicking ? this.picker(detail.slotPicking) : null}
      </div>
    );
  }

  /** The open item's panel's arrow at the middle of the item (or of its slot) it is for, once laid out (drawn again where it moved) */
  private pointDetail(): void {
    const detail = this.elements.get("detail");
    const adjusting = this.adjusting.value;
    const picking = this.picking.value;
    const at = adjusting ?? (picking && "at" in picking ? picking.at : undefined);
    if (!detail || !at) return;
    // (The item's chip, for a slot's panel too: its slots are in its panel, not in the chip)
    const target = this.elements.get(`item:${at.row}:${at.index}`);
    if (!target) return;
    const box = detail.getBoundingClientRect();
    const of = target.getBoundingClientRect();
    // (Not laid out: jsdom, a hidden tab; the CSS's default)
    if (!box.width) return;
    const x = Math.round(Math.max(14, Math.min(box.width - 14, of.left + of.width / 2 - box.left)));
    if (x === this.pointerX.value) return;
    this.pointerX.value = x;
  }

  /**
   * … missing from the toolbar edited: said so (it shows at the toolbar's end), and a button putting it there in the
   * last row (docked: pinned right, at its line's end)
   */
  private moreWarning(): ComponentChildren {
    return (
      <p class={`${BASE}-warning`} data-testid={`${BASE}-warning`}>
        Every action (…) is required: this toolbar does not have it, so it is added at its end. Add it anywhere (a gesture button's swipe too) to put it there.{" "}
        <Button
          class={`${BASE}-warning-add`} data-testid={`${BASE}-warning-add`}
          label="Add it at the end"
          run={() => {
            const rows = this.rows.length ? this.rows : [[]];
            const row = rows.length - 1;
            const item: FavoriteItem = this.docked ? { id: "actions.more", pin: "right" } : { id: "actions.more" };
            this.edit(addItem(rows, row, item), `add:${row}`);
          }}
        />
      </p>
    );
  }

  /**
   * A row's items as a list (`zone`: a docked toolbar's, those of one zone of
   * it: pinned left, the others, pinned right), each at its index in the row;
   * `detail`: an item's panel under it, a line of its own (the items after it below it)
   */
  private itemList(row: readonly FavoriteItem[], r: number, zone: Zone | undefined, known: Map<string, Action>, detail?: NonNullable<ReturnType<SettingsDialog["detailOf"]>>): ComponentChildren {
    const pin = zone === "middle" ? undefined : zone;
    const children: ComponentChildren[] = [];
    row.forEach((item, i) => {
      if (zone && pinOf(item) !== pin) return;
      children.push(this.itemElement(item, { row: r, index: i }, known));
      if (detail?.at.index === i) children.push(this.detailPanel(detail, known));
    });
    // (A pinned box empty: its name over it says what it is)
    if (!children.length && (!zone || zone === "middle"))
      children.push(
        <span key="empty" class={`${BASE}-empty`}>
          Empty
        </span>,
      );
    const pinned = zone && zone !== "middle";
    return (
      <div
        class={`${BASE}-items${zone ? ` ${BASE}-zone-${zone}` : ""}`}
        role="list"
        data-swb-items={String(r)}
        ref={this.elements.ref(`items:${r}:${zone ?? ""}`)}
        data-swb-zone={zone}
        aria-label={pinned ? (zone === "left" ? `Row ${r + 1}, pinned left` : `Row ${r + 1}, pinned right`) : undefined}
        title={pinned ? `At the ${zone} end of this row's line where the toolbar is docked, out of what scrolls` : undefined}
      >
        {children}
      </div>
    );
  }

  /**
   * A docked toolbar's row: on top its two boxes of items pinned left and right, side
   * by side as the ends of its docked line (shown empty too, named, to drag
   * an item into), under them its other items; `pins`: a pinned item's panel under the boxes
   */
  private zones(row: readonly FavoriteItem[], r: number, known: Map<string, Action>, pins: NonNullable<ReturnType<SettingsDialog["detailOf"]>> | undefined, middle: NonNullable<ReturnType<SettingsDialog["detailOf"]>> | undefined): ComponentChildren {
    return (
      <div class={`${BASE}-zones`} data-testid={`${BASE}-zones`}>
        <div class={`${BASE}-pins`}>
          {(["left", "right"] as const).map((zone) => (
            <div key={zone} class={`${BASE}-pin-box ${BASE}-pin-box-${zone}`}>
              <span class={`${BASE}-pin-name`}>{zone === "left" ? "Pinned left" : "Pinned right"}</span>
              {this.itemList(row, r, zone, known)}
            </div>
          ))}
        </div>
        {pins ? this.detailPanel(pins, known) : null}
        {this.itemList(row, r, "middle", known, middle)}
      </div>
    );
  }

  /** How an item shows in its row: its icon's markup, its name, and a kind's corners (its other slots' icons) */
  private itemLook(item: FavoriteItem, known: Map<string, Action>): { readonly icon: string; readonly name: string; readonly hints: readonly (string | undefined)[] } {
    if (isSeparator(item)) return { icon: "", name: "Separator", hints: [] };
    if (isKindItem(item)) {
      // A kind's, as the toolbar shows it: its first slot's action (a gesture button's Click), the others' small in
      // its corners (its swipes); a kind without slots its own icon and label (a snippet's)
      const kind = this.context.kinds().find((k) => k.type === item.type);
      const looks = kind ? kind.slots.map((slot) => this.slotLook(item, slot, known)) : [];
      const main = looks[0];
      const ownIcon = kind?.ownLook && typeof item.icon === "string" && item.icon ? item.icon : undefined;
      const ownLabel = kind?.ownLook && typeof item.label === "string" && item.label ? item.label : undefined;
      const icon = main?.glyph ? this.ownIcon(main.glyph) : main ? main.icon : ownIcon ? this.ownIcon(ownIcon) : (kind?.icon ?? "");
      const hints = looks.slice(1).map((look) => (look ? (look.glyph ? this.ownIcon(look.glyph) : look.icon) : undefined));
      return { icon, name: main?.label ?? ownLabel ?? kind?.label ?? item.type, hints };
    }
    // (With its parameters' values: named by them, as the toolbar names it)
    const found = known.get(item.id);
    const action = found && withArgs(found, item.args);
    // Its own icon and label, as the toolbar shows them
    return { icon: item.icon ? this.ownIcon(item.icon) : (action?.icon ?? ""), name: item.label ?? action?.label ?? item.id, hints: [] };
  }

  private itemElement(item: FavoriteItem, at: At, known: Map<string, Action>): ComponentChildren {
    const look = this.itemLook(item, known);
    const classes = [`${BASE}-item`];
    let title: string | undefined;
    let face: ComponentChildren;
    // (A kind's: what it is and what it holds, its corners' icons not read out)
    const kind = isKindItem(item) ? this.context.kinds().find((k) => k.type === item.type) : undefined;
    if (isSeparator(item)) {
      // As the toolbar shows it: a line (its name for a screen reader and in its tooltip)
      classes.push(`${BASE}-separator`, `${BASE}-iconly`);
      title = "Separator";
      face = <span class={`${BASE}-item-icon`} data-testid={`${BASE}-item-icon`} />;
    } else if (isKindItem(item)) {
      // Its slots and fields are set in its panel (the dialog knows nothing of what they are for)
      classes.push(`${BASE}-kind`);
      face = (
        <span class={`${BASE}-item-face`}>
          <span class={`${BASE}-item-icon`} data-testid={`${BASE}-item-icon`} dangerouslySetInnerHTML={{ __html: look.icon }} />
          {look.hints.map((hint, i) => (hint === undefined ? null : <span key={i} class={`${BASE}-item-hint ${BASE}-item-hint-${i + 1}`} data-testid={`${BASE}-item-hint-${i + 1}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: hint }} />))}
        </span>
      );
      if (item.show !== "label") classes.push(`${BASE}-iconly`);
      if (!kind) {
        classes.push(`${BASE}-unknown`);
        title = `No module turned on gives the kind ${item.type}: the toolbar leaves it out`;
      } else {
        // Marked for what is wrong with it, where the toolbar leaves it out; else said what it holds
        const problem = this.itemProblem(item, kind);
        if (problem) classes.push(`${BASE}-unknown`);
        title = problem ? `${problem}: the toolbar leaves it out` : this.kindTitle(item, kind, known);
      }
    } else {
      face = <span class={`${BASE}-item-icon`} data-testid={`${BASE}-item-icon`} dangerouslySetInnerHTML={{ __html: look.icon }} />;
      // As it shows in the toolbar: its icon alone (its name for a screen reader and in its tooltip), or its label too
      if (item.show !== "label") {
        classes.push(`${BASE}-iconly`);
        title = look.name;
      }
      if (!known.get(item.id)) {
        classes.push(`${BASE}-unknown`);
        title = `No action has the id ${item.id} (its module is off, or it is not defined): the toolbar leaves it out`;
      }
    }
    // A label's fixed width, as in the toolbar (an ellipsis where longer)
    const fixed = !isSeparator(item) && item.show === "label" && item.width ? item.width : undefined;
    if (fixed) {
      classes.push(`${BASE}-fixed`);
      title ||= look.name;
    }
    // Pinned, by the selection: a pin by its name (what it does where docked)
    const pin = isSeparator(item) ? undefined : item.pin;
    const said = kind && isKindItem(item) ? this.kindTitle(item, kind, known) : look.name;
    const open = this.adjusting.value?.row === at.row && this.adjusting.value.index === at.index;
    return (
      <div
        key={at.index}
        class={classes.join(" ")}
        data-testid={isKindItem(item) ? `${BASE}-kind` : `${BASE}-item`}
        // (Drawn as its icon alone: its state, as tests read it)
        data-swb-iconly={classes.includes(`${BASE}-iconly`) ? "" : undefined}
        role="listitem"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: an item focused to act on by its keys (Enter its look, Delete removes it, Alt+arrows move it); no widget's role fits (an option's arrows would pick)
        tabIndex={0}
        data-swb-item={`${at.row}:${at.index}`}
        ref={this.elements.ref(`item:${at.row}:${at.index}`)}
        title={title}
        style={fixed ? { "--swb-width": `${fixed}ch` } : undefined}
        // Its look set in a panel under its row: a click, Enter, or its button saying whether the panel is open (a listitem takes no aria-expanded)
        aria-label={`${said}${pin ? `, pinned ${pin}` : ""}, row ${at.row + 1}, item ${at.index + 1}`}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            const moved = this.step(at, e.key);
            if (!moved) return;
            // Its panel open: with it where it went (its pin changed, it is another object)
            const adjusting = this.adjusting.value;
            const opened = adjusting?.row === at.row && adjusting.index === at.index;
            if (opened) this.adjusting.value = { ...moved.at, ...(adjusting.key ? { key: adjusting.key } : {}) };
            this.edit(moved.rows, `item:${moved.at.row}:${moved.at.index}`, !opened);
          } else if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            this.removeAt(at);
          } else if (e.key === "Enter" && !isSeparator(item)) {
            e.preventDefault();
            this.toggleLook(at);
          }
        }}
        onPointerDown={(e) => {
          // (Not from its controls: its buttons, a field typed in)
          if (e.button !== 0 || (e.target instanceof Element && e.target.closest("button, input, textarea"))) return;
          const element = e.currentTarget;
          // (Where it was: put back there as it ends, the rows drawn in the order let go in)
          const home = { parent: element.parentNode, next: element.nextSibling };
          const back = () => {
            if (home.parent && (element.parentNode !== home.parent || element.nextSibling !== home.next)) home.parent.insertBefore(element, home.next);
          };
          reorder(e, {
            element,
            base: BASE,
            layer: this.dialog?.element,
            flow: "inline",
            // A finger takes it once held: moved before, it scrolls the tab
            hold: true,
            containers: () => this.elements.all("items:"),
            items: (container) => this.elements.all("item:").filter((one) => one.parentElement === container),
            done: (to) => {
              // The list let go in: its row, and a docked toolbar's its zone (pinned left, the others, pinned right)
              const list = to ? this.elements.all("items:")[to.container] : undefined;
              const row = Number(list?.dataset.swbItems);
              const zone = list?.dataset.swbZone as Zone | undefined;
              back();
              if (!to || !list || !Number.isInteger(row)) return this.drawToolbars();
              // (By the selection: the order as made, a pin that would undo it gone)
              const moved = zone ? placeItem(this.rows, at, { row, zone: zone === "middle" ? undefined : zone, index: to.index }) : { rows: unpinnedOutOfOrder(moveItem(this.rows, at, { row, index: to.index })), at: { row, index: to.index } };
              if (sameRows(moved.rows, this.rows)) return this.drawToolbars();
              this.adjusting.value = undefined;
              this.edit(moved.rows, `item:${moved.at.row}:${moved.at.index}`);
            },
            // A click (a tap): its look's panel opened or closed (a separator has none)
            ...(isSeparator(item) ? {} : { clicked: () => this.toggleLook(at) }),
          });
        }}
      >
        {face}
        <span class={`${BASE}-item-name`} data-testid={`${BASE}-item-name`}>{look.name}</span>
        {pin && !this.docked ? <span class={`${BASE}-item-pin`} title={`Pinned ${pin} when docked`} dangerouslySetInnerHTML={{ __html: ICONS.pin }} /> : null}
        {isSeparator(item) ? null : (
          <Button
            class={`${BASE}-item-look`}
            data-testid={`${BASE}-item-look`}
            label={`Look of ${said}`}
            html={ICONS.chevronDown}
            attrs={{ "aria-expanded": open ? "true" : "false", "aria-controls": open ? lookPanelId(`${at.row}:${at.index}`) : undefined }}
            run={() => this.toggleLook(at)}
          />
        )}
        <Button class={`${BASE}-remove`} data-testid={`${BASE}-remove`} label={`Remove ${said}`} html={ICONS.close} run={() => this.removeAt(at)} />
      </div>
    );
  }

  /**
   * Where Alt+arrows move an item, and the rows then: ← → within its row (a
   * docked toolbar's: within its zone, pinned or not), ↑ ↓ into the row above or below (the
   * same zone, at the same place in it); undefined: nowhere
   */
  private step(at: At, key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"): { readonly rows: Favorites; readonly at: At } | undefined {
    const rows = this.rows;
    if (!this.docked) {
      const to = stepOf(rows, at, key);
      return to && { rows: unpinnedOutOfOrder(moveItem(rows, at, to)), at: to };
    }
    const row = rows[at.row];
    const item = row?.[at.index];
    if (!row || !item) return undefined;
    const pin = pinOf(item);
    const zone = row.filter((other) => pinOf(other) === pin);
    const place = zone.indexOf(item);
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const index = place + (key === "ArrowLeft" ? -1 : 1);
      return index >= 0 && index < zone.length ? placeItem(rows, at, { row: at.row, zone: pin, index }) : undefined;
    }
    const other = at.row + (key === "ArrowUp" ? -1 : 1);
    return rows[other] ? placeItem(rows, at, { row: other, zone: pin, index: place }) : undefined;
  }

  /** An item's look's panel opened, or closed where open (one at a time) */
  private toggleLook(at: At): void {
    const open = this.adjusting.value?.row === at.row && this.adjusting.value.index === at.index && !this.adjusting.value.key;
    this.adjusting.value = open ? undefined : at;
    this.picking.value = undefined;
    // (Opened: its Show focused, as it is now)
    const item = this.rows[at.row]?.[at.index];
    this.drawToolbars(open ? `item:${at.row}:${at.index}` : `show:${item && !isSeparator(item) && item.show === "label" ? "label" : "icon"}`);
  }

  /** A slot's panel opened (its action, its own icon and label), or closed where open */
  private toggleSlot(at: At, key: string): void {
    // (Closed: back to its item's panel, where the slots are)
    const open = this.adjusting.value?.row === at.row && this.adjusting.value.index === at.index && this.adjusting.value.key === key;
    this.adjusting.value = open ? { row: at.row, index: at.index } : { ...at, key };
    this.picking.value = undefined;
    this.drawToolbars(open ? `slot:${key}` : "look-change");
  }

  /**
   * An item's look, under its row, each setting on a line of its own: shown as
   * its icon or with its label; with its label, that label's width in
   * characters (empty: as wide as it is; kept within MIN_WIDTH and MAX_WIDTH);
   * an action's own icon and label. For a slot of a kind's item: its panel.
   */
  private lookPanel(at: At & { readonly key?: string }): ComponentChildren {
    if (at.key) return this.slotPanel(at, at.key);
    const lookKey = `${at.row}:${at.index}`;
    const item = this.rows[at.row]?.[at.index];
    if (!item || isSeparator(item)) return <div class={`${BASE}-look`} data-swb-look={lookKey} />;
    const labeled = item.show === "label";
    const width = labeled ? item.width : undefined;
    const set = (show: ItemShow, w: number | undefined, focus: string) => this.edit(setLook(this.rows, at, show, w), focus);
    // A kind's slots (each its action, its own panel opened by a click) and fields, a line each
    const kind = isKindItem(item) ? this.context.kinds().find((k) => k.type === item.type) : undefined;
    const known = this.known();
    const lines: ComponentChildren[] = [
      // Each setting a line of its own, named as its property in the configuration (show, width), the names one under another
      <div key="show" class={`${BASE}-look-line`}>
        <span class={`${BASE}-look-name`}>Show</span>
        <div class={`${BASE}-look-shows`} role="radiogroup" aria-label="Shows as" onKeyDown={radioKeys}>
          {(
            [
              ["icon", "Icon", ICONS.iconOnly],
              ["label", "Label", ICONS.label],
            ] as const
          ).map(([show, label, icon]) => (
            <Button key={show} class={`${BASE}-look-show`} buttonRef={this.elements.ref(`show:${show}`)} label={label} html={`${icon}<span>${escapeMarkup(label)}</span>`} attrs={{ "data-swb-show": show, role: "radio", "aria-checked": (show === "label") === labeled ? "true" : "false", tabIndex: (show === "label") === labeled ? "0" : "-1", title: undefined, "aria-label": undefined }} run={() => set(show, width, `show:${show}`)} />
          ))}
        </div>
      </div>,
    ];
    if (labeled)
      lines.push(
        <label key="width" class={`${BASE}-look-line`}>
          <span class={`${BASE}-look-name`}>Width</span>
          <input
            class={`${BASE}-look-width`} data-testid={`${BASE}-look-width`}
            ref={this.elements.ref("look-width")}
            type="number"
            min={String(MIN_WIDTH)}
            max={String(MAX_WIDTH)}
            step="1"
            placeholder="auto"
            value={width ? String(width) : ""}
            aria-label={`The label's width in characters, ${MIN_WIDTH} to ${MAX_WIDTH} (empty: as wide as it is)`}
            onChange={(e) => set("label", e.currentTarget.value.trim() === "" ? undefined : widthOf(Number(e.currentTarget.value)), "look-width")}
          />
          <span class={`${BASE}-look-unit`}>characters</span>
        </label>,
      );
    // Pinned at an end of its row's line where docked (the keyboard's way to what dragging into a zone does)
    lines.push(this.pinLine(at, item.pin));
    // Its action's parameters, a line each (as the action declares them)
    if (isActionItem(item)) {
      const params = known.get(item.id)?.params ?? [];
      lines.push(...params.map((param) => this.paramLine(param, item.args?.[param.key], (value) => setArg(this.rows, at, param.key, value))));
    }
    if (kind && isKindItem(item) && (kind.slots.length || kind.fields?.length))
      lines.push(
        <div key="slots" class={`${BASE}-slots`}>
          {kind.slots.map((slot) => this.slotButton(item, at, slot, known))}
          {(kind.fields ?? []).map((field) => this.fieldInput(item, field, (value) => setSlot(this.rows, at, field.key, value)))}
        </div>,
      );
    // An action's own icon and label (its label whatever it shows: its tooltip too), or a kind's whose items have their own
    if (isActionItem(item) || kind?.ownLook) {
      const placeholder = isActionItem(item) ? (known.get(item.id)?.label ?? item.id) : "Its name";
      const own = (key: "icon" | "label") => (typeof item[key] === "string" ? (item[key] as string) : undefined);
      const setOwnOf = (key: "icon" | "label") => (value: string | undefined) => setOwn(this.rows, at, key, value);
      lines.push(...this.ownLines(lookKey, own("icon"), own("label"), placeholder, setOwnOf));
    }
    return this.closing(lookKey, lines, () => this.toggleLook(at));
  }

  /** Where an item is pinned in its row: None, Left, Right (by the selection, for when the toolbar docks) */
  private pinLine(at: At, pin: Pin | undefined): ComponentChildren {
    return (
      <div key="pin" class={`${BASE}-look-line`} title="At an end of this row's line where the toolbar is docked, out of what scrolls">
        <span class={`${BASE}-look-name`}>Pin</span>
        <div class={`${BASE}-look-shows`} role="radiogroup" aria-label="Pinned" onKeyDown={radioKeys}>
          {(
            [
              [undefined, "None"],
              ["left", "Left"],
              ["right", "Right"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value ?? "none"}
              class={`${BASE}-look-show ${BASE}-look-pin`}
              buttonRef={this.elements.ref(`pin:${value ?? "none"}`)}
              label={label}
              attrs={{ "data-swb-pin": value ?? "none", role: "radio", "aria-checked": value === pin ? "true" : "false", tabIndex: value === pin ? "0" : "-1" }}
              run={() => {
                const moved = setPin(this.rows, at, value);
                // Its panel follows it (made anew where it goes)
                this.adjusting.value = moved.at;
                this.edit(moved.rows, `pin:${value ?? "none"}`, false);
              }}
            />
          ))}
        </div>
        {this.docked ? null : <span class={`${BASE}-look-unit`}>applies when docked</span>}
      </div>
    );
  }

  /** A slot's or a slot's item's line: its action (or kind) and Change… opening the search for another */
  private actionLine(at: At, key: string, icon: string, what: string): ComponentChildren {
    const picking = this.picking.value;
    const open = !!picking && "at" in picking && picking.key === key && picking.at.row === at.row && picking.at.index === at.index;
    return (
      <div key="action" class={`${BASE}-look-line`}>
        <span class={`${BASE}-look-name`}>Action</span>
        <span class={`${BASE}-look-action`} data-testid={`${BASE}-look-action`} dangerouslySetInnerHTML={{ __html: `<span class="${BASE}-item-icon" data-testid="${BASE}-item-icon">${icon}</span><span>${escapeMarkup(what)}</span>` }} />
        <Button class={`${BASE}-look-change`} data-testid={`${BASE}-look-change`} buttonRef={this.elements.ref("look-change")} label={open ? "Close" : "Change…"} attrs={{ "aria-expanded": open ? "true" : "false" }} run={() => this.openPicking({ at, key })} />
      </div>
    );
  }

  /**
   * A slot of a kind's item (a gesture button's Click, Swipe up): its action,
   * Change… opening the search for another (another's: its own look gone), and
   * where it has one, its own icon and label, as an action's item has them
   */
  private slotPanel(at: At, key: string): ComponentChildren {
    const lookKey = `${at.row}:${at.index}:${key}`;
    const item = this.rows[at.row]?.[at.index];
    const slot = item && isKindItem(item) ? this.context.kinds().find((k) => k.type === item.type)?.slots.find((s) => s.key === key) : undefined;
    if (!item || !isKindItem(item) || !slot) return <div class={`${BASE}-look`} data-swb-look={lookKey} />;
    const inner = slotItemOf(item[key]);
    if (inner) return this.closing(lookKey, this.slotItemLines(at, key, inner), () => this.toggleSlot(at, key));
    const ref = slotOf(item[key]);
    const found = ref ? this.known().get(ref.id) : undefined;
    // (Named with its parameters' values, as the toolbar names it; its parameters are the action's)
    const action = found && withArgs(found, ref?.args);
    const lines: ComponentChildren[] = [this.actionLine(at, key, action?.icon ?? "", action?.label ?? ref?.id ?? "None")];
    if (ref) {
      lines.push(...(found?.params ?? []).map((param) => this.paramLine(param, ref.args?.[param.key], (value) => setSlotArg(this.rows, at, key, param.key, value))));
      const set = (field: "icon" | "label") => (value: string | undefined) => setSlotOwn(this.rows, at, key, field, value);
      lines.push(...this.ownLines(lookKey, ref.icon, ref.label, action?.label ?? ref.id, set));
    }
    return this.closing(lookKey, lines, () => this.toggleSlot(at, key));
  }

  /**
   * A slot holding an item of a kind that is one action (a snippet): the kind
   * and Change…, its own icon and label where its kind has them, its fields
   */
  private slotItemLines(at: At, key: string, inner: KindItem): ComponentChildren[] {
    const lookKey = `${at.row}:${at.index}:${key}`;
    const kind = this.context.kinds().find((k) => k.type === inner.type);
    const lines: ComponentChildren[] = [this.actionLine(at, key, kind?.icon ?? "", kind?.label ?? inner.type)];
    if (!kind) return lines;
    const set = (field: string) => (value: string | undefined) => setSlotField(this.rows, at, key, field, value);
    if (kind.ownLook) {
      const own = (field: "icon" | "label") => (typeof inner[field] === "string" && inner[field] ? (inner[field] as string) : undefined);
      lines.push(...this.ownLines(lookKey, own("icon"), own("label"), "Its name", set));
    }
    lines.push(...(kind.fields ?? []).map((field) => this.fieldInput(inner, field, set(field.key))));
    return lines;
  }

  /** What is wrong with the item a slot holds, where the toolbar leaves it out: its kind not given, no action, or the kind's `check` (a snippet without its text) */
  private slotItemProblem(inner: KindItem): string | undefined {
    const kind = this.context.kinds().find((k) => k.type === inner.type);
    return !kind ? `No module turned on gives the kind ${inner.type}` : !kind.action ? `${kind.label} is no action` : kind.check?.(inner);
  }

  /** What is wrong with a kind's item, where the toolbar leaves it out: its kind's `check`, or a slot it needs holding an item with something wrong */
  private itemProblem(item: KindItem, kind: ItemKind): string | undefined {
    const own = kind.check?.(item);
    if (own) return own;
    for (const slot of kind.slots) {
      const inner = slot.optional ? undefined : slotItemOf(item[slot.key]);
      const problem = inner && this.slotItemProblem(inner);
      if (problem) return `${slot.label}: ${problem}`;
    }
    return undefined;
  }

  /**
   * A line of an action's parameter: its value picked (`choices`, None first:
   * none given, the action as without it) or typed; `set` the favourites with
   * it (empty: none)
   */
  private paramLine(param: ActionParam, value: string | undefined, set: (value: string | undefined) => Favorites): ComponentChildren {
    const changed = (e: Event) => this.edit(set((e.currentTarget as HTMLInputElement | HTMLSelectElement).value.trim() || undefined), `param:${param.key}`);
    let field: ComponentChildren;
    if (param.choices) {
      const choices = param.choices();
      field = (
        <select class={`${BASE}-param-choice`} ref={this.elements.ref(`param:${param.key}`)} value={value ?? ""} onChange={changed}>
          <option value="" selected={!value}>
            None
          </option>
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value} selected={choice.value === value}>
              {choice.label}
            </option>
          ))}
          {/* (A value of before no choice has now: kept, shown as it is) */}
          {value && !choices.some((choice) => choice.value === value) ? (
            <option value={value} selected>
              {`${value} (none such)`}
            </option>
          ) : null}
        </select>
      );
    } else field = <input class={`${BASE}-look-own ${BASE}-param-text`} ref={this.elements.ref(`param:${param.key}`)} type="text" value={value ?? ""} placeholder={param.placeholder ?? ""} spellcheck={false} onChange={changed} />;
    return (
      // biome-ignore lint/a11y/noLabelWithoutControl: the field it labels is `field`, a select or an input
      <label key={`param:${param.key}`} class={`${BASE}-look-line ${BASE}-param`} data-swb-param={param.key}>
        <span class={`${BASE}-look-name`}>{param.label}</span>
        {field}
      </label>
    );
  }

  /** A panel (its `data-swb-look`) with its lines, its × and Esc closing it (Esc: the panel's, not the dialog's) */
  private closing(lookKey: string, lines: ComponentChildren[], close: () => void): ComponentChildren {
    // (Keyed by the item: another item's panel is drawn anew, so a field typed in shows none of the last one's text)
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: its Esc that of the fields and buttons in it, caught as it bubbles
      <div
        key={lookKey}
        id={lookPanelId(lookKey)}
        class={`${BASE}-look`}
        data-swb-look={lookKey}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.stopPropagation();
          e.preventDefault();
          close();
        }}
      >
        {lines}
        <Button key="close" class={`${BASE}-look-close`} data-testid={`${BASE}-look-close`} label="Close" html={ICONS.close} run={close} />
      </div>
    );
  }

  /** The lines of an item's own icon and label (Silverware Icons' picker under the icon's while open) */
  private ownLines(lookKey: string, icon: string | undefined, label: string | undefined, placeholder: string, set: (key: "icon" | "label") => (value: string | undefined) => Favorites): ComponentChildren[] {
    return [
      this.ownLine(lookKey, "icon", "Icon", icon, "★", set("icon")),
      this.choosing.value === lookKey ? (
        <PickerBox
          key="picker"
          icons={this.icons}
          picked={(value) => {
            this.choosing.value = undefined;
            this.edit(set("icon")(value), "own:icon");
          }}
          close={() => this.choose(lookKey)}
        />
      ) : null,
      this.ownLine(lookKey, "label", "Label", label, placeholder, set("label")),
    ];
  }

  /**
   * A line of an item's own icon or label: its field, named by a label it is
   * in (empty: the default, the action's or the kind's), and where set, a
   * button putting the default back
   */
  private ownLine(lookKey: string, key: "icon" | "label", name: string, value: string | undefined, placeholder: string, set: (value: string | undefined) => Favorites): ComponentChildren {
    const choosing = this.choosing.value === lookKey;
    return (
      <div key={`own:${key}`} class={`${BASE}-look-line`}>
        {/* (The reset outside the label: a press on it is no press on the field) */}
        <label class={`${BASE}-look-own-line`}>
          <span class={`${BASE}-look-name`}>{name}</span>
          {/* An icon: what it shows now beside its field (an icon of a set is a name in the field) */}
          {key === "icon" && value ? <span class={`${BASE}-look-own-shown`} dangerouslySetInnerHTML={{ __html: this.ownIcon(value) }} /> : null}
          <input
            class={key === "icon" ? `${BASE}-look-own ${BASE}-look-own-icon` : `${BASE}-look-own`}
            type="text"
            value={value ?? ""}
            placeholder={placeholder}
            spellcheck={false}
            data-swb-own={key}
            ref={this.elements.ref(`own:${key}`)}
            aria-label={key === "icon" ? `Its own icon: up to ${MAX_ICON} characters, an emoji too, or an icon picked (empty: the default)` : "Its own label (empty: the default)"}
            onChange={(e) => this.edit(set(e.currentTarget.value), `own:${key}`)}
          />
        </label>
        {/* Choose…: Silverware Icons' picker (its icons and emoji; without it, a note that it is needed) under the line */}
        {key === "icon" ? <Button class={`${BASE}-look-choose`} buttonRef={this.elements.ref(`choose:${lookKey}`)} label="Choose…" attrs={{ "data-swb-choose": "", "aria-expanded": choosing ? "true" : "false" }} run={() => this.choose(lookKey)} /> : null}
        {value ? (
          <Button
            class={`${BASE}-look-reset`}
            label={key === "icon" ? "Back to the default icon" : "Back to the default label"}
            html={ICONS.reset}
            attrs={{ "data-swb-reset": key }}
            run={() => this.edit(set(undefined), `own:${key}`)}
          />
        ) : null}
      </div>
    );
  }

  /** Silverware Icons' picker opened under a panel's icon line, or closed where open (its Choose… focused then) */
  private choose(lookKey: string): void {
    const open = this.choosing.value === lookKey;
    this.choosing.value = open ? undefined : lookKey;
    if (open) afterDrawn(() => this.elements.focus(`choose:${lookKey}`));
  }

  /** A row's handle: dragged, the row moves up or down (the others sliding aside); Alt+↑ ↓ on it the same */
  private rowGrip(r: number): ComponentChildren {
    return (
      <button
        class={`${BASE}-row-grip`} data-testid={`${BASE}-row-grip`}
        ref={this.elements.ref(`row-grip:${r}`)}
        type="button"
        title={`Move row ${r + 1} (drag, or Alt+↑ ↓)`}
        aria-label={`Move row ${r + 1} (drag, or Alt+↑ ↓)`}
        dangerouslySetInnerHTML={{ __html: ICONS.grip }}
        onClick={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const block = this.elements.get(`favrow:${r}`);
          const rows = this.elements.get("rows");
          if (!block || !rows) return;
          // (Where it was: put back there as it ends, the rows drawn in the order let go in)
          const next = block.nextSibling;
          reorder(e, {
            element: block,
            base: BASE,
            layer: this.dialog?.element,
            flow: "block",
            containers: () => [rows],
            items: (container) => this.elements.all("favrow:").filter((one) => one.parentElement === container),
            // (Its index among the rows)
            done: (to) => {
              if (block.parentNode === rows && block.nextSibling !== next) rows.insertBefore(block, next);
              const index = to ? to.index : r;
              if (index !== r) this.edit(moveRow(this.rows, r, index), `row-grip:${index}`);
              else this.drawToolbars();
            },
          });
        }}
        onKeyDown={(e) => {
          if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
          e.preventDefault();
          const to = r + (e.key === "ArrowUp" ? -1 : 1);
          if (to >= 0 && to < this.rows.length) this.edit(moveRow(this.rows, r, to), `row-grip:${to}`);
        }}
      />
    );
  }

  /**
   * The rows edited changed; an item's panel open (and the search for one's
   * slot) following its item where the edit moved it (an item added or
   * removed before it, its row moved), gone with it; `follow` false: the
   * caller set where they are after it (an item added, made anew elsewhere)
   */
  private edit(favorites: Favorites, focus?: FocusKey, follow = true): void {
    if (!follow) {
      this.store(favorites);
      this.drawToolbars(focus);
      return;
    }
    const before = this.rows;
    const moved = <T extends At>(at: T | undefined): T | undefined => {
      if (!at) return undefined;
      const item = before[at.row]?.[at.index];
      const after = this.rows;
      for (let row = 0; item && row < after.length; row++) {
        const index = after[row]!.indexOf(item);
        if (index >= 0) return { ...at, row, index };
      }
      // Made anew in its place (its look set: another object), else gone
      return after[at.row]?.[at.index] && !isSeparator(after[at.row]![at.index]!) ? at : undefined;
    };
    const adjusting = this.adjusting.value;
    const picking = this.picking.value;
    this.store(favorites);
    this.adjusting.value = moved(adjusting);
    if (picking && "at" in picking) {
      const at = moved(picking.at);
      this.picking.value = at ? { at, key: picking.key } : undefined;
    }
    this.drawToolbars(focus);
  }

  /** What the tab edits written back into the toolbar edited, each row in the order the docked toolbar shows it */
  private store(favorites: Favorites): void {
    const values = this.values.value!;
    const index = Math.min(this.toolbarIndex.value, values.toolbars.length - 1);
    this.setValues({ toolbars: values.toolbars.map((toolbar, i) => (i === index ? { ...toolbar, rows: pinOrdered(favorites) } : toolbar)) });
  }

  /** A kind's item said: its kind, then each slot's action ("Gesture button (Click: Bold, Swipe up: Italic)") */
  private kindTitle(item: KindItem, kind: ItemKind, known: Map<string, Action>): string {
    const held = kind.slots.flatMap((slot) => {
      const look = this.slotLook(item, slot, known);
      return look ? [`${slot.label}: ${look.label}`] : [];
    });
    return held.length ? `${kind.label} (${held.join(", ")})` : kind.label;
  }

  /**
   * How a slot of a kind's item shows (its action with its own icon and label,
   * or the item of a kind it holds: a snippet's character); undefined: none
   */
  private slotLook(item: KindItem, slot: ItemSlot, known: Map<string, Action>): { readonly icon: string; readonly glyph?: string; readonly label: string } | undefined {
    const inner = slotItemOf(item[slot.key]);
    if (inner) {
      const kind = this.context.kinds().find((k) => k.type === inner.type);
      const glyph = typeof inner.icon === "string" && inner.icon ? inner.icon : undefined;
      const label = typeof inner.label === "string" && inner.label ? inner.label : (kind?.label ?? inner.type);
      return { icon: kind?.icon ?? "", ...(glyph ? { glyph } : {}), label };
    }
    const ref = slotOf(item[slot.key]);
    if (!ref) return undefined;
    const found = known.get(ref.id);
    const action = found && withArgs(found, ref.args);
    return { icon: action?.icon ?? "", ...(ref.icon ? { glyph: ref.icon } : {}), label: ref.label ?? action?.label ?? ref.id };
  }

  /**
   * A slot of a kind's item: the action picked for it, with its own icon and
   * label where it has them (none yet: Choose…, an optional one None); a click
   * opens its panel (a slot needing one and without it: the search at once); a
   * slot holding an item of a kind that is one action (a snippet): its own icon and label where set, else its kind's
   */
  private slotButton(item: KindItem, at: At, slot: ItemSlot, known: Map<string, Action>): ComponentChildren {
    const inner = slotItemOf(item[slot.key]);
    const ref = inner ? undefined : slotOf(item[slot.key]);
    const found = ref ? known.get(ref.id) : undefined;
    const action = found && withArgs(found, ref?.args);
    const unset = !inner && !ref;
    const classes = [`${BASE}-slot`];
    let what: string;
    let icon: string;
    let title: string | undefined;
    if (inner) {
      const kind = this.context.kinds().find((k) => k.type === inner.type);
      const own = (field: "icon" | "label") => (kind?.ownLook && typeof inner[field] === "string" && inner[field] ? (inner[field] as string) : undefined);
      what = own("label") ?? kind?.label ?? inner.type;
      const glyph = own("icon");
      icon = glyph ? this.ownIcon(glyph) : (kind?.icon ?? "");
      // A kind no module on gives, or one that is no action, or an item with something wrong (a snippet without its text): left out
      const problem = this.slotItemProblem(inner);
      if (problem) {
        classes.push(`${BASE}-unknown`);
        title = `${problem}: the toolbar leaves it out`;
      }
    } else {
      what = ref?.label ?? action?.label ?? (unset ? (slot.optional ? "None" : "Choose…") : ref!.id);
      icon = ref?.icon ? this.ownIcon(ref.icon) : (action?.icon ?? "");
      if (!action && !(unset && slot.optional)) classes.push(`${BASE}-unknown`);
      if (unset && slot.optional) classes.push(`${BASE}-slot-unset`);
    }
    const adjusting = this.adjusting.value;
    const expanded = !!adjusting && adjusting.key === slot.key && adjusting.row === at.row && adjusting.index === at.index;
    return (
      <button
        key={`slot:${slot.key}`}
        class={classes.join(" ")}
        type="button"
        title={title}
        aria-label={`${slot.label}: ${what}`}
        data-swb-slot={slot.key}
        ref={this.elements.ref(`slot:${slot.key}`)}
        aria-expanded={expanded ? "true" : "false"}
        dangerouslySetInnerHTML={{ __html: `<span class="${BASE}-slot-name">${escapeMarkup(slot.label)}</span><span class="${BASE}-item-icon" data-testid="${BASE}-item-icon">${icon}</span><span class="${BASE}-slot-action">${escapeMarkup(what)}</span>` }}
        onClick={(e) => {
          e.preventDefault();
          if (unset && !slot.optional) this.openPicking({ at, key: slot.key });
          else this.toggleSlot(at, slot.key);
        }}
      />
    );
  }

  /** An item removed, its panel (and its slot's search) closed with it */
  private removeAt(at: At): void {
    const same = (other: At | undefined) => other?.row === at.row && other.index === at.index;
    if (same(this.adjusting.value)) this.adjusting.value = undefined;
    if (this.picking.value && "at" in this.picking.value && same(this.picking.value.at)) this.picking.value = undefined;
    this.edit(removeItem(this.rows, at), `add:${at.row}`);
  }

  /** A field of a kind's item (or of the item a slot holds): its text edited in place (written as typed, the field the browser's: it keeps the keyboard) */
  private fieldInput(item: KindItem, field: ItemField, set: (value: string | undefined) => Favorites): ComponentChildren {
    const value = item[field.key];
    const props = {
      class: `${BASE}-field-input`,
      ref: this.elements.ref(`field:${field.key}`),
      defaultValue: typeof value === "string" ? value : "",
      placeholder: field.placeholder ?? "",
      spellcheck: false,
      "aria-label": field.label,
      onInput: (e: Event) => {
        this.store(set((e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value || undefined));
        // (Its item's warnings drawn again as it is typed, by the values changed; the field kept)
      },
    };
    return (
      // biome-ignore lint/a11y/noLabelWithoutControl: the field it labels is a textarea or an input, as the slot is multiline
      <label key={`field:${field.key}`} class={`${BASE}-field${field.multiline ? ` ${BASE}-field-multiline` : ""}`} data-swb-field={field.key}>
        <span class={`${BASE}-slot-name`}>{field.label}</span>
        {field.multiline ? <textarea {...props} rows={2} /> : <input {...props} type="text" />}
      </label>
    );
  }

  /** The search opened for a row or a slot (open for it already: closed) */
  private openPicking(target: Picking): void {
    const open = !!this.picking.value && JSON.stringify(this.picking.value) === JSON.stringify(target);
    this.picking.value = open ? undefined : target;
    this.pickText.value = "";
    // A slot's search for another item than the one whose panel is open: that panel closed (one item's at a time)
    const adjusting = this.adjusting.value;
    if (!open && "at" in target && adjusting && (adjusting.row !== target.at.row || adjusting.index !== target.at.index)) this.adjusting.value = undefined;
    const row = "row" in target ? target.row : target.at.row;
    // (Back to what opened it: Add, the slot's Change…, or the slot in its item's panel)
    const back = "row" in target ? `add:${row}` : this.adjusting.value?.key ? "look-change" : `slot:${target.key}`;
    this.drawToolbars(open ? back : `pick-field:${row}`);
  }

  /** Where Add puts an item in a row: before its items pinned right (not pinned) */
  private addAt(row: number): number {
    const items = this.rows[row] ?? [];
    return items.filter((item) => pinOf(item) !== "right").length;
  }

  /** The kind of the item at a place, where a module turned on gives it */
  private kindOf(at: At): ItemKind | undefined {
    const item = this.rows[at.row]?.[at.index];
    return item && isKindItem(item) ? this.context.kinds().find((k) => k.type === item.type) : undefined;
  }

  /**
   * The search of what to add to a row (a separator, the modules' kinds of
   * items, every action and choice), or of an action for a kind's slot: found
   * by words typed (a search of each target its own, its field empty as it opens)
   */
  private picker(target: Picking): ComponentChildren {
    const forRow = "row" in target;
    const row = forRow ? target.row : target.at.row;
    const slot = forRow ? undefined : this.kindOf(target.at)?.slots.find((s) => s.key === target.key);
    const entries: Entry[] = [];
    // (An action for a touch screen only: for a toolbar a finger may show, used for Touch or for none yet)
    const touchToo = this.edited.useFor.includes("touch") || !this.edited.useFor.length;
    // (An action with parameters alone, its choices left out: its values are set in its panel, which opens as it is
    // added; the popup offers its choices, the switch's toolbars)
    for (const action of this.actions().filter((a) => touchToo || !a.touchOnly)) {
      if (!action.choices || action.params?.length) entries.push({ action, group: action.group });
      else entries.push({ action, group: action.group }, ...action.choices.map((choice) => ({ action: choice, group: action.label })));
    }
    const add = (item: FavoriteItem) => {
      const index = this.addAt(row);
      const params = isActionItem(item) ? this.known().get(item.id)?.params : undefined;
      this.picking.value = undefined;
      if (params?.length) this.adjusting.value = { row, index };
      this.edit(addItem(this.rows, row, item, index), params?.length ? "param:" : `add:${row}`);
    };
    // A kind's item added: the search goes on for its first slot
    const addKind = (kind: ItemKind) => {
      const index = this.addAt(row);
      const favorites = addItem(this.rows, row, { type: kind.type }, index);
      const at = { row, index };
      // (Another item's panel closed: the new one's slot searched under it; no slot, its panel open at its first field)
      this.picking.value = kind.slots[0] ? { at, key: kind.slots[0].key } : undefined;
      this.pickText.value = "";
      this.adjusting.value = this.picking.value ? undefined : at;
      this.edit(favorites, this.picking.value ? `pick-field:${row}` : kind.fields?.length ? "field:" : `item:${at.row}:${at.index}`, false);
    };
    // A kind's item for the slot (a snippet): its panel opened at its first field to type in
    const fillKind = (kind: ItemKind) => {
      if (forRow) return;
      // (The kind it holds already, picked again: kept as it is, its text too)
      const item = this.rows[target.at.row]?.[target.at.index];
      const held = item && isKindItem(item) ? slotItemOf(item[target.key]) : undefined;
      const favorites = setSlot(this.rows, target.at, target.key, held?.type === kind.type ? held : { type: kind.type });
      this.picking.value = undefined;
      this.adjusting.value = { ...target.at, key: target.key };
      this.edit(favorites, kind.fields?.length ? "field:" : "look-change");
    };
    // An action for the slot (an optional one: or none): the search goes on for the next slot after it without one;
    // one with parameters: its slot's panel, where they are set
    const fill = (action: Action | undefined) => {
      if (forRow) return action === undefined ? undefined : add({ id: action.id });
      const favorites = setSlot(this.rows, target.at, target.key, action?.id);
      if (action?.params?.length) {
        this.picking.value = undefined;
        this.adjusting.value = { ...target.at, key: target.key };
        return this.edit(favorites, "param:");
      }
      const item = favorites[target.at.row]?.[target.at.index];
      const slots = this.kindOf(target.at)?.slots ?? [];
      const after = slots.slice(slots.findIndex((s) => s.key === target.key) + 1);
      const next = item && isKindItem(item) ? after.find((s) => !slotOf(item[s.key]) && !slotItemOf(item[s.key])) : undefined;
      this.picking.value = next ? { at: target.at, key: next.key } : undefined;
      this.pickText.value = "";
      // Every slot asked after Add: its item's panel, where its slots are (Change… in a slot's panel: that panel stays)
      if (!next && this.adjusting.value?.key !== target.key) this.adjusting.value = { row: target.at.row, index: target.at.index };
      this.edit(favorites, next ? `pick-field:${row}` : this.adjusting.value?.key ? "look-change" : `slot:${target.key}`);
    };
    const text = this.pickText.value;
    const found = findEntries(entries, text);
    const query = text.trim().toLowerCase();
    // (Added into a row's items not pinned: a separator is not pinned)
    const separator = forRow && (!query || "separator".startsWith(query));
    // (For a slot: the kinds whose item is one action, a snippet)
    const kinds = this.context.kinds().filter((kind) => (forRow || kind.action) && wordsStart(kind.label, query));
    const pickKind = (kind: ItemKind) => (forRow ? addKind(kind) : fillKind(kind));
    // An optional slot may hold no action
    const none = !!slot?.optional && (!query || "none".startsWith(query));
    const shown = [...(separator ? [() => add({ type: "separator" })] : []), ...(none ? [() => fill(undefined)] : []), ...kinds.map((kind) => () => pickKind(kind)), ...found.map((entry) => () => fill(entry.action))];
    const options = [
      ...(separator ? [this.option("separator", `${BASE}-pick-separator`, "", "Separator", "", () => add({ type: "separator" }))] : []),
      ...(none ? [this.option("none", `${BASE}-pick-unset`, "", "None", `No action for ${slot!.label}`, () => fill(undefined))] : []),
      ...kinds.map((kind) => this.option(`kind:${kind.type}`, `${BASE}-pick-kind`, kind.icon, kind.label, kind.description, () => pickKind(kind))),
      ...found.map((entry, i) => this.option(`${i}:${entry.group}:${entry.action.id}`, "", entry.action.icon, entry.action.label, entry.group, () => fill(entry.action))),
    ];
    const close = () => this.openPicking(target);
    return (
      // Scrolled into view with its list as its field is focused and the on-screen keyboard comes (the core's dialog);
      // each target's search its own (its field empty as it opens)
      <div key={`picker:${JSON.stringify(target)}`} class={`${BASE}-picker`} data-testid={`${BASE}-picker`} data-sw-reveal="">
        <div class={`${BASE}-pick-top`}>
          <input
            class={`${BASE}-pick-field`} data-testid={`${BASE}-pick-field`}
            ref={this.elements.ref(`pick-field:${row}`)}
            type="text"
            placeholder={slot ? `Search an action for ${slot.label}` : "Search actions"}
            aria-label={slot ? `Search an action for ${slot.label}` : "Search actions to add"}
            spellcheck={false}
            autocomplete="off"
            onInput={(e) => {
              this.pickText.value = e.currentTarget.value;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                // The search's, not the dialog's
                e.stopPropagation();
                e.preventDefault();
                close();
              } else if (e.key === "Enter") {
                e.preventDefault();
                shown[0]?.();
              }
            }}
          />
          <Button class={`${BASE}-pick-close`} data-testid={`${BASE}-pick-close`} label="Close the search" html={ICONS.close} run={close} />
        </div>
        <div class={`${BASE}-pick-list`} data-testid={`${BASE}-pick-list`} role="listbox">
          {options.length ? options : <div class={`${BASE}-pick-none`}>No action found</div>}
        </div>
      </div>
    );
  }

  private option(key: string, className: string, icon: string, label: string, group: string, run: () => void): ComponentChildren {
    return (
      <Button
        key={key}
        class={`${BASE}-pick${className ? ` ${className}` : ""}`}
        data-testid={`${BASE}-pick`}
        label={label}
        html={`<span class="${BASE}-item-icon" data-testid="${BASE}-item-icon">${icon}</span><span class="${BASE}-pick-label" data-testid="${BASE}-pick-label">${escapeMarkup(label)}</span><span class="${BASE}-pick-group">${escapeMarkup(group)}</span>`}
        attrs={{ role: "option", title: undefined, "aria-label": undefined }}
        run={run}
      />
    );
  }

  // ---- Saving ------------------------------------------------------------------

  /** What changed, by path, each value as it is to be written */
  private changed(): Record<string, unknown> {
    const initial = this.initial;
    const values = this.values.value;
    if (!initial || !values) return {};
    const changed: Record<string, unknown> = {};
    if (values.shortcut !== initial.shortcut) changed[PATHS.shortcut] = values.shortcut;
    if (values.wordAtCaret !== initial.wordAtCaret) changed[PATHS.wordAtCaret] = values.wordAtCaret;
    const lists = toolbarsSetting(values.toolbars);
    if (JSON.stringify(lists) !== JSON.stringify(toolbarsSetting(initial.toolbars))) changed[PATHS.toolbars] = lists;
    // With the favourites, the model's version they are written in, so they are never migrated (migrations/index.ts),
    // and what the migrations changed and the toolbar did not write back yet (else the version would mark it done)
    if (PATHS.toolbars in changed) {
      for (const [path, value] of Object.entries(this.migrated)) if (!(path in changed)) changed[path] = value;
      changed[PATHS.version] = SETTINGS_VERSION;
    }
    for (const name of MODULE_NAMES) if (values.modules[name] !== initial.modules[name]) changed[PATHS.module(name)] = values.modules[name];
    return changed;
  }

  /** Whether saving needs the page loaded anew: a module turned on or off, the key (the command's) */
  private reloads(changed: Readonly<Record<string, unknown>>): boolean {
    return Object.keys(changed).some((path) => path !== PATHS.toolbars && path !== PATHS.wordAtCaret && path !== PATHS.version);
  }

  /** The foot: a note (why Save waits, or that it reloads), Cancel, Save (or Save and reload) */
  private foot(): ComponentChildren {
    const changed = this.changed();
    const reload = this.reloads(changed);
    const { canSave } = this.context;
    // (No key, or a toolbar's name typed that cannot be its)
    const invalid = !this.values.value?.shortcut || !!this.naming.value;
    const note = !canSave ? "Settings cannot be saved here." : invalid ? "The key is empty." : reload ? "Modules and the key apply once the page reloads." : "";
    return (
      <Fragment>
        <div class={`${BASE}-note`} data-testid={`${BASE}-note`}>{note}</div>
        <Button
          class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`}
          label="Cancel"
          run={() => {
            if (!this.saving.value) this.close();
          }}
        />
        <Button class={`${BASE}-save`} data-testid={`${BASE}-save`} label={this.saving.value ? "Saving…" : reload ? "Save and reload" : "Save"} attrs={{ disabled: this.saving.value || !canSave || !Object.keys(changed).length || invalid, title: canSave ? "" : "Settings cannot be saved here" }} run={() => void this.save()} />
      </Fragment>
    );
  }

  /** Saves what changed, then closes; reloads where modules or the key changed */
  private async save(): Promise<void> {
    const changed = this.changed();
    if (this.saving.value || !this.context.canSave || !Object.keys(changed).length || !this.values.value?.shortcut) return;
    const reload = this.reloads(changed);
    if (!(await this.form.save(() => this.context.save(changed)))) return;
    this.close();
    if (reload) {
      const { ui } = this.context.host.platform;
      if (ui.reload) await ui.reload();
      else this.context.doc.defaultView?.location.reload();
      return;
    }
    this.context.saved();
  }
}

/** Whether each word typed starts a word of a label, ignoring case (nothing typed: yes) */
function wordsStart(label: string, query: string): boolean {
  const words = label.toLowerCase().split(/\s+/);
  return query.split(/\s+/).filter(Boolean).every((typed) => words.some((word) => word.startsWith(typed)));
}
