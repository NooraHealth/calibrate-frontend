import { renderHook } from "@testing-library/react";
import { readTicketViewFlags, useTicketViewFlags } from "../useTicketViewFlags";

describe("readTicketViewFlags", () => {
  it("is off with nothing in the address and no build setting", () => {
    expect(readTicketViewFlags("", undefined)).toEqual({
      classic: false,
      debug: false,
    });
  });

  it("turns the classic view on from the address", () => {
    expect(readTicketViewFlags("?noora_view=classic", undefined).classic).toBe(
      true,
    );
  });

  it("turns the classic view on from the build setting", () => {
    expect(readTicketViewFlags("", "classic").classic).toBe(true);
  });

  it("lets the address override the build setting in both directions", () => {
    expect(
      readTicketViewFlags("?noora_view=interactive", "classic").classic,
    ).toBe(false);
    expect(readTicketViewFlags("?noora_view=classic", "").classic).toBe(true);
  });

  it("turns debug on only for debug=1", () => {
    expect(readTicketViewFlags("?debug=1", undefined).debug).toBe(true);
    expect(readTicketViewFlags("?debug=true", undefined).debug).toBe(false);
  });
});

describe("useTicketViewFlags", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("reads the address of the page", () => {
    window.history.replaceState(null, "", "/?debug=1&noora_view=classic");
    const { result } = renderHook(() => useTicketViewFlags());
    expect(result.current).toEqual({ classic: true, debug: true });
  });
});
