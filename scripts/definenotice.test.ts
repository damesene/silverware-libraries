// A mistake in a definition is told alike by every plugin (scripts/definenotice.mjs): each API page defining define…
// functions has the block, and each define… function hands its JS's problem to it under its own whole name, no
// notification of its own.
import { describe, expect, it } from "vitest";
import { NOTICE_MARK, noticeBlock, noticePages, withNotice } from "./definenotice.mjs";

const pages = await noticePages();

describe("a definition's mistake, told alike", () => {
  it("every plugin defining define… functions has its API page's block, the core's too", () => {
    const keys = pages.map((page) => page.key).sort();
    expect(keys).toEqual(["assets", "chart", "core", "database", "icons", "table", "tags", "toolbar"]);
    for (const { text, key } of pages) expect(withNotice(text, noticeBlock(key))).toBe(text);
  });

  it("every define… function given a window hands its problem to the block, by its whole name", () => {
    for (const { path, text, key } of pages) {
      const defined = [...text.matchAll(/^ {2}function (silverware\.\w+\.define\w*)\((\w*)\)\n([\s\S]*?)^ {2}end$/gm)];
      expect(defined.length, path).toBeGreaterThan(0);
      for (const [, name = "", , body] of defined)
        expect(body, `${path} ${name}`).toMatch(new RegExp(`(silverware_internal\\.${key}|internal)\\.definitionProblem\\(.*, "${name.replaceAll(".", "\\.")}"\\)`));
    }
  });

  it("no API page shows a definition's problem by a notification of its own", () => {
    for (const { path, text } of pages) {
      const own = [...text.matchAll(/^```space-lua\n[\s\S]*?^```$/gm)]
        .map(([block]) => block)
        .filter((block) => !block.startsWith(`\`\`\`space-lua\n${NOTICE_MARK}`) && !block.startsWith("```space-lua\n-- Silverware Core's gate"));
      for (const block of own) expect(block, path).not.toMatch(/flashNotification\(problem/);
    }
  });

  it("names the pages calling the function, kept until closed, with a way there", () => {
    const block = noticeBlock("tags");
    expect(block).toContain('"function " .. name');
    expect(block).toContain('" Called on "');
    expect(block).toContain("local options = { timeout = 0 }");
    // (Its actions given only where a page was found: an empty Lua table reaches SilverBullet as no list)
    expect(block).toContain("if #actions > 0 then options.actions = actions end");
    expect(block).toContain("function silverware_internal.tags.definitionProblem(problem, name)");
    // (A call by Lua's table alone found too: `silverware.formulas.defineSource { … }`)
    expect(block).toContain('string.find(block.script, name .. " {", 1, true)');
    expect(block).toContain('string.find(block.script, name .. "{", 1, true)');
  });

  it("every API page defining define… functions ends a load of Space Lua at -900 (shared/definitions.ts `LoadDefinitions`)", () => {
    for (const { path, text, key } of pages) {
      const done = key === "core" ? "formulasDone" : "definitionsDone";
      expect(text, path).toMatch(new RegExp(`-- priority: -900\\n[\\s\\S]*?\\.${done}\\(\\)`));
    }
  });
});
