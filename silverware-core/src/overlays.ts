// The overlays (docs/silverware-core.md, *Services* C), one stack per window for every plugin: what is laid over the
// page and closed again (src/ui/stack.ts), the marks every plugin knows followed as signals (src/ui/marks.ts), and
// what the core draws in it: dialogs (src/ui/dialog.tsx), menus (src/ui/menu.tsx), side panels (src/ui/sidepanel.tsx).
import { type DialogLook, Dialogs } from "./ui/dialog.tsx";
import { marks } from "./ui/marks.ts";
import { opensMenu, prefersSheet, showMenu } from "./ui/menu.tsx";
import { openSidePanel } from "./ui/sidepanel.tsx";
import { stack } from "./ui/stack.ts";

export type { Overlay, OverlayKind, OverlayOptions } from "./ui/stack.ts";
export type { Dialog, DialogLook, DialogOptions } from "./ui/dialog.tsx";
export type { Content } from "./ui/mount.tsx";
export type { Menu, MenuAnchor, MenuContent, MenuOptions } from "./ui/menu.tsx";
export type { SidePanel, SidePanelOptions } from "./ui/sidepanel.tsx";

/** The overlays, one stack per window */
export const overlays = {
  /** An element laid over the page on top of the stack (its keys, presses beside and focus back the stack's); closed by what it gives back */
  open: stack.open,
  /** How many overlays are open */
  count: stack.count,
  /** The overlay a node is in */
  at: stack.at,
  /** The top one */
  top: stack.top,
  /** Whether something is shown over the whole window, whoever marked it (`data-silverware-over-window`) */
  overWindow: marks.overWindow,
  /** Whether a side panel is open, whoever marked it (`data-silverware-side-panel`) */
  sidePanel: marks.sidePanel,
  /** A caller's dialogs, drawn by the core in its look (classes by its base, as shared/dialog.ts drew them), laid in the stack */
  dialogs: (doc: Document, look: DialogLook): Dialogs => new Dialogs(doc, look),
  /** A menu at an anchor (an element, a point) or as a sheet, its entries drawn by shared/menu.ts' markup; one open across plugins */
  menu: showMenu,
  /** An element opening a menu as it is pressed (a second press closing it) */
  opensMenu,
  /** Whether a menu would better be a sheet on this window (a phone) */
  prefersSheet,
  /** A side panel at the right of the editor's area (the whole window on a phone), its width kept by its kind; a second on top of the first */
  openSidePanel,
};

export { Dialogs };
