import { fireEvent, render, screen, setupUser, waitFor, within } from "@/test-utils";
import { runTour } from "../../../lib/onboarding/engine";
import { AnnotationJobView } from "../AnnotationJobView";

// Page-level tests of the ticket review layout: the top bar, the drawer of
// cases, the questions a stage at a time, and what each of them does to the
// rest of the page. Every ticket here is invented.

jest.mock("sonner", () => ({
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
}));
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

const SEEN_KEY = "calibrate:onboarding:v1:labelling-job:job-1";
const DRAFT_KEY = "calibrate:labelling-draft:job-1";
const DENSITY_KEY = "calibrate:ticket-density";

const yesNo = (yes: string, no: string) => ({
  scale: [
    { value: true, name: yes, description: "" },
    { value: false, name: no, description: "" },
  ],
});
const ev = (uuid: string, name: string, yes: string, no: string) => ({
  uuid,
  name,
  description: null,
  evaluator_type: "custom",
  output_type: "binary" as const,
  output_config: yesNo(yes, no),
});

// The real question names, so each lands in its own stage.
const SYM = "Symptoms or concerns reported by the user";
const URG = "Urgency of the case";
const SUM = "Summarized query: is it accurate?";
const R1 = "Response 1 – Clinical accuracy";
const R2 = "Response 2 – Clinical accuracy";
const CMP = "Clinical preference between responses";
const rubric = [
  ev("sym", SYM, "Yes", "No"),
  ev("urg", URG, "Urgent", "Not urgent"),
  ev("sum", SUM, "Accurate", "Not accurate"),
  ev("r1", R1, "Sendable", "Not sendable"),
  ev("r2", R2, "Sendable", "Not sendable"),
  ev("cmp", CMP, "Exact same response", "Different"),
];
const STAGE_TITLES = [
  "The user's message",
  "The summary",
  "Response 1",
  "Response 2",
  "Compare the responses",
];

const note = (label: string, content: string) => ({
  role: "note",
  label,
  kind: "note",
  content,
  at_ist: "2026-11-16 19:02:00",
  ts: Date.UTC(2026, 10, 16, 13, 32, 0),
});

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
      note("Summarized query (English)", `Summary of case ${n}`),
      note("Response 1", `Rest well in case ${n}`),
      note("Response 2", `Drink warm water in case ${n}`),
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

const saved = (n: number, evaluator_id: string, value: boolean) => ({
  item_id: `ticket-${n}`,
  evaluator_id,
  value: { value },
});
/** Every question of a case answered, with nothing owed on any of them. */
const allAnswered = (n: number) => [
  saved(n, "sym", false),
  saved(n, "urg", true),
  saved(n, "sum", true),
  saved(n, "r1", true),
  saved(n, "r2", true),
  saved(n, "cmp", false),
];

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
    task: {
      uuid: "task-1",
      name: "Weekly review (ticket view v2)",
      type: "conversation",
    },
    evaluators: rubric,
    items: [ticket(1), ticket(2), ticket(3)],
    annotations: [] as unknown[],
    read_only: false,
    ...over,
  };
}

let fetchMock: jest.Mock;
/** What the next saves answer with: 200 unless a test says otherwise. */
let saveStatusCode = 200;
const posts = () =>
  fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "POST",
  );
const bodyOf = (n: number) =>
  JSON.parse((posts()[n][1] as RequestInit).body as string);
const lastBody = () => bodyOf(posts().length - 1);

const serve = (body: unknown) =>
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? jsonResponse(
            { saved: [], count: 1, status: "pending" },
            saveStatusCode,
          )
        : jsonResponse(body),
    ),
  );

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem(SEEN_KEY, "skipped");
  saveStatusCode = 200;
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  window.localStorage.removeItem(DRAFT_KEY);
  window.localStorage.removeItem(DENSITY_KEY);
});

type User = ReturnType<typeof setupUser>;

const open = async (
  body: unknown = job(),
  mode: "public" | "public-readonly" = "public",
) => {
  serve(body);
  const user = setupUser();
  const view = render(<AnnotationJobView token="tok" mode={mode} />);
  await screen.findByTestId("ticket-pane");
  return { user, ...view };
};

const expectCase = (n: number) =>
  expect(screen.getByTestId("ticket-pane")).toHaveTextContent(
    `Question of case ${n}`,
  );
const position = () => screen.getByTestId("case-switcher-long");
const stageTitle = () => screen.getByTestId("stage-title");
const primary = () => screen.getByTestId("primary-action");
const saveLine = () => screen.getByTestId("save-status");
const drawer = () => screen.queryByTestId("case-drawer");
/** Opens a stage from the row of stages, by where it sits. */
const goToStage = async (user: User, title: string) => {
  const tab = screen
    .getAllByTestId(/^stage-tab-\d+$/)
    .find((t) => t.getAttribute("aria-label")?.startsWith(`${title},`));
  if (!tab) throw new Error(`No stage called ${title}`);
  await user.click(tab);
};
/** Picks an answer of a question of the open stage. */
const answer = async (user: User, question: string, label: string) =>
  user.click(
    within(screen.getByRole("radiogroup", { name: question })).getByRole(
      "radio",
      { name: label },
    ),
  );
