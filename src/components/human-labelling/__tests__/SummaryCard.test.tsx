import { render, screen } from "@/test-utils";
import { SummaryCard } from "../SummaryCard";

describe("SummaryCard", () => {
  it("draws nothing for a ticket with no summary", () => {
    const { container } = render(
      <SummaryCard panel={[{ label: "Profile summary", text: "Second pregnancy" }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the English summary when the ticket has one", () => {
    render(
      <SummaryCard
        panel={[
          { label: "Summarized query", text: "Original words" },
          { label: "Summarized query (English)", text: "Baby has a mild fever since morning" },
        ]}
      />,
    );
    const card = screen.getByTestId("summary-card");
    expect(card).toHaveAccessibleName("Summarized query");
    expect(card).toHaveTextContent("Baby has a mild fever since morning");
    expect(card).not.toHaveTextContent("Original words");
  });

  it("falls back to the original, and keeps every note it has", () => {
    render(
      <SummaryCard
        panel={[
          { label: "Summarized query", text: "First part" },
          { label: "Summarized query", text: "Second part" },
        ]}
      />,
    );
    expect(screen.getByText("First part")).toBeInTheDocument();
    expect(screen.getByText("Second part")).toHaveClass("mt-2");
  });

  it("draws a stand-in note in italics", () => {
    render(
      <SummaryCard
        panel={[{ label: "Summarized query", text: "Nothing here yet", placeholder: true }]}
      />,
    );
    expect(screen.getByText("Nothing here yet")).toHaveClass("italic");
  });
});
