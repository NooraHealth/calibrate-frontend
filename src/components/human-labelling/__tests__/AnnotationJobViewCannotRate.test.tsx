import { render, screen, setupUser, waitFor, within } from "@/test-utils";
import { AnnotationJobView } from "../AnnotationJobView";

jest.mock("../../../lib/onboarding/engine", () => ({
  runTour: jest.fn(),
  stopTour: jest.fn(),
  isTourActive: jest.fn(() => false),
}));
jest.mock("canvas-confetti", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("../../../lib/api", () => ({
  getBackendUrl: () => "https://backend.example.com",
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

const FLAG_LABEL = "See something wrong? Or this ticket can't be rated?";
const REASON = "Reason (required)";

const evaluator = {
  uuid: "ev-1",
  name: "Urgency",
  description: "How urgent was it",
  evaluator_type: "custom",
  output_type: "binary" as const,
};

const ticket = (n: number) => ({
  id: n,
  uuid: `ticket-${n}`,
  task_id: "task-1",
  payload: {
    name: `t-${n}`,
    transcript: [
      {
        role: "user",
        label: "User",
        kind: "message",
        content: `Question of case ${n}`,
        at_ist: "2026-11-16 19:01:00",
        ts: Date.UTC(2026, 10, 16, 13, 31, 0),
      },
    ],
  },
  metadata: [
    { key: "Language", value: "hindi" },
    { key: "Opened", value: "2026-11-16 19:00:00" },
    { key: "Closed", value: "2026-11-16 20:00:00" },
  ],
  created_at: "2024-01-01",
  deleted_at: null,
});

const plainItem = {
  id: 9,
  uuid: "item-9",
  task_id: "task-1",
  payload: { name: "Item", chat_history: [], agent_response: "hi" },
  created_at: "2024-01-01",
  deleted_at: null,
};

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function job(over: Record<string, unknown> = {}) {
  return {
    job: {
      uuid: "job-1",
      status: "pending",
      created_at: "2024-01-01",
      completed_at: null,
      is_public: false,
      view_token: null,
    },
    annotator: { uuid: "ann-1", name: "Alice" },
    task: { uuid: "task-1", name: "Tickets", type: "conversation" },
    evaluators: [evaluator],
    items: [ticket(1), ticket(2)],
    annotations: [] as unknown[],
    read_only: false,
    ...over,
  };
}

let fetchMock: jest.Mock;
const posts = () =>
  fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "POST",
  );
const bodyOf = (n: number) =>
  JSON.parse((posts()[n][1] as RequestInit).body as string);

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.setItem(
    "calibrate:onboarding:v1:labelling-job:job-1",
    "skipped",
  );
  window.localStorage.removeItem("calibrate:labelling-draft:job-1");
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});

const serve = (body: unknown) =>
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? jsonResponse({ saved: [], count: 1, status: "pending" })
        : jsonResponse(body),
    ),
  );

const open = async (body: unknown = job(), mode: "public" | "public-readonly" = "public") => {
  serve(body);
  const user = setupUser();
  render(<AnnotationJobView token="tok" mode={mode} />);
  await screen.findByTestId("ticket-pane");
  return user;
};

/** The link that turns the flag on. It is only there while the ticket is not flagged. */
const flagLink = () => screen.getByTestId("cannot-rate-link");
/** The box a flagged ticket shows in place of the link. */
const flagBox = () => screen.queryByTestId("cannot-rate");
const removeFlag = () => screen.getByRole("button", { name: "Remove the flag" });
const nextCase = () => screen.getByTestId("case-next");
/** Opens the drawer of cases and returns the list inside it. */
const openCases = async (user: ReturnType<typeof setupUser>) => {
  await user.click(screen.getByTestId("case-switcher"));
  return within(screen.getByTestId("case-drawer")).getByTestId("ticket-case-list");
};

