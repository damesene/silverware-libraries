import { describe, expect, it, vi } from "vitest";
import { createServices, validateService, validateServiceKey, versionFits } from "./services.ts";
import type { ServiceKey } from "../../shared/services.ts";

type Greeter = { greet(): string };
const GREETER: ServiceKey<Greeter> = { name: "greeter", version: "1.2", title: "Silverware Greeter" };
const greeter = (word: string): Greeter => ({ greet: () => word });

describe("the services' registry", () => {
  it("gives a taker what is offered now, and what is offered after it as it comes", () => {
    const services = createServices();
    services.offer(GREETER, greeter("hello"));
    const early = vi.fn();
    services.whenOffered(GREETER, { by: "Early" }, early);
    expect(early).toHaveBeenCalledTimes(1);
    expect(early.mock.calls[0]![0].greet()).toBe("hello");

    const other = createServices();
    const late = vi.fn();
    other.whenOffered(GREETER, { by: "Late" }, late);
    expect(late).not.toHaveBeenCalled();
    other.offer(GREETER, greeter("late"));
    expect(late).toHaveBeenCalledTimes(1);
    expect(late.mock.calls[0]![0].greet()).toBe("late");
  });

  it("replaces an offer by a later one of its name (a load of Space Lua again), each taker given the new one once", () => {
    const services = createServices();
    const taken = vi.fn();
    services.whenOffered(GREETER, { by: "Taker" }, taken);
    const first = greeter("first");
    services.offer(GREETER, first);
    // The same object offered again (a module's API, as its plugin starts again): nothing given anew
    services.offer(GREETER, first);
    expect(taken).toHaveBeenCalledTimes(1);
    services.offer(GREETER, greeter("second"));
    expect(taken).toHaveBeenCalledTimes(2);
    expect(taken.mock.calls[1]![0].greet()).toBe("second");
  });

  it("keeps one taking per taker and name: taken again, the one of before is told nothing more", () => {
    const services = createServices();
    const before = vi.fn();
    const now = vi.fn();
    services.whenOffered(GREETER, { by: "Taker" }, before);
    services.whenOffered(GREETER, { by: "Taker" }, now);
    services.offer(GREETER, greeter("hello"));
    expect(before).not.toHaveBeenCalled();
    expect(now).toHaveBeenCalledTimes(1);
    // Another taker of the same name is its own
    const another = vi.fn();
    services.whenOffered(GREETER, { by: "Another" }, another);
    expect(another).toHaveBeenCalledTimes(1);
  });

  it("stops a taking by the function it gave back, leaving a later one of the same taker alone", () => {
    const services = createServices();
    const first = vi.fn();
    const stop = services.whenOffered(GREETER, { by: "Taker" }, first);
    stop();
    services.offer(GREETER, greeter("hello"));
    expect(first).not.toHaveBeenCalled();
    const second = vi.fn();
    services.whenOffered(GREETER, { by: "Taker" }, second);
    stop();
    services.offer(GREETER, greeter("again"));
    expect(second).toHaveBeenCalledTimes(2);
  });

  it("gives no API of a version that does not fit, and tells why once Space Lua has loaded", () => {
    const services = createServices();
    const newer = vi.fn();
    const older = vi.fn();
    const fits = vi.fn();
    services.offer({ ...GREETER, version: "1.1" }, greeter("old"));
    services.whenOffered(GREETER, { by: "Silverware Newer" }, newer);
    services.whenOffered({ ...GREETER, version: "0.9" }, { by: "Silverware Older" }, older);
    services.whenOffered({ ...GREETER, version: "1.0" }, { by: "Silverware Fits" }, fits);
    expect(newer).not.toHaveBeenCalled();
    expect(older).not.toHaveBeenCalled();
    expect(fits).toHaveBeenCalledTimes(1);
    expect(services.problems()).toEqual([
      "Silverware Newer needs Silverware Greeter 1.2 or later of its API (it offers 1.1): run Library: Update All, then reload the page",
      "Silverware Older works with Silverware Greeter's API 0.x only (it offers 1.1): update Silverware Older: run Library: Update All, then reload the page",
    ]);
    // Offered anew in a version that fits: taken, nothing told any more
    services.offer({ ...GREETER, version: "1.4" }, greeter("new"));
    expect(newer).toHaveBeenCalledTimes(1);
    expect(services.problems()).toEqual(["Silverware Older works with Silverware Greeter's API 0.x only (it offers 1.4): update Silverware Older: run Library: Update All, then reload the page"]);
  });

  it("tells a service needed that nobody offered, not one a taker does without", () => {
    const services = createServices();
    services.whenOffered(GREETER, { by: "Silverware Needs", required: true }, () => undefined);
    services.whenOffered(GREETER, { by: "Silverware Optional" }, () => undefined);
    expect(services.problems()).toEqual(["Silverware Needs needs Silverware Greeter (not installed, or not started): install it with Library: Install, then reload the page"]);
    services.offer(GREETER, greeter("hello"));
    expect(services.problems()).toEqual([]);
  });

  it("ends every taking as Space Lua loads again: each plugin and script takes again, none of the load before told", () => {
    const services = createServices();
    const before = vi.fn();
    services.whenOffered(GREETER, { by: "Taker", required: true }, before);
    services.loading();
    expect(services.problems()).toEqual([]);
    services.offer(GREETER, greeter("again"));
    expect(before).not.toHaveBeenCalled();
    const now = vi.fn();
    services.whenOffered(GREETER, { by: "Taker" }, now);
    expect(now).toHaveBeenCalledTimes(1);
  });

  it("keeps a taker that fails from the others, one answering a promise (Space Lua's) too", async () => {
    const services = createServices();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    services.whenOffered(GREETER, { by: "Lua" }, (() => Promise.reject(new Error("no"))) as () => void);
    const after = vi.fn();
    services.whenOffered(GREETER, { by: "Failing" }, () => {
      throw new Error("no");
    });
    services.whenOffered(GREETER, { by: "After" }, after);
    services.offer(GREETER, greeter("hello"));
    expect(after).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(error).toHaveBeenCalledTimes(2), { timeout: 5_000 });
    error.mockRestore();
  });

  it("refuses a key that is none, and a taker that says not who it is", () => {
    const services = createServices();
    expect(() => services.offer({ name: "x", version: "1", title: "X" }, {})).toThrow('the service x\'s version is major.minor ("1.0"), not "1"');
    expect(() => services.whenOffered(GREETER, { by: "" }, () => undefined)).toThrow("a taker says who it is");
    expect(validateServiceKey(GREETER)).toBeUndefined();
    expect(validateServiceKey({ name: "x", version: "1.0" })).toBe("the service x's key has a title (who offers it, as the user is told)");
  });

  it("takes the methods called without their object (as Space Lua calls them)", () => {
    const { offer, whenOffered } = createServices();
    const taken = vi.fn();
    whenOffered(GREETER, { by: "Lua" }, taken);
    offer(GREETER, greeter("lua"));
    expect(taken).toHaveBeenCalledTimes(1);
  });
});

describe("a version's fit", () => {
  it("is the same major and the minor at least the taker's", () => {
    expect(versionFits("1.2", "1.2")).toBe("fits");
    expect(versionFits("1.3", "1.2")).toBe("fits");
    expect(versionFits("1.1", "1.2")).toBe("older");
    expect(versionFits("1.9", "2.0")).toBe("older");
    expect(versionFits("2.0", "1.4")).toBe("other major");
    expect(versionFits("10.0", "9.0")).toBe("other major");
  });

  it("is told of nothing where the taker does without what is not offered", () => {
    expect(validateService(GREETER, { by: "X" }, undefined)).toBeUndefined();
  });
});
