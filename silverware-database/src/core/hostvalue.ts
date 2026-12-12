// A value a component shows of its host (what a view's state has: Group's arrangement, the properties hidden), kept as
// the component's state: read as it is first drawn and again where the component asks (`take`, once a write of it is
// done), so the component is drawn by what it holds, never by a call to draw it. A new host (the place drawn anew, a
// menu's content drawn again in place for it) gives its own value. Changed by another way while the same host is shown
// (none today: Group's and Visible properties' lists hold the focus in ⋯, and a write of the view's state draws the place
// anew, a new host), it shows the value taken last until the next `take`; what a change reads is the host's own then.
import { useState } from "preact/hooks";

/** The value `read` gives of `host`, as last taken; `take` reads it again, the component drawn with it */
export function useHostValue<H extends object, T>(host: H, read: (host: H) => T): readonly [T, () => void] {
  const [kept, setKept] = useState(() => ({ host, value: read(host) }));
  const value = kept.host === host ? kept.value : read(host);
  return [value, () => setKept({ host, value: read(host) })];
}
