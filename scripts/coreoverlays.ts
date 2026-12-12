// A plugin's UI layer allowed Silverware Core's overlays alone (a dialog, a menu: host-free, one stack per window),
// nothing else of the core: what each such plugin's isolation test reads (Silverware Layout's `ui/` and `grid/ui/`,
// Silverware Assets' `ui/` and decorate.ts). The names are those the core's public module gives of src/overlays.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const API = join(import.meta.dirname, "..", "silverware-core", "src", "api.ts");

/** The names silverware-core's public module exports from its overlays (src/overlays.ts) */
export function overlayNames(): ReadonlySet<string> {
  const api = readFileSync(API, "utf8");
  return new Set([...api.matchAll(/^export (?:type )?\{([^}]*)\} from "\.\/overlays\.ts"/gm)].flatMap(([, names]) => names!.split(",").map((name) => name.trim().replace(/^type\s+/, "")).filter(Boolean)));
}

/**
 * What a file's text imports (or re-exports) of silverware-core beyond its overlays: each name that is none of them, and
 * a whole module's, a default import or `export *` (none of its overlays by name); empty where it takes the overlays
 * alone, or nothing
 */
export function beyondOverlays(text: string, overlays: ReadonlySet<string> = overlayNames()): string[] {
  // (What names the module: a `from` it, or a bare import of it; never another string an export starts with)
  const all = text.match(/^(?:(?:import|export)\b[^"';]*?\bfrom\s*|import\s*)["']silverware-core["']/gm) ?? [];
  const named = [...text.matchAll(/^(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']silverware-core["']/gm)];
  const names = named.flatMap(([, list]) => list!.split(",").map((name) => name.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!).filter(Boolean));
  const unnamed = all.length - named.length;
  return [...names.filter((name) => !overlays.has(name)), ...(unnamed > 0 ? [`${unnamed} import(s) not by name`] : [])];
}
