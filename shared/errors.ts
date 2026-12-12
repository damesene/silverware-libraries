// An error's text, as every plugin tells what failed. Pure.

/** A thrown value's text: an `Error`'s message, else the value as a string */
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
