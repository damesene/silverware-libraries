// State in Preact (docs/silverware-preact.md, *State in an island*): an island of ours is rendered once and drawn again
// by the state its components read (signals, a component's own hooks), never by a call after each change. What is
// counted in a Preact file of a plugin's src/ and of shared/ (a `.tsx`, or one importing Preact): a call drawing by
// hand (`paint(`, `repaint(`, `redraw(`, `draw(`, and shared/'s gone `openPainted(` and `drawnReader(`, should they come
// back) and Preact's `render(` of anything but `null` drawing a root again. A root's first drawing is not counted: a
// render in a constructor, into a node the same function made (`createDocumentFragment()`, `createElement(…)`), or into
// one the same function emptied of its root before in the block the render is in (`render(null, it)`, a root made anew;
// not in a branch closed before it). Every island is drawn by its state now: ALLOWED is empty, and a file drawing by
// hand fails, so manual painting comes back in none.
import { describe, expect, it } from "vitest";
import { allSources, codeOf, read } from "./sourcecode.ts";

const PREACT = /\bfrom\s+["'](?:preact|preact\/hooks|@preact\/signals)["']/;
const RENDER_IMPORTED = /\bimport\s*\{[^}]*\brender\b[^}]*\}\s*from\s*["']preact["']/;
const CALL = /(?<![\w$])(?:paint|repaint|redraw|draw|openPainted|drawnReader)\(/g;
// Calls of those names that draw no root of ours: a file drawn by a database's media (`Media.draw`, the view contract's
// element of a file: el() by design, docs/silverware-preact.md, *Custom views and their helpers*)
const NOT_REDRAWS = /\bmedia\??\.draw\($/;
// (`render()` of no argument is no root drawn: a method of that name, a place's, defined or called)
const RENDER = /(?<![\w$.])(?<!override )render\((?!\s*null\b)(?!\s*\))/g;

// Files still drawing by hand, with their count: lowered as each is converted, removed at 0. None since step V3 (the
// database's built-in views components reading their host's signals: docs/archive/silverware-database-views-preact.md)
const ALLOWED: Readonly<Record<string, number>> = {
};

/** How many draws by hand a Preact file's code holds (its comments left out) */
export function manualPaints(file: string, text: string): number {
  const code = codeOf(text);
  if (!file.endsWith(".tsx") && !PREACT.test(code)) return 0;
  const calls = [...code.matchAll(CALL)].filter((call) => !NOT_REDRAWS.test(code.slice(Math.max(0, call.index - 10), call.index + call[0].length)));
  return calls.length + (RENDER_IMPORTED.test(code) ? [...code.matchAll(RENDER)].length - firstMounts(code) : 0);
}

/** The renders of a root's first drawing in a file's code: in a constructor, into a node made or emptied before in the same function */
function firstMounts(code: string): number {
  let found = 0;
  for (const call of code.matchAll(RENDER)) {
    const at = call.index;
    const container = secondArgument(code, at + call[0].length);
    const scope = enclosingFunction(code, at);
    if (!container || !scope || inConciseArrow(code, at)) continue;
    const before = code.slice(scope.body, at);
    const name = container.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const made = new RegExp(`(?:const|let)\\s+${name}\\s*=[^;]*\\.(?:createDocumentFragment|createElement)\\(`, "g");
    const emptied = new RegExp(`(?<![\\w$.])render\\(\\s*null\\s*,\\s*${name}\\s*\\)`, "g");
    if (scope.name === "constructor" || inBlock(before, made) || inBlock(before, emptied)) found++;
  }
  return found;
}

/**
 * Whether a place is an arrow's body written without braces (`() => render(…)`): a function of its own, called again
 * perhaps (such a body holds no `;` nor `,` of its own, so either before the place ends the search)
 */
function inConciseArrow(code: string, at: number): boolean {
  let depth = 0;
  for (let i = at - 1; i > 0; i--) {
    const c = code[i]!;
    if (c === ")" || c === "]" || c === "}") depth++;
    else if (c === "(" || c === "[" || c === "{") {
      if (depth === 0 && c === "{") return false;
      if (depth > 0) depth--;
    } else if (depth === 0 && (c === ";" || c === ",")) return false;
    else if (depth === 0 && c === ">" && code[i - 1] === "=") return true;
  }
  return false;
}

/** Whether `pattern` is found in `before` in the block that goes on to its end, not in one closed before it (a branch that returns) */
function inBlock(before: string, pattern: RegExp): boolean {
  for (const match of before.matchAll(pattern)) {
    let depth = 0;
    let open = true;
    for (let i = match.index + match[0].length; i < before.length && open; i++) {
      if (before[i] === "{") depth++;
      else if (before[i] === "}") open = --depth >= 0;
    }
    if (open) return true;
  }
  return false;
}

/** A call's second argument's text, its arguments starting at `from` (none where it has one alone) */
function secondArgument(code: string, from: number): string | undefined {
  let depth = 0;
  let start = -1;
  for (let i = from; i < code.length; i++) {
    const c = code[i]!;
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      if (depth === 0) return start < 0 ? undefined : code.slice(start, i).trim();
      depth--;
    } else if (c === "," && depth === 0) {
      if (start >= 0) return code.slice(start, i).trim();
      start = i + 1;
    }
  }
  return undefined;
}

/** What comes before a body up to its parameters' `)`, a return type after them left out (`(): () => void`); none where no `)` is */
function parameters(head: string): string | undefined {
  if (head.endsWith(")")) return head;
  // (The last `)` followed by a return type alone: an arrow type's own parentheses are followed by its `=>`)
  for (let i = head.lastIndexOf(")"); i >= 0; i = head.lastIndexOf(")", i - 1)) {
    if (/^\s*:[^{};]*$/.test(head.slice(i + 1))) return head.slice(0, i + 1);
  }
  return undefined;
}

// What opens a block that is no function's body
const BLOCKS = new Set(["if", "for", "while", "switch", "catch", "with"]);

/** The function a place is in: its name (`constructor`, a method's, a function's; none for an arrow) and where its body starts */
function enclosingFunction(code: string, at: number): { readonly name: string; readonly body: number } | undefined {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    const c = code[i]!;
    if (c === "}") depth++;
    else if (c === "{" && depth > 0) depth--;
    else if (c === "{") {
      const head = code.slice(0, i).replace(/\s+$/, "");
      // An arrow's body, or a function's or a method's (its parameters, a return type perhaps, before it)
      if (head.endsWith("=>")) return { name: "", body: i + 1 };
      const close = parameters(head);
      if (!close) continue;
      let parens = 0;
      let j = close.length - 1;
      for (; j >= 0; j--) {
        if (close[j] === ")") parens++;
        else if (close[j] === "(" && --parens === 0) break;
      }
      const name = /([\w$]+)\s*(?:<[^>]*>)?\s*$/.exec(close.slice(0, j))?.[1] ?? "";
      if (BLOCKS.has(name)) continue;
      return { name, body: i + 1 };
    }
  }
  return undefined;
}

describe("islands drawn by their state", () => {
  it("draw by hand nowhere, but where a file is still allowed its count (which only goes down)", () => {
    const found = Object.fromEntries(
      allSources()
        .map((file) => [file, manualPaints(file, read(file))] as const)
        .filter(([, count]) => count > 0),
    );
    // (Equal, not only at most: a file converted further lowers its number here, so the count never climbs back)
    expect(found).toEqual(ALLOWED);
  });

  it("counts a draw by hand and a root drawn again, not a comment, `render(null`, or a file without Preact", () => {
    expect(manualPaints("a.tsx", "this.paint();\nconst x = () => dialog.paint();")).toBe(2);
    expect(manualPaints("a.tsx", 'import { render } from "preact";\nrender(<A />, root);\nrender(null, root);')).toBe(1);
    expect(manualPaints("a.ts", 'import { render } from "preact";\nclass A { render(): Promise<void> { return this.queue(); } }')).toBe(0);
    expect(manualPaints("a.tsx", "// paint()\nconst repainted = 1;")).toBe(0);
    expect(manualPaints("a.ts", "chart.draw();")).toBe(0);
    expect(manualPaints("a.ts", 'import { signal } from "@preact/signals";\nview.redraw();')).toBe(1);
    expect(manualPaints("a.tsx", "box.append(media.draw(target, box));\nbox.append(media?.draw(target, box));")).toBe(0);
  });

  it("does not count a root's first drawing: in a constructor, into a node made or emptied before in the same function", () => {
    const head = 'import { render } from "preact";\n';
    expect(manualPaints("a.tsx", `${head}class A { constructor() { render(<B />, this.element); } }`)).toBe(0);
    expect(manualPaints("a.tsx", `${head}function a(doc) { const holder = doc.createDocumentFragment(); render(<B />, holder); }`)).toBe(0);
    expect(manualPaints("a.tsx", `${head}function a(into) { render(null, into); into.replaceChildren(); render(<B />, into); }`)).toBe(0);
    expect(manualPaints("a.tsx", `${head}export function a(into: HTMLElement): () => void { render(null, into); render(<B />, into); return () => undefined; }`)).toBe(0);
    // A root drawn again: into what a method was given or the object holds, or into a node another function made
    expect(manualPaints("a.tsx", `${head}class A { show(rows) { render(<B rows={rows} />, this.element); } }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(into) { render(<B />, into); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}const holder = document.createElement("div");\nfunction a() { render(<B />, holder); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(into) { render(<B />, into); render(null, into); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(into, rows) { if (!rows.length) { render(null, into); return; } render(<B rows={rows} />, into); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(doc) { const h = doc.createElement("div"); const d = () => render(<B />, h); d(); d(); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}class A { constructor() { effect(() => render(<B />, this.el)); } }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(doc) { const h = doc.createElement("div"); const d = () => void render(<B />, h); d(); }`)).toBe(1);
    expect(manualPaints("a.tsx", `${head}function a(doc) { const h = doc.createElement("div"); g(() => 1, render(<B />, h)); }`)).toBe(0);
    expect(manualPaints("a.tsx", `${head}function a(doc) { const f = (x) => x + 1; const h = doc.createElement("div"); render(<B />, h); }`)).toBe(0);
  });
});
