import { render, screen, setupUser, within } from "@/test-utils";
import { JobsCreatedDialog, type CreatedJob } from "../JobsCreatedDialog";

const TASK = "6c0d851b-fda2-4690-a921-b71d7f538199";
const HOST = "https://calibrate-frontend-ngj13hhor-tech-noorahealths-projects.vercel.app";

const jobs: CreatedJob[] = [
  { uuid: "j1", public_token: "tok_one", annotator_id: "a1", annotator_name: "Alice", item_count: 3, status: "pending" },
  { uuid: "j2", public_token: "tok_two", annotator_id: "a2", annotator_name: "Bob", item_count: 3, status: "pending" },
];

describe("JobsCreatedDialog links", () => {
  it("shows, opens and copies the page's own address when no task, or another task, is given", async () => {
    const user = setupUser();
    const { unmount } = render(<JobsCreatedDialog isOpen jobs={jobs} onClose={jest.fn()} />);
    const own = `${window.location.origin}/annotate-job/tok_one`;
    expect(screen.getByText(own)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Alice/ })).toHaveAttribute("href", own);
    const spy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getAllByRole("button", { name: "Copy" })[0]);
    expect(spy).toHaveBeenCalledWith(own);
    unmount();
    render(<JobsCreatedDialog isOpen jobs={jobs} taskId="t-1" onClose={jest.fn()} />);
    expect(screen.getByText(`${window.location.origin}/annotate-job/tok_two`)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(".vercel.app");
  });

  it("uses the temporary address for the week-1 ticket review task, in what it shows, links to and copies", async () => {
    const user = setupUser();
    render(<JobsCreatedDialog isOpen jobs={jobs} taskId={TASK} onClose={jest.fn()} />);
    expect(screen.getByText(`${HOST}/annotate-job/tok_one`)).toBeInTheDocument();
    expect(screen.getByText(`${HOST}/annotate-job/tok_two`)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Bob/ })).toHaveAttribute("href", `${HOST}/annotate-job/tok_two`);
    const spy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getAllByRole("button", { name: "Copy" })[1]);
    expect(spy).toHaveBeenCalledWith(`${HOST}/annotate-job/tok_two`);
    // nothing else about the row changes
    const row = screen.getByText("Bob").parentElement as HTMLElement;
    expect(within(row).getByText(`${HOST}/annotate-job/tok_two`)).toBeInTheDocument();
  });
});
