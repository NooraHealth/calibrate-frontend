import { render, screen, setupUser, waitFor } from "@/test-utils";
import { toast } from "sonner";
import { AnnotationJobView } from "../AnnotationJobView";

jest.mock("sonner", () => ({ toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }) }));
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

const flagged = (n: number) => ({
  item_id: `ticket-${n}`,
  evaluator_id: null,
  value: { comment: "", cannot_rate: true, cannot_rate_reason: "Wrong chat" },
});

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

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem(
    "calibrate:onboarding:v1:labelling-job:job-1",
    "skipped",
  );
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

const fills = () =>
  screen.getAllByTestId("band-fill").map((el) => (el as HTMLElement).style.width);

describe("the progress band on a ticket job", () => {
  it("replaces the green Cases done bar with the brand band", async () => {
    serve(job());
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.getAllByRole("progressbar", { name: "Cases done" })).toHaveLength(1);
    expect(screen.getAllByTestId("band-segment")).toHaveLength(4);
    expect(fills()).toEqual(["0%", "0%", "0%", "0%"]);
  });

  it("fills as a case is finished and thanks the labeller at halfway", async () => {
    serve(job());
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    await user.click(screen.getByRole("checkbox", { name: FLAG_LABEL }));
    await user.type(screen.getByLabelText(REASON), "The chat is empty");
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(JSON.stringify((toast as unknown as jest.Mock).mock.calls[0][0])).toContain("Halfway there");
    expect((toast as unknown as jest.Mock).mock.calls[0][1]).toEqual({ position: "bottom-center" });
    expect(fills()).toEqual(["100%", "100%", "0%", "0%"]);
    window.localStorage.removeItem("calibrate:labelling-draft:job-1");
  });

  it("shows no toast when a job opens with cases already finished", async () => {
    serve(job({ annotations: [flagged(1)] }));
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(fills()).toEqual(["100%", "100%", "0%", "0%"]);
    expect(toast).not.toHaveBeenCalled();
  });

  it("shows neither the band nor a toast to a reviewer", async () => {
    serve(job({ annotations: [flagged(1)] }));
    render(<AnnotationJobView token="tok" mode="public-readonly" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByTestId("band-segment")).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("a job that is not made of tickets", () => {
  it("keeps the green Cases done bar and has no band", async () => {
    serve(job({ task: { uuid: "task-1", name: "Plain", type: "llm" }, items: [plainItem] }));
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Urgency");
    expect(screen.getByRole("progressbar", { name: "Cases done" })).toBeInTheDocument();
    expect(screen.queryByTestId("band-segment")).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });
});
