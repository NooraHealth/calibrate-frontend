import { render, screen, within } from "@/test-utils";
import { TicketContextCard } from "../TicketContextCard";

describe("TicketContextCard", () => {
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
});
