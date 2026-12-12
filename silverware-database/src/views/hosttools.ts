// What the kit's components read of a host that a view is not given (docs/archive/silverware-database-views-preact.md, *Who
// needs each member of the host*): files, pages, mentions, the item as the store has it now, Undo. Kept under a symbol
// of the kit's on every host the kit is drawn with (a view's, a group's, the peek's, a module's): enumerable, so a
// spread of the host (`{ ...host, items }`) carries it; not a member of `ViewHost`, not documented.
import type { DocumentsHost } from "../core/documents.ts";
import type { Media } from "../core/media.ts";
import type { MentionsHost } from "../core/mentions.ts";
import type { Result } from "../core/core.ts";
import type { WriteProgress } from "../core/store.ts";
import type { Item } from "../model/database.ts";

/** The key the kit's part of a host is kept under */
export const HOST_TOOLS: unique symbol = Symbol("silverware-database host tools");

/** The kit's part of a host */
export type HostTools = DocumentsHost &
  MentionsHost & {
    /** The files a value of files names, drawn and opened as the host gives them (none: shown as their names) */
    readonly media?: Media;
    /** An item as the store has it now (another place's write not drawn yet); undefined where it is gone */
    current(item: Item): Promise<Item | undefined>;
    /** The database's last change put back where still as written (undefined: nothing to undo) */
    undo(progress?: WriteProgress): Promise<Result | undefined>;
  };

/** A host carrying the kit's part */
export type WithTools = { readonly [HOST_TOOLS]: HostTools };

/** The kit's part of a host: none where it carries none (a host built by hand, a `Proxy`) */
export function hostTools(host: object): HostTools | undefined {
  const tools = (host as Partial<WithTools>)[HOST_TOOLS];
  return tools && typeof tools === "object" ? tools : undefined;
}

// The kit's parts warned of a host carrying no kit's part: once each, for the window
const warned = new Set<string>();

/**
 * The kit's part of a host a kit's component is drawn with; none (a host built by hand, a `Proxy`, a class wrapping it):
 * a warning in the console, once per component, and the component draws what it can without (text, an editor ending)
 */
export function toolsFor(host: object, component: string): HostTools | undefined {
  const tools = hostTools(host);
  if (!tools && !warned.has(component)) {
    warned.add(component);
    console.warn(`Silverware Database: a host not given by Silverware Database was passed to ${component}: pass the host your view was given, or a spread of it`);
  }
  return tools;
}
