// What SilverBullet's space serves and lists, read alike: the URL it serves a file at, the names in what it lists. A
// SilverBullet binding (Silverware Core's, a plugin's host/silverbullet/) uses it, nothing else.
import { listOf } from "../objects.ts";

/** The URL SilverBullet serves a file of its space at (its files under `.fs/`, as its own media elements load them) */
export function documentUrl(path: string): string {
  return `.fs/${path.replace(/^\//, "").split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * The names in what SilverBullet lists (pages, files: objects with their `name`, or names), a list as Space Lua hands
 * it over (an empty one comes to JS as an empty object: seen 2026-11-07)
 */
export function namesOf(listed: unknown): string[] {
  return (listOf(listed) ?? []).flatMap((one): string[] => {
    if (typeof one === "string") return [one];
    const name = (one as { name?: unknown } | null)?.name;
    return typeof name === "string" ? [name] : [];
  });
}
