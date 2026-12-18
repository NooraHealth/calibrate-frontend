import { render, screen, setupUser, waitFor } from "@/test-utils";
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
// The switch itself is drawn by the ticket pane; a stand-in keeps these tests
// about what the page does with it.
jest.mock("../item-panes/TicketItemPane", () => ({
  TicketItemPane: ({
    similar,
  }: {
    similar?: { on: boolean; onChange: (on: boolean) => void };
  }) => (
    <div data-testid="ticket-pane">
      {similar && (
        <input
          type="checkbox"
          aria-label="similar switch"
          checked={similar.on}
          onChange={(e) => similar.onChange(e.target.checked)}
        />
      )}
    </div>
  ),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

const NOTE = "Very similar responses, rated once";
const ev = (uuid: string, name: string, extra: Record<string, unknown> = {}) => ({
  uuid,
  name,
  description: null,
  evaluator_type: "custom",
  output_type: "binary" as const,
  ...extra,
});
const rubric = [
  ev("r1", "Response 1 – Clinical accuracy"),
  ev("r2", "Response 2 – Clinical accuracy"),
  ev("cmp", "Clinical preference between responses", {
    output_config: {
      scale: [
        { value: true, name: "Exact same response", description: "" },
        { value: false, name: "Different", description: "" },
      ],
    },
  }),
];
const note = (label: string, content: string) => ({
  role: "note",
  label,
  kind: "note",
  content,
  at_ist: "2026-11-16 19:02:00",
  ts: Date.UTC(2026, 10, 16, 13, 32, 0),
});
const ticket = (notes: ReturnType<typeof note>[]) => ({
  id: 1,
  uuid: "ticket-1",
  task_id: "task-1",
  payload: {
    name: "t-1",
    transcript: [
      {
        role: "user",
        label: "User",
        kind: "message",
        content: "Is my baby ok",
        at_ist: "2026-11-16 19:01:00",
        ts: Date.UTC(2026, 10, 16, 13, 31, 0),
      },
      ...notes,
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
const different = ticket([note("Response 1", "Rest"), note("Response 2", "Drink water")]);

const json = (body: unknown) =>
  ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const job = (item: unknown, annotations: unknown[] = []) => ({
  job: { uuid: "job-1", status: "pending", created_at: "2024-01-01", completed_at: null, is_public: false, view_token: null },
  annotator: { uuid: "ann-1", name: "Alice" },
  task: { uuid: "task-1", name: "Tickets", type: "conversation" },
  evaluators: rubric,
  items: [item],
  annotations,
  read_only: false,
});

let fetchMock: jest.Mock;
const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const bodyOf = (n: number) => JSON.parse((posts()[n][1] as RequestInit).body as string);
const SWITCH = { name: "similar switch" };
const INFO = /One review applies to both/;

const open = async (item: unknown = different, annotations: unknown[] = [], mode: "public" | "public-readonly" = "public") => {
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    Promise.resolve(init?.method === "POST" ? json({ saved: [], count: 1, status: "pending" }) : json(job(item, annotations))),
  );
  const user = setupUser();
  render(<AnnotationJobView token="tok" mode={mode} />);
  await screen.findByTestId("ticket-pane");
  return user;
};
const saved = (evaluator_id: string, value: unknown, reasoning?: string) => ({
  item_id: "ticket-1",
  evaluator_id,
  value: reasoning ? { value, reasoning } : { value },
});

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.setItem("calibrate:onboarding:v1:labelling-job:job-1", "skipped");
  window.localStorage.removeItem("calibrate:labelling-draft:job-1");
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("the similar switch is offered", () => {
  it("for two different responses, off at first", async () => {
    await open();
    expect(screen.getByRole("checkbox", SWITCH)).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Response 2/ })).toBeInTheDocument();
    expect(screen.queryByText(INFO)).not.toBeInTheDocument();
  });

  it("not for identical responses", async () => {
    await open(ticket([note("Response 1", "Same"), note("Response 2", "Same")]));
    expect(screen.queryByRole("checkbox", SWITCH)).not.toBeInTheDocument();
    expect(screen.getByText(/exactly the same, so you answer once/)).toBeInTheDocument();
  });

  it("not when a response is missing", async () => {
    await open(ticket([note("Response 1", "Only one")]));
    expect(screen.queryByRole("checkbox", SWITCH)).not.toBeInTheDocument();
  });

  it("not in a read-only view", async () => {
    await open(different, [], "public-readonly");
    expect(screen.queryByRole("checkbox", SWITCH)).not.toBeInTheDocument();
  });
});

describe("a rubric with no same-response choice", () => {
  const original = rubric[2];
  afterEach(() => {
    rubric[2] = original;
  });

  it("saves its Equivalent choice with the note on the comparison", async () => {
    rubric[2] = ev("cmp", "Clinical preference between responses", {
      output_type: "rating",
      output_config: {
        scale: [
          { value: 0, name: "Neither", description: "" },
          { value: 1, name: "Response 1", description: "" },
          { value: 2, name: "Response 2", description: "" },
          { value: 3, name: "Equivalent", description: "" },
        ],
      },
    });
    const user = await open();
    await user.click(screen.getByRole("checkbox", SWITCH));
    await user.click(screen.getByRole("radio", { name: "Correct" }));
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual(
      expect.arrayContaining([
        { evaluator_id: "r2", value: { value: true } },
        { evaluator_id: "cmp", value: { value: 3, reasoning: NOTE } },
      ]),
    );
  });
});

describe("turning it on", () => {
  it("asks once, and saves Response 1 answers for Response 2 with the note on the comparison", async () => {
    const user = await open();
    await user.click(screen.getByRole("checkbox", SWITCH));
    expect(screen.getByRole("checkbox", SWITCH)).toBeChecked();
    expect(screen.getByText(INFO)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Response 2/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Compare the responses/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Correct" }));
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual(
      expect.arrayContaining([
        { evaluator_id: "r1", value: { value: true } },
        { evaluator_id: "r2", value: { value: true } },
        { evaluator_id: "cmp", value: { value: true, reasoning: NOTE } },
      ]),
    );
  });

  it("copies the answers already given, without asking, when Response 2 is empty", async () => {
    const user = await open(different, [saved("r1", true)]);
    await user.click(screen.getByRole("checkbox", SWITCH));
    expect(screen.queryByText("Use one set of answers?")).not.toBeInTheDocument();
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual(
      expect.arrayContaining([
        { evaluator_id: "r2", value: { value: true } },
        { evaluator_id: "cmp", value: { value: true, reasoning: NOTE } },
      ]),
    );
  });

  it("asks first when Response 2 already holds a different answer, and leaves it on Cancel", async () => {
    const user = await open(different, [saved("r1", true), saved("r2", false)]);
    await user.click(screen.getByRole("checkbox", SWITCH));
    expect(screen.getByText("Use one set of answers?")).toBeInTheDocument();
    expect(
      screen.getByText("Your answers for Response 2 and the comparison will be replaced by your answers for Response 1"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Use one set of answers?")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", SWITCH)).not.toBeChecked();
    expect(screen.getAllByRole("button", { name: /Response 2/ })).not.toHaveLength(0);
    expect(posts()).toHaveLength(0);
  });

  it("replaces the answers on Replace", async () => {
    const user = await open(different, [saved("r1", true), saved("r2", false)]);
    await user.click(screen.getByRole("checkbox", SWITCH));
    await user.click(screen.getByRole("button", { name: "Replace" }));
    expect(screen.getByRole("checkbox", SWITCH)).toBeChecked();
    expect(screen.getByText(INFO)).toBeInTheDocument();
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    expect(bodyOf(0).annotations).toEqual(
      expect.arrayContaining([{ evaluator_id: "r2", value: { value: true } }]),
    );
  });
});

describe("turning it off", () => {
  it("brings the questions back, clears the comparison note and keeps Response 2", async () => {
    const user = await open();
    await user.click(screen.getByRole("checkbox", SWITCH));
    await user.click(screen.getByRole("radio", { name: "Correct" }));
    await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
    await user.click(screen.getByRole("checkbox", SWITCH));
    expect(screen.queryByText(INFO)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Response 2/ })).not.toHaveLength(0);
    await waitFor(() => expect(posts()).toHaveLength(2), { timeout: 3000 });
    const sent = bodyOf(1).annotations;
    expect(sent).toEqual(expect.arrayContaining([{ evaluator_id: "cmp", value: null }]));
    expect(sent).not.toEqual(expect.arrayContaining([{ evaluator_id: "r2", value: null }]));
  });
});

describe("a reload", () => {
  it("restores the switch from the note saved on the comparison", async () => {
    const user = await open(different, [saved("r1", true), saved("r2", true), saved("cmp", true, NOTE)]);
    expect(screen.getByRole("checkbox", SWITCH)).toBeChecked();
    // Every question is answered, so the case opens on its review: one stage stands for both responses.
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Response 2/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Compare the responses/ })).not.toBeInTheDocument();
    expect(screen.getByTestId("stage-tab-0")).toHaveAccessibleName("Both responses, 1 of 1 answered");
    // The stage about the responses says so, with the switch on.
    await user.click(screen.getByTestId("stage-tab-0"));
    expect(screen.getByText(INFO)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Use one review for both" })).toBeChecked();
  });
});