describe("flagging a ticket as wrong or impossible to rate", () => {
  it("offers the flag under the questions of a ticket", async () => {
    await open();
    expect(flagLink()).toHaveTextContent(FLAG_LABEL);
    expect(within(screen.getByTestId("question-stages")).getByTestId("cannot-rate-link")).toBeInTheDocument();
    expect(flagBox()).not.toBeInTheDocument();
    expect(screen.queryByLabelText(REASON)).not.toBeInTheDocument();
    expect(screen.queryByTestId("flagged-note")).not.toBeInTheDocument();
  });

  it("does not offer it on a job that is not made of tickets", async () => {
    serve(job({ task: { uuid: "task-1", name: "Plain", type: "llm" }, items: [plainItem] }));
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Urgency");
    expect(screen.queryByRole("checkbox", { name: FLAG_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate-link")).not.toBeInTheDocument();
  });

  it("says the questions are optional, keeps them usable, and asks for a reason once flagged", async () => {
    const user = await open();
    await user.click(flagLink());
    expect(screen.getByTestId("flagged-note")).toHaveTextContent(
      "This ticket is flagged. The questions are optional while flagged",
    );
    expect(screen.getByLabelText(REASON)).toBeInTheDocument();
    expect(flagBox()).toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate-link")).not.toBeInTheDocument();
    // The questions are still there to answer.
    expect(screen.getByRole("radiogroup", { name: "Urgency" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Correct" })).toBeEnabled();
    // Flagged but with nothing written, nothing is saved.
    await new Promise((r) => setTimeout(r, 900));
    expect(posts()).toHaveLength(0);
  });

  it("saves the flag with its reason on the row's own entry, and marks the case finished and flagged", async () => {
    const user = await open();
    await user.click(flagLink());
    await user.type(screen.getByLabelText(REASON), "The chat is empty");
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0)).toEqual({
      item_id: "ticket-1",
      annotations: [
        {
          evaluator_id: null,
          value: { comment: "", cannot_rate: true, cannot_rate_reason: "The chat is empty" },
        },
      ],
    });
    await waitFor(() =>
      expect(screen.getByTestId("case-switcher")).toHaveTextContent("Case 1 of 2 · 1 done"),
    );
    const list = await openCases(user);
    expect(within(list).getByRole("button", { name: "Case 1, completed" })).toBeInTheDocument();
    expect(within(list).getAllByTestId("case-flagged")).toHaveLength(1);
  });

  it("keeps the comment on the same entry", async () => {
    const user = await open();
    await user.click(screen.getByTestId("case-comment-link"));
    await user.type(screen.getByPlaceholderText("Add any notes about this case"), "note");
    await user.click(flagLink());
    await user.type(screen.getByLabelText(REASON), "x");
    await waitFor(() => expect(posts().length).toBeGreaterThan(0), { timeout: 3000 });
    await waitFor(
      () =>
        expect(bodyOf(posts().length - 1).annotations.at(-1)).toEqual({
          evaluator_id: null,
          value: { comment: "note", cannot_rate: true, cannot_rate_reason: "x" },
        }),
      { timeout: 3000 },
    );
  });

  it("clears the flag on the server when it is removed", async () => {
    const user = await open(
      job({
        annotations: [
          { item_id: "ticket-1", evaluator_id: null, value: { comment: "", cannot_rate: true, cannot_rate_reason: "Wrong chat" } },
        ],
      }),
    );
    expect(flagBox()).toBeInTheDocument();
    expect(screen.getByLabelText(REASON)).toHaveValue("Wrong chat");
    await user.click(removeFlag());
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0)).toEqual({
      item_id: "ticket-1",
      annotations: [{ evaluator_id: null, value: { comment: "" } }],
    });
    expect(screen.queryByTestId("flagged-note")).not.toBeInTheDocument();
    expect(flagBox()).not.toBeInTheDocument();
    const list = await openCases(user);
    expect(within(list).queryByTestId("case-flagged")).not.toBeInTheDocument();
  });

  it("opens a ticket the server holds as flagged with the flag on and the case counted as done", async () => {
    const user = await open(
      job({
        annotations: [
          { item_id: "ticket-1", evaluator_id: null, value: { cannot_rate: true, cannot_rate_reason: "Wrong chat" } },
        ],
      }),
    );
    expect(flagBox()).toBeInTheDocument();
    expect(screen.getByTestId("case-switcher")).toHaveTextContent("Case 1 of 2 · 1 done");
    const list = await openCases(user);
    expect(within(list).getByRole("button", { name: "Case 1, completed" })).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Case 2, not answered" })).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("reads a saved flag with no reason text as flagged with an empty reason", async () => {
    await open(
      job({
        annotations: [{ item_id: "ticket-1", evaluator_id: null, value: { cannot_rate: true } }],
      }),
    );
    expect(flagBox()).toBeInTheDocument();
    expect(screen.getByLabelText(REASON)).toHaveValue("");
  });

  it("shows a reviewer the flag and its reason in the read-only view", async () => {
    serve(
      job({
        read_only: true,
        annotations: [
          { item_id: "ticket-1", evaluator_id: null, value: { cannot_rate: true, cannot_rate_reason: "Wrong chat" } },
        ],
      }),
    );
    render(<AnnotationJobView token="tok" mode="public-readonly" />);
    const note = await screen.findByTestId("flag-note");
    expect(note).toHaveTextContent("Flagged: this ticket can't be rated");
    expect(note).toHaveTextContent("Wrong chat");
    expect(screen.queryByRole("checkbox", { name: FLAG_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate-link")).not.toBeInTheDocument();
  });

  it("goes to the next unfinished case once a flagged one is saved with Next", async () => {
    const user = await open();
    await user.click(flagLink());
    await user.type(screen.getByLabelText(REASON), "Bad");
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    await user.click(nextCase());
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toHaveTextContent("Question of case 2"),
    );
    // The next case carries no flag of its own.
    expect(flagBox()).not.toBeInTheDocument();
    expect(flagLink()).toBeInTheDocument();
  });

  it("stays on a flagged ticket that has no reason yet and marks the box red", async () => {
    const user = await open();
    await user.click(flagLink());
    await user.click(nextCase());
    expect(screen.getByTestId("ticket-pane")).toHaveTextContent("Question of case 1");
    expect(screen.getByRole("alert")).toHaveTextContent("Write a reason to continue");
    expect(screen.getByLabelText(REASON)).toHaveAttribute("aria-invalid", "true");
    expect(posts()).toHaveLength(0);
    // Writing the reason takes the red away, and the ticket can be left.
    await user.type(screen.getByLabelText(REASON), "Bad");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    await user.click(nextCase());
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toHaveTextContent("Question of case 2"),
    );
  });

  it("lets a ticket be left once the flag is removed again", async () => {
    const user = await open();
    await user.click(flagLink());
    await user.click(removeFlag());
    await user.click(nextCase());
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toHaveTextContent("Question of case 2"),
    );
    expect(posts()).toHaveLength(0);
  });
});
