// A mistake in a definition, told alike by every Silverware plugin (each told it its own way before): a block of
// Space Lua written into each API page defining `define…` functions (Silverware Core's too), before the page's first
// block, defining `silverware_internal.<key>.definitionProblem(problem, name)`. Each `define…` hands it what its JS said
// was wrong: the problem is shown in a notification kept until it is closed, naming the pages whose `space-lua` blocks
// call the function, each with a button opening it (the first three). An error of Lua's would stop the rest of the
// user's script, so none is raised. Run by scripts/build.mjs: `build` writes the blocks, `--check` fails where a page's
// block differs from what this script writes.
import { readFile, writeFile } from "node:fs/promises";
import { PLUGINS } from "./plugins.mjs";

/** The first line of the block, by which it is found in a page */
export const NOTICE_MARK = "-- A mistake in a definition, told alike by every Silverware plugin";

/** A plugin's key in Lua (`silverware_internal.<key>`): its folder's name past `silverware-` */
const keyOf = (library) => library.slice("silverware-".length).replaceAll("-", "_");

/** Whether an API page defines a `define…` function of Space Lua (its own, or the formulas' for the core) */
export const definesFunctions = (page) => /^\s*function silverware\.\w+\.define\w*\(/m.test(page);

/** The block for a plugin's key, its fences included */
export function noticeBlock(key) {
  return [
    "```space-lua",
    `${NOTICE_MARK} (written by scripts/definenotice.mjs: edit it there,`,
    "-- never here): its define… functions hand it what was wrong, shown until it is closed with the pages calling the",
    "-- function and a way there; no error of Lua's, which would stop the rest of the user's script",
    "-- priority: 55",
    "silverware_internal = silverware_internal or {}",
    `silverware_internal.${key} = silverware_internal.${key} or {}`,
    "-- The pages whose space-lua blocks call the function (a definition does not say where it comes from), each with its",
    "-- first such block's ref (Page@123)",
    "local function callers(name)",
    "  local pages = {}",
    "  local seen = {}",
    "  for _, block in ipairs(query[[from index.tag \"space-lua\"]]) do",
    "    -- (A call with parentheses, or with a table alone, Lua's `f { … }`)",
    "    local calls = string.find(block.script, name .. \"(\", 1, true) or string.find(block.script, name .. \" {\", 1, true) or string.find(block.script, name .. \"{\", 1, true)",
    "    local defines = string.find(block.script, \"function \" .. name, 1, true)",
    "    local page = block.ref",
    "    local at = string.find(page, \"@\", 1, true)",
    "    while at do",
    "      local next = string.find(page, \"@\", at + 1, true)",
    "      if not next then break end",
    "      at = next",
    "    end",
    "    if at then page = string.sub(page, 1, at - 1) end",
    "    if calls and not defines and not seen[page] then",
    "      seen[page] = true",
    "      pages[#pages + 1] = { name = page, ref = block.ref }",
    "    end",
    "  end",
    "  return pages",
    "end",
    "-- What a define… function's JS said was wrong (nothing: all is well), name the function's whole name",
    `function silverware_internal.${key}.definitionProblem(problem, name)`,
    "  if not problem then return end",
    "  local pages = callers(name)",
    "  local names = {}",
    "  local actions = {}",
    "  for i, page in ipairs(pages) do",
    "    names[i] = page.name",
    "    if i <= 3 then",
    "      actions[#actions + 1] = { name = \"Open \" .. page.name, run = function() editor.navigate(page.ref) end }",
    "    end",
    "  end",
    "  if #pages > 0 then",
    "    problem = problem .. \" Called on \" .. table.concat(names, \", \") .. \".\"",
    "  else",
    "    problem = problem .. \" Search the space for \" .. name .. \" to find the script.\"",
    "  end",
    "  -- (No actions where no page was found: an empty Lua table reaches SilverBullet as an object, not a list)",
    "  local options = { timeout = 0 }",
    "  if #actions > 0 then options.actions = actions end",
    "  editor.flashNotification(problem, \"error\", options)",
    "end",
    "```",
  ].join("\n");
}

/** A page with the block in it: the block of before replaced, else put before its first block of Space Lua */
export function withNotice(page, block) {
  const blocks = [...page.matchAll(/^```space-lua\n[\s\S]*?^```$/gm)];
  const before = blocks.find((b) => b[0].startsWith(`\`\`\`space-lua\n${NOTICE_MARK}`));
  if (before) return page.slice(0, before.index) + block + page.slice(before.index + before[0].length);
  const first = blocks[0];
  if (!first) throw new Error("No space-lua block to put the notice before");
  return `${page.slice(0, first.index)}${block}\n\n${page.slice(first.index)}`;
}

/** The API pages defining `define…` functions, with their keys: each plugin's of the one list */
export async function noticePages() {
  const pages = [];
  for (const { folder } of PLUGINS) {
    const path = `${folder}/${folder}-api.md`;
    const text = await readFile(path, "utf8")
      .then((t) => t.replaceAll("\r\n", "\n"))
      .catch(() => undefined);
    if (text !== undefined && definesFunctions(text)) pages.push({ path, text, key: keyOf(folder) });
  }
  return pages;
}

/** Writes each page's block (or, with `check`, tells each page that differs); how many failed */
export async function definitionNotices(check) {
  let problems = 0;
  for (const { path, text, key } of await noticePages()) {
    const written = withNotice(text, noticeBlock(key));
    if (written === text) continue;
    if (check) {
      console.error(`${path}: its block telling a definition's mistake differs from what scripts/definenotice.mjs writes: run npm run build`);
      problems++;
    } else await writeFile(path, written);
  }
  return problems;
}
