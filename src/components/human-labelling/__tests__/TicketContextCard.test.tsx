import { render, screen, setupUser, within } from "@/test-utils";
import { TicketContextCard, TicketPanelHead } from "../TicketContextCard";

describe("TicketContextCard", () => {
  beforeEach(() => window.localStorage.clear());

  it("folds down to one line with its arrow, keeps that for the next case, and opens again with the arrow", async () => {
    const user = setupUser();
    const notes = [{ label: "Profile summary", text: "Second pregnancy" }];
    const { unmount } = render(<TicketContextCard notes={notes} />);
    await user.click(screen.getByRole("button", { name: "Hide summary and profile" }));
    expect(screen.queryByText("Second pregnancy")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-context")).toHaveTextContent("Summary and profile");
    expect(window.localStorage.getItem("calibrate:ticket-summary-hidden")).toBe("1");
    unmount();
    render(<TicketContextCard notes={notes} />);
    expect(await screen.findByRole("button", { name: "Show summary and profile" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show summary and profile" }));
    expect(screen.getByText("Second pregnancy")).toBeInTheDocument();
    expect(window.localStorage.getItem("calibrate:ticket-summary-hidden")).toBe("0");
  });

  it("still works when the browser will not keep the choice", async () => {
    const user = setupUser();
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "x" }]} />);
    await user.click(screen.getByRole("button", { name: "Hide summary and profile" }));
    expect(screen.getByRole("button", { name: "Show summary and profile" })).toBeInTheDocument();
    get.mockRestore();
    set.mockRestore();
  });

  it("draws each note under its label, in the order given", () => {
    render(
      <TicketContextCard
        notes={[
          { label: "Summarized query (English)", text: "Asks if the baby is ok" },
          { label: "Profile summary", text: "Second pregnancy" },
        ]}
      />,
    );
    const card = screen.getByTestId("ticket-context");
    expect(card).toHaveAccessibleName("Summary and profile");
    const headings = within(card)
      .getAllByRole("heading")
      .map((h) => h.textContent);
    expect(headings).toEqual(["Summarized query (English)", "Profile summary"]);
    expect(within(card).getByText("Asks if the baby is ok")).toBeInTheDocument();
    expect(within(card).getByText("Second pregnancy")).toBeInTheDocument();
  });

  it("keeps the line breaks of a note", () => {
    render(
      <TicketContextCard notes={[{ label: "Profile summary", text: "Line one\nLine two" }]} />,
    );
    expect(screen.getByText(/Line one/)).toHaveClass("whitespace-pre-wrap");
  });

  it("draws nothing when there are no notes", () => {
    const { container } = render(<TicketContextCard notes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is flat and square: no rounded corners, no shadow, a thin line along the bottom", () => {
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "Second pregnancy" }]} />);
    const card = screen.getByTestId("ticket-context");
    expect(card.className).not.toMatch(/rounded|shadow/);
    expect(card.className).toContain("border-b");
    expect(card.className).not.toMatch(/(^|\s)border(\s|$)/); // no box round it, only the bottom line
  });

  it("is opaque, so nothing shows through it", () => {
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "Second pregnancy" }]} />);
    expect(screen.getByTestId("ticket-context")).toHaveClass("bg-background");
  });

  it("caps its height and scrolls inside itself, more tightly on a phone", () => {
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "A long text" }]} />);
    const card = screen.getByTestId("ticket-context");
    expect(card).toHaveClass("max-h-[20vh]", "md:max-h-[30vh]", "overflow-y-auto", "overscroll-contain");
  });

  it("can be reached with the keyboard, so a long text can be scrolled", () => {
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "A long text" }]} />);
    expect(screen.getByTestId("ticket-context")).toHaveAttribute("tabindex", "0");
  });

  it("hands its element to a ref, to be measured", () => {
    const ref = { current: null as HTMLElement | null };
    render(<TicketContextCard notes={[{ label: "Profile summary", text: "x" }]} innerRef={ref} />);
    expect(ref.current).toBe(screen.getByTestId("ticket-context"));
  });
});

describe("TicketPanelHead", () => {
  it("sticks to the top edge, bleeds to the panel's edges, and is opaque", () => {
    render(
      <TicketPanelHead>
        <p>inside</p>
      </TicketPanelHead>,
    );
    const head = screen.getByTestId("ticket-panel-head");
    expect(head).toHaveClass("sticky", "top-0", "md:-top-6", "z-10", "bg-background", "-mx-4", "md:-mx-6");
    expect(head).toHaveTextContent("inside");
    expect(head.className).not.toMatch(/rounded|shadow/);
  });
});