const openCases = async (user: User) => {
  await user.click(screen.getByTestId("case-switcher"));
  return screen.getByTestId("case-drawer");
};
const tabCount = () => screen.getAllByTestId(/^stage-tab-\d+$/).length;

describe("the top bar of a ticket review", () => {
  it("shows the job's title and where the reader is among the cases", async () => {
    await open(job({ annotations: allAnswered(2) }));
    const bar = screen.getByTestId("review-topbar");
    // The "(ticket view ...)" tail of a rubric task's name is left off.
    expect(
      within(bar).getByRole("heading", { level: 1, name: "Weekly review" }),
    ).toBeInTheDocument();
    expect(position()).toHaveTextContent("Case 1 of 3 · 1 done");
    expect(screen.getByTestId("case-switcher")).toHaveAccessibleName(
      "Case 1 of 3, 1 done. Open the list of cases",
    );
    // The job info button rides at the end of the bar.
    expect(within(bar).getByRole("button", { name: /job/i })).toBeInTheDocument();
    // None of the old header is drawn beside it.
    expect(
      screen.queryByRole("button", { name: "How this works" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Ticket 1 of 3")).not.toBeInTheDocument();
  });

  it("changes the case with Previous and Next, and stops at both ends", async () => {
    const { user } = await open();
    expect(screen.getByTestId("case-prev")).toBeDisabled();
    await user.click(screen.getByTestId("case-next"));
    expectCase(2);
    expect(position()).toHaveTextContent("Case 2 of 3 · 0 done");
    await user.click(screen.getByTestId("case-next"));
    expectCase(3);
    expect(screen.getByTestId("case-next")).toBeDisabled();
    await user.click(screen.getByTestId("case-prev"));
    expectCase(2);
    expect(screen.getByTestId("case-prev")).toBeEnabled();
  });

  it("lays the ticket and the questions out as two fixed columns with nothing to fold", async () => {
    await open();
    expect(
      within(screen.getByTestId("review-reading")).getByTestId("ticket-pane"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("review-questions")).getByTestId(
        "question-stages",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hide cases/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hide questions/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("marks a completed job beside the title", async () => {
    await open(
      job({
        job: {
          uuid: "job-1",
          status: "completed",
          created_at: "2024-01-01",
          completed_at: "2024-01-02",
          is_public: false,
          view_token: null,
        },
        annotations: [1, 2, 3].flatMap(allAnswered),
      }),
    );
    expect(screen.getByTestId("job-completed")).toHaveTextContent("Completed");
    expect(position()).toHaveTextContent("Case 1 of 3 · 3 done");
  });
});

describe("the drawer of cases", () => {
  it("is not in the page until the case button opens it", async () => {
    const { user } = await open();
    expect(drawer()).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-case-list")).not.toBeInTheDocument();
    expect(screen.getByTestId("case-switcher")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const panel = await openCases(user);
    expect(panel).toHaveAccessibleName("List of cases");
    expect(within(panel).getByTestId("ticket-case-list")).toBeInTheDocument();
    expect(screen.getByTestId("case-switcher")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await user.click(screen.getByTestId("case-drawer-close"));
    expect(drawer()).not.toBeInTheDocument();
  });

  it("opens on the slash key", async () => {
    const { user } = await open();
    await user.keyboard("/");
    expect(drawer()).toBeInTheDocument();
  });

  it("leaves a slash typed in a text box alone", async () => {
    const { user } = await open();
    await user.click(screen.getByTestId("case-comment-link"));
    const box = screen.getByLabelText("Comments (optional)");
    await user.type(box, "either/or");
    expect(box).toHaveValue("either/or");
    expect(drawer()).not.toBeInTheDocument();
  });

  it("opens on a slash that reaches the page from no element at all", async () => {
    await open();
    fireEvent.keyDown(document, { key: "/" });
    expect(drawer()).toBeInTheDocument();
  });

  it("leaves a slash typed in an editable part of the page alone", async () => {
    await open();
    // jsdom does not work this out from the attribute, so the test says it.
    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", { value: true });
    document.body.appendChild(editable);
    fireEvent.keyDown(editable, { key: "/" });
    expect(drawer()).not.toBeInTheDocument();
    editable.remove();
  });

  it("leaves a slash another part of the page has already used alone", async () => {
    await open();
    const used = (e: KeyboardEvent) => e.preventDefault();
    // Heard first, on the way down, the way a control with its own slash key would.
    document.addEventListener("keydown", used, true);
    fireEvent.keyDown(document.body, { key: "/" });
    document.removeEventListener("keydown", used, true);
    expect(drawer()).not.toBeInTheDocument();
  });

  it("ignores a slash pressed with Ctrl, Cmd or Alt", async () => {
    const { user } = await open();
    await user.keyboard("{Control>}/{/Control}");
    await user.keyboard("{Meta>}/{/Meta}");
    await user.keyboard("{Alt>}/{/Alt}");
    expect(drawer()).not.toBeInTheDocument();
  });

  it("does nothing on a slash while a window is open over the page", async () => {
    const { user } = await open();
    await user.click(screen.getByTestId("help-menu-button"));
    await user.click(screen.getByRole("menuitem", { name: "Keyboard shortcuts" }));
    expect(
      screen.getByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeInTheDocument();
    await user.keyboard("/");
    expect(drawer()).not.toBeInTheDocument();
    // Once the window is closed the key works again.
    await user.click(screen.getByRole("button", { name: "Got it" }));
    await user.keyboard("/");
    expect(drawer()).toBeInTheDocument();
  });

  it("opens the picked case and closes itself", async () => {
    const { user } = await open();
    const panel = await openCases(user);
    await user.click(
      within(panel).getByRole("button", { name: "Case 3, not answered" }),
    );
    await waitFor(() => expectCase(3));
    expect(drawer()).not.toBeInTheDocument();
    expect(position()).toHaveTextContent("Case 3 of 3");
  });

  it("keeps the arrow keys from changing the case while it is open", async () => {
    const { user } = await open();
    await openCases(user);
    // Off the search box, where an arrow would be a key of the page.
    screen.getByTestId("case-drawer-close").focus();
    await user.keyboard("{ArrowRight}");
    await user.keyboard("{ArrowDown}");
    expectCase(1);
    await user.click(screen.getByTestId("case-drawer-close"));
    await user.keyboard("{ArrowRight}");
    expectCase(2);
    await user.keyboard("{ArrowLeft}");
    expectCase(1);
  });

  it("counts the cases in play in the top bar when the list is filtered", async () => {
    const { user } = await open(job({ annotations: allAnswered(2) }));
    expect(position()).toHaveTextContent("Case 1 of 3 · 1 done");
    await user.click(screen.getByTestId("case-next"));
    expect(position()).toHaveTextContent("Case 2 of 3 · 1 done");
    const panel = await openCases(user);
    await user.click(within(panel).getByRole("radio", { name: /^Unfinished/ }));
    await user.click(screen.getByTestId("case-drawer-close"));
    // The finished case is out of the list, so the first case left in is opened.
    await waitFor(() => expectCase(1));
    expect(position()).toHaveTextContent("Case 1 of 2 · 0 done");
    // Next steps over the case the filter hides.
    await user.click(screen.getByTestId("case-next"));
    await waitFor(() => expectCase(3));
    expect(position()).toHaveTextContent("Case 2 of 2 · 0 done");
    expect(screen.getByTestId("case-next")).toBeDisabled();
  });
});

describe("the stage a case opens on", () => {
  it("is the first stage for a new case", async () => {
    await open();
    expect(screen.getByTestId("question-stages")).toBeInTheDocument();
    expect(tabCount()).toBe(5);
    expect(stageTitle()).toHaveTextContent("The user's message");
    expect(screen.getByTestId("stage-tab-0")).toHaveAttribute(
      "aria-current",
      "step",
    );
    // Every question of the stage is on screen at once, and only those.
    expect(screen.getByRole("radiogroup", { name: SYM })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: URG })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: SUM })).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-view")).not.toBeInTheDocument();
  });

  it("is the first stage with anything left for a case partly answered", async () => {
    await open(
      job({
        annotations: [saved(1, "sym", false), saved(1, "urg", true), saved(1, "sum", true)],
      }),
    );
    expect(stageTitle()).toHaveTextContent("Response 1");
    expect(screen.getByTestId("stage-tab-0")).toHaveAttribute("data-progress", "done");
    expect(screen.getByTestId("stage-tab-2")).toHaveAttribute("aria-current", "step");
  });

  it("is the review for a case that is fully answered", async () => {
    // With every case answered the job opens on its first one.
    await open(job({ annotations: [1, 2, 3].flatMap(allAnswered) }));
    expectCase(1);
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    expect(screen.getByTestId("review-view")).toHaveTextContent(
      "All 6 questions are answered and saved",
    );
    expect(screen.queryByTestId("stage-title")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reviewing-now")).not.toBeInTheDocument();
  });

  it("starts another case on that case's own stage, not the one left behind", async () => {
    const { user } = await open(
      job({
        annotations: [
          ...allAnswered(2),
          saved(3, "sym", false),
          saved(3, "urg", true),
        ],
      }),
    );
    await goToStage(user, "Response 2");
    expect(stageTitle()).toHaveTextContent("Response 2");
    await user.click(screen.getByTestId("case-next"));
    expectCase(2);
    // Case 2 has nothing left, so it opens on its review.
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    await user.click(screen.getByTestId("case-next"));
    expectCase(3);
    expect(stageTitle()).toHaveTextContent("The summary");
    await user.click(screen.getByTestId("case-prev"));
    await user.click(screen.getByTestId("case-prev"));
    expectCase(1);
    // Back on the first case, which starts over on its first stage with anything left.
    expect(stageTitle()).toHaveTextContent("The user's message");
  });
});

describe("walking the stages", () => {
  it("goes stage by stage with Continue to the review, and on to the next case", async () => {
    const { user } = await open();
    for (const [i, title] of STAGE_TITLES.entries()) {
      expect(stageTitle()).toHaveTextContent(title);
      expect(screen.getByTestId(`stage-tab-${i}`)).toHaveAttribute(
        "aria-current",
        "step",
      );
      expect(primary()).toHaveTextContent("Continue");
      await user.click(primary());
    }
    const review = screen.getByTestId("review-view");
    expect(review).toHaveTextContent("Review and move on");
    expect(review).toHaveTextContent("6 questions are not answered");
    expect(primary()).toHaveTextContent("Next case");
    await user.click(primary());
    await waitFor(() => expectCase(2));
    expect(stageTitle()).toHaveTextContent("The user's message");
    expect(posts()).toHaveLength(0);
  });

  it("goes back a stage with Back", async () => {
    const { user } = await open();
    expect(screen.queryByTestId("stage-back")).not.toBeInTheDocument();
    await user.click(primary());
    expect(stageTitle()).toHaveTextContent("The summary");
    await user.click(screen.getByTestId("stage-back"));
    expect(stageTitle()).toHaveTextContent("The user's message");
  });

  it("has no main button on the review of the last case", async () => {
    const { user } = await open(job({ annotations: allAnswered(3) }));
    await user.click(screen.getByTestId("case-next"));
    await user.click(screen.getByTestId("case-next"));
    expectCase(3);
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    expect(screen.queryByTestId("primary-action")).not.toBeInTheDocument();
    expect(screen.getByText("This is the last case")).toBeInTheDocument();
  });

  it("answers with a number key and continues with Enter", async () => {
    const { user } = await open();
    await user.keyboard("2");
    expect(
      within(screen.getByRole("radiogroup", { name: SYM })).getByRole("radio", {
        name: "No",
      }),
    ).toBeChecked();
    await user.keyboard("1");
    expect(
      within(screen.getByRole("radiogroup", { name: URG })).getByRole("radio", {
        name: "Urgent",
      }),
    ).toBeChecked();
    await user.keyboard("{Enter}");
    expect(stageTitle()).toHaveTextContent("The summary");
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0)).toEqual({
      item_id: "ticket-1",
      annotations: [
        { evaluator_id: "sym", value: { value: false } },
        { evaluator_id: "urg", value: { value: true } },
      ],
    });
  });

  it("clears an answer when the picked one is tapped again", async () => {
    const { user } = await open(job({ annotations: [saved(1, "urg", true)] }));
    const urgent = () =>
      within(screen.getByRole("radiogroup", { name: URG })).getByRole("radio", {
        name: "Urgent",
      });
    expect(urgent()).toBeChecked();
    await user.click(urgent());
    expect(urgent()).not.toBeChecked();
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual([{ evaluator_id: "urg", value: null }]);
  });
});

describe("what the ticket shows for the open stage", () => {
  it("moves Reviewing now from the conversation to Response 1 to Response 2", async () => {
    const { user } = await open();
    const tags = () => screen.getAllByTestId("reviewing-now");
    // The user's message: the tag sits on the conversation.
    await screen.findByTestId("reviewing-now");
    expect(tags()).toHaveLength(1);
    expect(
      within(screen.getByTestId("ticket-conversation-label")).getByTestId(
        "reviewing-now",
      ),
    ).toBeInTheDocument();

    await goToStage(user, "Response 1");
    expect(tags()).toHaveLength(1);
    const responses = () => screen.getAllByTestId("ticket-response");
    expect(responses()[0]).toHaveAttribute("data-reviewing", "true");
    expect(within(responses()[0]).getByTestId("reviewing-now")).toBeInTheDocument();
    expect(responses()[0]).toHaveTextContent("Rest well in case 1");
    expect(responses()[1]).not.toHaveAttribute("data-reviewing");

    await goToStage(user, "Response 2");
    expect(tags()).toHaveLength(1);
    expect(responses()[1]).toHaveAttribute("data-reviewing", "true");
    expect(within(responses()[1]).getByTestId("reviewing-now")).toBeInTheDocument();
    expect(responses()[1]).toHaveTextContent("Drink warm water in case 1");
    expect(responses()[0]).not.toHaveAttribute("data-reviewing");

    // The comparison is about the two together.
    await goToStage(user, "Compare the responses");
    expect(tags()).toHaveLength(1);
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute(
      "data-reviewing",
      "true",
    );
  });

  it("shows the summary above its questions on the summary stage only", async () => {
    const { user } = await open();
    expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
    await goToStage(user, "The summary");
    const card = screen.getByTestId("summary-card");
    expect(card).toHaveTextContent("Summarized query");
    expect(card).toHaveTextContent("Summary of case 1");
    expect(
      within(screen.getByTestId("stage-body")).getByRole("radiogroup", { name: SUM }),
    ).toBeInTheDocument();
    await goToStage(user, "Response 1");
    expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
  });

  it("shows no summary card for a ticket that carries no summary", async () => {
    const bare = ticket(1);
    bare.payload.transcript = bare.payload.transcript.filter(
      (t) => !("label" in t) || !t.label.startsWith("Summarized"),
    );
    const { user } = await open(job({ items: [bare, ticket(2)] }));
    await goToStage(user, "The summary");
    expect(stageTitle()).toHaveTextContent("The summary");
    expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
  });

  it("uses the compact head, with the timeline and tabs behind Case details", async () => {
    const { user } = await open();
    expect(screen.getByTestId("ticket-title")).toHaveTextContent("Question of case 1");
    expect(screen.queryByTestId("case-details")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("case-details-toggle"));
    expect(
      within(screen.getByTestId("case-details")).getByRole("tab", {
        name: /Full chat summary/,
      }),
    ).toBeInTheDocument();
    // The switch for one review belongs to the questions panel, not the ticket.
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
  });
});

describe("Use one review for both", () => {
  it("is offered on the stages about the responses only", async () => {
    const { user } = await open();
    expect(screen.queryByTestId("merge-row")).not.toBeInTheDocument();
    await goToStage(user, "Response 1");
    const sw = screen.getByRole("switch", { name: "Use one review for both" });
    expect(sw).not.toBeChecked();
    await goToStage(user, "Response 2");
    expect(screen.getByTestId("merge-switch")).not.toBeChecked();
    await goToStage(user, "Compare the responses");
    expect(screen.queryByTestId("merge-row")).not.toBeInTheDocument();
  });

  it("merges the response stages into one and keeps the reader on the responses", async () => {
    const { user } = await open();
    await goToStage(user, "Response 2");
    await user.click(screen.getByTestId("merge-switch"));
    // Response 1, Response 2 and the comparison become one stage.
    expect(tabCount()).toBe(3);
    expect(stageTitle()).toHaveTextContent("Both responses");
    expect(screen.getByTestId("stage-tab-2")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("merge-switch")).toBeChecked();
    expect(screen.getByTestId("merge-row")).toHaveTextContent(
      "One review applies to both. The same answers are saved for both",
    );
    expect(screen.queryByTestId("shared-note")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute(
      "data-reviewing",
      "true",
    );

    // One answer is saved for both, with the note on the comparison.
    await user.click(screen.getByRole("radio", { name: "Sendable" }));
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual(
      expect.arrayContaining([
        { evaluator_id: "r1", value: { value: true } },
        { evaluator_id: "r2", value: { value: true } },
        {
          evaluator_id: "cmp",
          value: { value: true, reasoning: "Very similar responses, rated once" },
        },
      ]),
    );
  });

  it("splits the stages again when it is turned off, still on the responses", async () => {
    const { user } = await open();
    await goToStage(user, "Response 1");
    await user.click(screen.getByTestId("merge-switch"));
    expect(tabCount()).toBe(3);
    await user.click(screen.getByTestId("merge-switch"));
    expect(tabCount()).toBe(5);
    expect(stageTitle()).toHaveTextContent("Response 1");
    expect(screen.getByTestId("merge-switch")).not.toBeChecked();
    expect(screen.getByTestId("merge-row")).toHaveTextContent(
      "Turn this on if the two responses say the same thing",
    );
    expect(screen.getAllByTestId("ticket-response")[0]).toHaveAttribute(
      "data-reviewing",
      "true",
    );
  });

  it("is not offered when the two responses are exactly the same, and says why there is one stage", async () => {
    const same = ticket(1);
    same.payload.transcript = same.payload.transcript.map((t) =>
      "label" in t && t.label.startsWith("Response") ? { ...t, content: "Same words" } : t,
    );
    const { user } = await open(job({ items: [same, ticket(2)] }));
    await goToStage(user, "The response");
    expect(stageTitle()).toHaveTextContent("The response");
    expect(screen.getByTestId("shared-note")).toHaveTextContent(
      "Both responses are exactly the same, so you answer once",
    );
    expect(screen.queryByTestId("merge-row")).not.toBeInTheDocument();
  });
});

describe("the save status in the top bar", () => {
  it("says the answers save as you go, then that they are saved", async () => {
    const { user } = await open();
    expect(saveLine()).toHaveTextContent("Saves as you go");
    await answer(user, URG, "Urgent");
    await waitFor(() => expect(saveLine()).toHaveAttribute("data-status", "saved"), {
      timeout: 3000,
    });
    expect(saveLine()).toHaveTextContent(/^Saved$/);
    expect(posts()).toHaveLength(1);
  });

  it("says a save failed and saves again from Try again", async () => {
    saveStatusCode = 500;
    const { user } = await open();
    await answer(user, URG, "Urgent");
    await waitFor(() => expect(saveLine()).toHaveAttribute("data-status", "error"), {
      timeout: 3000,
    });
    expect(saveLine()).toHaveTextContent("Not saved.");
    const failed = posts().length;
    // The same edit is not sent again on its own.
    await new Promise((r) => setTimeout(r, 900));
    expect(posts()).toHaveLength(failed);

    saveStatusCode = 200;
    await user.click(within(saveLine()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(saveLine()).toHaveAttribute("data-status", "saved"), {
      timeout: 3000,
    });
    expect(posts()).toHaveLength(failed + 1);
    expect(lastBody()).toEqual({
      item_id: "ticket-1",
      annotations: [{ evaluator_id: "urg", value: { value: true } }],
    });
    expect(within(saveLine()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says a reason is needed when an answer is saved without the words it needs", async () => {
    const { user } = await open();
    await answer(user, SYM, "Yes");
    await waitFor(() => expect(saveLine()).toHaveAttribute("data-status", "reason"), {
      timeout: 3000,
    });
    expect(saveLine()).toHaveTextContent("Saved. A reason is needed");
    expect(bodyOf(0).annotations).toEqual([
      { evaluator_id: "sym", value: { value: true } },
    ]);
    // Another case owes nothing, so the line there is plain again.
    await user.click(screen.getByTestId("case-next"));
    expectCase(2);
    expect(saveLine()).not.toHaveAttribute("data-status", "reason");
    // Back on the case, writing the words settles it.
    await user.click(screen.getByTestId("case-prev"));
    await user.type(
      screen.getByLabelText("Which symptoms or concerns were reported?"),
      "fever",
    );
    await waitFor(
      () => {
        expect(saveLine()).toHaveAttribute("data-status", "saved");
        expect(lastBody().annotations).toEqual([
          { evaluator_id: "sym", value: { value: true, reasoning: "fever" } },
        ]);
      },
      { timeout: 4000 },
    );
  });
});

describe("the comment and the flag at the bottom of a stage", () => {
  it("are offered on every stage and on the review", async () => {
    const { user } = await open();
    for (const title of STAGE_TITLES) {
      await goToStage(user, title);
      const extras = screen.getByTestId("stage-extras");
      expect(within(extras).getByTestId("case-comment-link")).toHaveTextContent(
        "Add a comment about this case",
      );
      expect(within(extras).getByTestId("cannot-rate-link")).toBeInTheDocument();
    }
    await user.click(primary());
    expect(
      within(screen.getByTestId("review-view")).getByTestId("case-comment-link"),
    ).toBeInTheDocument();
  });

  it("sends the comment with the save, on the case's own entry", async () => {
    const { user } = await open();
    await goToStage(user, "The summary");
    await user.click(screen.getByTestId("case-comment-link"));
    await user.type(screen.getByLabelText("Comments (optional)"), "Odd case");
    await answer(user, SUM, "Accurate");
    await waitFor(
      () =>
        expect(lastBody()).toEqual({
          item_id: "ticket-1",
          annotations: [
            { evaluator_id: "sum", value: { value: true } },
            { evaluator_id: null, value: { comment: "Odd case" } },
          ],
        }),
      { timeout: 4000 },
    );
    // The comment is the case's, so it is still there on another stage.
    await goToStage(user, "Response 1");
    expect(screen.getByLabelText("Comments (optional)")).toHaveValue("Odd case");
  });

  it("sends the flag and its reason with the save, beside the comment", async () => {
    const { user } = await open();
    await goToStage(user, "Response 1");
    await user.click(screen.getByTestId("case-comment-link"));
    await user.type(screen.getByLabelText("Comments (optional)"), "note");
    await user.click(screen.getByTestId("cannot-rate-link"));
    expect(screen.getByTestId("flagged-note")).toHaveTextContent(
      "This ticket is flagged. The questions are optional while flagged",
    );
    await user.type(screen.getByLabelText("Reason (required)"), "Wrong chat");
    await waitFor(
      () =>
        expect(lastBody()).toEqual({
          item_id: "ticket-1",
          annotations: [
            {
              evaluator_id: null,
              value: {
                comment: "note",
                cannot_rate: true,
                cannot_rate_reason: "Wrong chat",
              },
            },
          ],
        }),
      { timeout: 4000 },
    );
    // A flagged case counts as done, and its review says the questions are optional.
    await waitFor(() => expect(position()).toHaveTextContent("Case 1 of 3 · 1 done"));
    await goToStage(user, "Compare the responses");
    await user.click(primary());
    expect(screen.getByTestId("review-view")).toHaveTextContent(
      "This ticket is flagged, so its questions are optional",
    );
  });

  it("leaves the comment link out when the job has comments turned off", async () => {
    await open(
      job({
        job: {
          uuid: "job-1",
          status: "pending",
          created_at: "2024-01-01",
          completed_at: null,
          is_public: false,
          view_token: null,
          comments_enabled: false,
        },
      }),
    );
    expect(screen.queryByTestId("case-comment-link")).not.toBeInTheDocument();
    expect(screen.getByTestId("cannot-rate-link")).toBeInTheDocument();
  });
});

describe("the reasons to tap on a clinical accuracy answer", () => {
  it("are not asked for on the best answer", async () => {
    const { user } = await open();
    await goToStage(user, "Response 1");
    await answer(user, R1, "Sendable");
    expect(screen.queryByRole("button", { name: "Inaccurate" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("More detail")).not.toBeInTheDocument();
  });

  it("are saved in that answer's comment as a Reasons line, with the detail after it", async () => {
    const { user } = await open();
    await goToStage(user, "Response 1");
    await answer(user, R1, "Not sendable");
    expect(
      screen.getByText("What is wrong with it? Pick all that apply"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Other" }));
    await user.click(screen.getByRole("button", { name: "Inaccurate" }));
    expect(screen.getByRole("button", { name: "Inaccurate" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Missing escalation" }),
    ).toHaveAttribute("aria-pressed", "false");
    // The reasons are written in the rubric's order, whatever order they were tapped in.
    await waitFor(
      () =>
        expect(lastBody()).toEqual({
          item_id: "ticket-1",
          annotations: [
            {
              evaluator_id: "r1",
              value: { value: false, reasoning: "Reasons: Inaccurate; Other" },
            },
          ],
        }),
      { timeout: 4000 },
    );
    await user.type(screen.getByLabelText("More detail"), "Wrong dose");
    await waitFor(
      () =>
        expect(lastBody().annotations).toEqual([
          {
            evaluator_id: "r1",
            value: {
              value: false,
              reasoning: "Reasons: Inaccurate; Other\nWrong dose",
            },
          },
        ]),
      { timeout: 4000 },
    );
  });

  it("are read back from a saved comment", async () => {
    const { user } = await open(
      job({
        annotations: [
          {
            item_id: "ticket-1",
            evaluator_id: "r1",
            value: {
              value: false,
              reasoning: "Reasons: Missing escalation\nNo referral",
            },
          },
        ],
      }),
    );
    await goToStage(user, "Response 1");
    expect(
      screen.getByRole("button", { name: "Missing escalation" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("More detail")).toHaveValue("No referral");
    expect(posts()).toHaveLength(0);
  });
});

describe("the first-visit card", () => {
  const card = () => screen.queryByRole("dialog", { name: "Weekly review" });

  it("opens on a first visit with the job's title, and Begin closes it for good", async () => {
    window.localStorage.removeItem(SEEN_KEY);
    const { user, rerender, unmount } = await open();
    expect(card()).toBeInTheDocument();
    expect(
      within(card() as HTMLElement).getByRole("heading", { name: "Weekly review" }),
    ).toBeInTheDocument();
    expect(card()).toHaveTextContent(
      "3 cases, one at a time, each in a few short steps",
    );
    // The page's own keys are off while the card is up.
    await user.keyboard("/");
    expect(drawer()).not.toBeInTheDocument();

    await user.click(
      within(card() as HTMLElement).getByRole("button", { name: "Begin" }),
    );
    expect(card()).not.toBeInTheDocument();
    expect(window.localStorage.getItem(SEEN_KEY)).toBe("completed");
    // There is no walkthrough on a ticket review.
    expect(runTour).not.toHaveBeenCalled();

    // Drawing the page again does not bring it back.
    rerender(<AnnotationJobView token="tok" mode="public" />);
    expect(card()).not.toBeInTheDocument();
    // Nor does opening the job afresh.
    unmount();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(card()).not.toBeInTheDocument();
    expect(runTour).not.toHaveBeenCalled();
  });

  it("reads Continue reviewing when a case is already done", async () => {
    window.localStorage.removeItem(SEEN_KEY);
    const { user } = await open(job({ annotations: allAnswered(1) }));
    const begin = within(card() as HTMLElement).getByRole("button", {
      name: "Continue reviewing",
    });
    expect(
      within(card() as HTMLElement).queryByRole("button", { name: "Begin" }),
    ).not.toBeInTheDocument();
    await user.click(begin);
    expect(card()).not.toBeInTheDocument();
    expect(runTour).not.toHaveBeenCalled();
  });

  it("does not open on a job already seen, and Help brings it back", async () => {
    const { user } = await open();
    expect(card()).not.toBeInTheDocument();
    await user.click(screen.getByTestId("help-menu-button"));
    await user.click(screen.getByRole("menuitem", { name: "How this works" }));
    expect(card()).toBeInTheDocument();
    await user.click(
      within(card() as HTMLElement).getByRole("button", { name: "Begin" }),
    );
    expect(card()).not.toBeInTheDocument();
    expect(runTour).not.toHaveBeenCalled();
  });
});

describe("the Settings menu", () => {
  it("changes the density the ticket is drawn in, and remembers it", async () => {
    const { user } = await open();
    expect(screen.getByTestId("ticket-pane")).toHaveAttribute(
      "data-density",
      "comfortable",
    );
    await user.click(screen.getByTestId("settings-menu-button"));
    expect(screen.getByRole("button", { name: "Comfortable" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Compact" }));
    expect(screen.getByTestId("ticket-pane")).toHaveAttribute(
      "data-density",
      "compact",
    );
    expect(screen.getByRole("button", { name: "Compact" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(window.localStorage.getItem(DENSITY_KEY)).toBe("compact");
  });
});

describe("the reviewer's own view of the same job", () => {
  it("shows none of the review layout", async () => {
    window.localStorage.removeItem(SEEN_KEY);
    const { user } = await open(
      job({ read_only: true, annotations: allAnswered(1) }),
      "public-readonly",
    );
    expect(screen.queryByTestId("review-topbar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("question-stages")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-reading")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-questions")).not.toBeInTheDocument();
    expect(screen.queryByTestId("review-view")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stage-tab-0")).not.toBeInTheDocument();
    expect(screen.queryByTestId("primary-action")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reviewing-now")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-conversation-label")).not.toBeInTheDocument();
    expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("merge-switch")).not.toBeInTheDocument();
    expect(screen.queryByTestId("case-comment-link")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate-link")).not.toBeInTheDocument();
    expect(screen.queryByTestId("save-status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("help-menu-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("settings-menu-button")).not.toBeInTheDocument();
    // No first-visit card either, and the slash key opens no drawer.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.keyboard("/");
    expect(drawer()).not.toBeInTheDocument();
    // Every question is drawn at once, as the cards the reviewer always had.
    expect(screen.getByText(SYM)).toBeInTheDocument();
    expect(screen.getByText(CMP)).toBeInTheDocument();
    expectCase(1);
  });

  it("keeps the ticket switcher in the band, which still changes the case", async () => {
    const { user } = await open(job({ read_only: true }), "public-readonly");
    const band = screen.getByTestId("ticket-band");
    expect(within(band).getByText("Ticket 1 of 3")).toBeInTheDocument();
    expect(screen.queryByTestId("case-details-toggle")).not.toBeInTheDocument();
    await user.click(within(band).getByRole("button", { name: "Next ticket" }));
    await waitFor(() => expectCase(2));
    await user.click(
      within(screen.getByTestId("ticket-band")).getByRole("button", {
        name: "Previous ticket",
      }),
    );
    await waitFor(() => expectCase(1));
  });
});

describe("jobs the review layout is not for, or only partly", () => {
  /** A ticket with messages only: no summary and no candidate responses. */
  const bareTicket = (n: number) => {
    const t = ticket(n);
    t.payload.transcript = t.payload.transcript.filter((turn) => turn.kind === "message");
    return t;
  };
  const plainItem = (n: number) => ({
    id: n,
    uuid: `item-${n}`,
    task_id: "task-1",
    payload: { name: `Item ${n}`, chat_history: [], agent_response: `reply ${n}` },
    created_at: "2024-01-01",
    deleted_at: null,
  });

  it("keeps the whole name of a ticket job whose tickets carry no rubric parts", async () => {
    window.localStorage.removeItem(SEEN_KEY);
    const { user } = await open(job({ items: [bareTicket(1), bareTicket(2)] }));
    const card = screen.getByRole("dialog", { name: "Weekly review (ticket view v2)" });
    expect(card).toHaveTextContent("2 cases, one at a time, each in a few short steps");
    await user.click(within(card).getByRole("button", { name: "Begin" }));
    expect(
      within(screen.getByTestId("review-topbar")).getByRole("heading", {
        level: 1,
        name: "Weekly review (ticket view v2)",
      }),
    ).toBeInTheDocument();
    // No summary and no responses: no card for the one, no switch for the others.
    await goToStage(user, "The summary");
    expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
    await goToStage(user, "Response 1");
    expect(screen.queryByTestId("merge-row")).not.toBeInTheDocument();
    expect(runTour).not.toHaveBeenCalled();
  });

  it("puts questions with no known heading in one stage called Questions", async () => {
    const { user } = await open(
      job({
        evaluators: [
          ev("a", "Tone", "Kind", "Harsh"),
          ev("b", "Length", "Short", "Long"),
        ],
      }),
    );
    expect(tabCount()).toBe(1);
    expect(stageTitle()).toHaveTextContent("Questions");
    expect(screen.getByRole("radiogroup", { name: "Tone" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Length" })).toBeInTheDocument();
    await user.click(primary());
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
  });

  it("draws no review layout for a job with nothing in it", async () => {
    serve(job({ items: [] }));
    render(<AnnotationJobView token="tok" mode="public" />);
    expect(await screen.findByText("No cases in this job.")).toBeInTheDocument();
    expect(screen.queryByTestId("review-topbar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("question-stages")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("leaves a job that holds no tickets with its own header, intro and walkthrough", async () => {
    window.localStorage.removeItem(SEEN_KEY);
    serve(
      job({
        task: { uuid: "task-1", name: "Plain job", type: "llm" },
        evaluators: [ev("a", "Tone", "Kind", "Harsh")],
        items: [plainItem(1), plainItem(2)],
      }),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    const begin = await screen.findByRole("button", { name: "Begin" });
    expect(screen.queryByTestId("review-topbar")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Plain job" })).toBeInTheDocument();
    // The slash key belongs to the ticket review only.
    await user.click(begin);
    expect(runTour).toHaveBeenCalledTimes(1);
    await user.keyboard("/");
    expect(drawer()).not.toBeInTheDocument();
    expect(screen.queryByTestId("question-stages")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "How this works" })).toBeInTheDocument();
    expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
  });
});
