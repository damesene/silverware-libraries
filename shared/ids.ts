// An element's id unique in the window, for what ARIA ties by id (a combobox's list and the name picked in it): a
// count of the bundle's own under a base of the plugin's (its prefix), so two plugins' never meet. Preact's `useId`
// is not: it counts from its root, every root's first the same.

let made = 0;

/** An id not given before in the window: `<base>-<count>` */
export function uniqueId(base: string): string {
  return `${base}-${++made}`;
}
