// @vitest-environment jsdom
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { useHostValue } from "./hostvalue.ts";

type Host = { hidden: readonly string[] };

let take: () => void = () => {};

function Shown({ host }: { readonly host: Host }) {
  const [hidden, again] = useHostValue(host, (one) => one.hidden);
  take = again;
  return <p>{hidden.join(",")}</p>;
}

afterEach(() => {
  render(null, document.body);
  document.body.replaceChildren();
});

describe("a host's value kept as a component's state", () => {
  it("shows the value as first read, the value read again once taken, and a new host's own", async () => {
    const host: Host = { hidden: ["a"] };
    render(<Shown host={host} />, document.body);
    expect(document.body.textContent).toBe("a");
    // (A write changed it: nothing drawn until it is taken)
    host.hidden = ["a", "b"];
    expect(document.body.textContent).toBe("a");
    take();
    await drawnUntil(() => document.body.textContent === "a,b");
    // (The place drawn anew: a new host, its value shown as it is)
    render(<Shown host={{ hidden: ["c"] }} />, document.body);
    expect(document.body.textContent).toBe("c");
  });
});
