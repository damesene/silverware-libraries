// Silverware Core's public module (docs/silverware-core.md): what the plugins import of the core, never its other
// files (each plugin's isolation test). Every export carries `@since X.Y`, the core's version that first had it; a
// plugin's need of the core is checked against what it imports (scripts/coreneeds.test.ts).

/**
 * The core's version, its library page's (scripts/versions.mjs checks both alike): the version of its API. A plugin
 * works with a core of the same major and at least the minor it needs (each API page's gate).
 * @since 1.0
 */
export const VERSION = "1.0.0";

// Preact, one copy per window for every plugin (docs/silverware-preact.md, *Choice*): a plugin writes Preact's own
// imports, which its bundle takes from here (scripts/coreexternal.mjs), each name of them exported below. Types are a
// plugin's own import of the packages (erased from its bundle). Pinned in package.json: a new version is the core's
// release, every plugin with it.

/**
 * `preact`
 * @since 1.0
 */
export { Component, Fragment, cloneElement, createContext, createElement, createPortal, createRef, h, hydrate, isValidElement, options, render, toChildArray } from "preact";

/**
 * `preact/hooks`
 * @since 1.0
 */
export {
  useCallback,
  useContext,
  useDebugValue,
  useEffect,
  useErrorBoundary,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "preact/hooks";

/**
 * `preact/jsx-runtime`, what JSX compiles to (its `Fragment` is preact's, above)
 * @since 1.0
 */
export { jsx, jsxAttr, jsxDEV, jsxEscape, jsxs, jsxTemplate } from "preact/jsx-runtime";

/**
 * `@preact/signals`
 * @since 1.0
 */
export { Signal, action, batch, computed, createModel, effect, signal, untracked, useComputed, useModel, useSignal, useSignalEffect } from "@preact/signals";

/**
 * The formulas' definitions from Space Lua, kept as given (src/definitions.ts): `silverware.formulas.defineFunctions` and
 * `defineSource` (the core's API page; Silverware Table's names call them), their reset once per load, and what reads them
 * (the formulas' file its functions, Silverware Table its sources)
 * @since 1.0
 */
export { defineFunctions, defineSource, type DefinitionsReader, formulasAnew, formulasDone, readFunctions, readSources } from "./definitions.ts";

/**
 * The host the plugins run in (src/host.ts): its API handed over once by the core's API page, one platform and the few
 * functions beyond it, for every plugin's binding; none where the core's binding made none (a test, the playground)
 * @since 1.0
 */
export { host, type Host, type OwnDocuments, type RenderOptions } from "./host.ts";

/**
 * The page's look, the host's `look` (src/look.ts): read once and kept until it may have changed, for a plugin's editor
 * or a panel beside the page to look as the page does
 * @since 1.0
 */
export type { PageLook } from "./look.ts";

/**
 * A plugin's widget marked as ours and kept from what the host lays beside its own widgets (src/widgets.ts); its focused
 * field revealed above the on-screen keyboard by the core (src/reveal.ts), unless it says it reveals its own
 * (`revealsOwnFields`)
 * @since 1.0
 */
export { ownWidget } from "./widgets.ts";

/**
 * The on-screen keyboard rising over the window's part seen (src/keyboard.ts): what a plugin revealing its own field
 * above it follows (`revealsOwnFields`), by the core's rule: a keyboard's shrink alone, the part seen before it rose
 * @since 1.0
 */
export { type Band, keyboard, type KeyboardRise } from "./keyboard.ts";

/**
 * The page's geometry (src/page.ts), one watcher of the document each for every plugin: the host's panels over the page
 * (`beside`, `overPage`, `changed`), the editor's area (`rect`, `changed`, `sheetArea`), the room a bar docked at an
 * edge takes (`room`, `setRoom`), the content's zoom (`contentScale`, `setContentScale`), and the window's scrolls,
 * resizes and part seen (`onScroll`, `onResize`, `onSeenChange`, one listener of the window each)
 * @since 1.0
 */
export { page, type RoomEdge, type ScreenRect, type SeenChange } from "./page.ts";

/**
 * The kind of the last press in a document (src/presses.ts), one follower per document: a pointer's, or the keyboard's
 * for a key typed since (a modifier alone none)
 * @since 1.0
 */
export { type PressKind, presses } from "./presses.ts";

/**
 * The editing surfaces (src/surfaces.ts), one registry per window: a plugin's fields registered (`register`, Silverware
 * Editor's editors), the surface a node is in (`at`), the surface focused, always one, the page's editor where no field
 * is (`focused`), what keeps it focused (`keeps`: a companion, `markCompanion`, the host's command palette)
 * @since 1.0
 */
export { type FieldSurface, type PageSurface, type Surface, surfaces } from "./surfaces.ts";

/**
 * The overlays (src/overlays.ts), one stack per window: what a plugin lays over the page and closes again, on top as it
 * opens (`open`: Esc, Tab, keys kept from the host, a press beside, the focus back), the layers ordered by the stack, and
 * whether something is shown over the window or a side panel is open, whoever marked it (`overWindow`, `sidePanel`)
 * @since 1.0
 */
export { type Overlay, type OverlayKind, type OverlayOptions, overlays } from "./overlays.ts";

/**
 * The dialogs the core draws (src/ui/dialog.tsx), a caller's by its look: its frame and classes by the caller's base, as
 * shared/dialog.ts drew them (the frame's CSS the template shared/dialog.css), `peek`, `above`, `dismiss`; content
 * Preact's children (`Content`)
 * @since 1.0
 */
export { type Content, type Dialog, type DialogLook, type DialogOptions, Dialogs } from "./overlays.ts";

/**
 * The menus the core draws (src/ui/menu.tsx), through `overlays.menu` and `overlays.opensMenu`: entries `MenuEntry` of
^ * shared/menu.tsx, at an anchor or as a sheet, one open across plugins
 * @since 1.0
 */
export type { Menu, MenuAnchor, MenuBox, MenuContent, MenuOptions, MenuPlacement } from "./overlays.ts";

/**
 * The side panels the core draws (src/ui/sidepanel.tsx), through `overlays.openSidePanel`: at the right of the editor's
 * area, its width dragged, keyed and kept by its kind (or where its caller keeps it, `KeptWidth`), a second on top of
 * the first (its frame's CSS the template shared/sidepanel.css)
 * @since 1.0
 */
export type { KeptWidth, SidePanel, SidePanelOptions } from "./overlays.ts";

/**
 * What a part lays over the page while it is its own (src/ui/float.ts), through `overlays.float`
 * @since 1.0
 */
export type { FloatOptions, LiftOptions } from "./overlays.ts";

/**
 * The plugins' services to each other (src/services.ts), one registry per window: an API offered by its key
 * (`offer(key, api)`: a name, a version major.minor, who offers it) and taken now or as it comes (`whenOffered(key, { by,
 * required }, taken)`), internal between the plugins (an extension goes through each plugin's `define…` functions of
 * Space Lua: docs/silverware-core-extensions.md); a version that does not fit, or a service needed that nobody offered,
 * told as Space Lua has loaded. The keys and what a binding starts with: shared/services.ts
 * @since 1.0
 */
export { services } from "./services.ts";

/**
 * A service's key and what a taker says of itself (shared/services.ts)
 * @since 1.0
 */
export type { Need, ServiceKey, Services } from "../../shared/services.ts";
