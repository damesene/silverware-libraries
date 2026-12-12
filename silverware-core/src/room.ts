// The room a plugin's bar docked at an edge of the window takes there (Silverware Toolbar's, docked at the bottom or
// under the top bar), told to the other plugins as a CSS variable on the root, so what they lay at that edge (Silverware
// Layout's zoom label at the bottom) stands clear of it without knowing whose bar it is. None set: no room taken. Set
// and followed by `page.setRoom` and `page.room` (page.ts), the core's alone: a plugin sets and reads the room through
// them, a style page by the variable's name. Pure.

/** The CSS variable of the room taken at an edge (a length, `120px`) */
export function roomVariable(edge: "top" | "bottom"): string {
  return `--sw-room-${edge}`;
}
