import type { TicketPanelNote } from "@/lib/ticketView";
import { summaryNotes } from "@/components/human-labelling/item-panes/TicketInfoTabs";

/**
 * The summary the two "Summarized query" questions ask about, shown right above
 * them so a rater reads it and answers in one place. It is the same text the
 * "Full chat summary" tab of the case details shows: English when the ticket
 * has a translation, else the original.
 *
 * Draws nothing when the ticket carries no summary note at all.
 */
export function SummaryCard({ panel }: { panel: TicketPanelNote[] }) {
  const notes = summaryNotes(panel);
  if (notes.length === 0) return null;
  return (
    <section
      aria-label="Summarized query"
      data-testid="summary-card"
      data-tutorial="job-summary"
      className="rounded-xl border border-[#E0D9D1] bg-[#FDFAF7] px-4 py-3.5"
    >
      <h3 className="m-0 mb-1 text-xs font-semibold text-[#5E5A56]">Summarized query</h3>
      {notes.map((n, i) => (
        <p
          key={i}
          className={`m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#383838] ${
            n.placeholder ? "italic text-[#5E5A56]" : ""
          } ${i > 0 ? "mt-2" : ""}`}
        >
          {n.text}
        </p>
      ))}
    </section>
  );
}
