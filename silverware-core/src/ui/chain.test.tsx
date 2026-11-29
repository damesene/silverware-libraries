// @vitest-environment jsdom
import { signal } from "@preact/signals";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { Chain } from "./chain.tsx";

describe("Preact in the core", () => {
  const host = document.createElement("div");
  afterEach(() => act(() => render(null, host)));

  it("renders JSX, runs its hooks, and draws again as a signal changes, its own or one from outside", () => {
    const outside = signal("first");
    const drawn: HTMLButtonElement[] = [];
    act(() => render(<Chain outside={outside} onDrawn={(button) => drawn.push(button)} />, host));
    const button = host.querySelector("button")!;
    expect(host.querySelector(".swk-chain")?.textContent).toBe("0first");
    expect(drawn).toEqual([button]);

    act(() => button.click());
    act(() => {
      outside.value = "second";
    });
    expect(host.textContent).toBe("1second");
    // (The same element, changed in place: nothing drawn anew)
    expect(host.querySelector("button")).toBe(button);
  });

  it("leaves nothing behind once unmounted", () => {
    act(() => render(<Chain outside={signal("x")} />, host));
    act(() => render(null, host));
    expect(host.childNodes.length).toBe(0);
  });
});
