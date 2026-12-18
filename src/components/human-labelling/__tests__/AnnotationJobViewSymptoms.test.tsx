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

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

const BOX = "Which symptoms or concerns were reported?";

const evaluator = {
  uuid: "ev-sym",
  name: "Symptoms or concerns reported by the user",
  description: "Did the user report any symptoms or health concerns?",
  evaluator_type: "custom",
  output_type: "binary" as const,
  output_config: {
    scale: [
      { value: false, name: "No", description: "No symptom or health concern was reported." },
      { value: true, name: "Yes", description: "Symptoms or concerns were reported." },
    ],
  },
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
  fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem("calibrate:onboarding:v1:labelling-job:job-1", "skipped");
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? jsonResponse({ saved: [], count: 1, status: "pending" })
        : jsonResponse(job()),
    ),
  );
});
afterEach(() => window.localStorage.removeItem("calibrate:labelling-draft:job-1"));

async function open() {
  const user = setupUser();
  render(<AnnotationJobView token="tok" mode="public" />);
  await screen.findByTestId("ticket-pane");
  return user;
}

describe("the symptoms question on a ticket job", () => {
  it("has no box before an answer and none on No", async () => {
    const user = await open();
    expect(screen.queryByLabelText(BOX)).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /^No/ }));
    expect(screen.queryByLabelText(BOX)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a reason" })).not.toBeInTheDocument();
  });

  it("asks which symptoms on Yes and says so when the box is empty", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: /^Yes/ }));
    expect(screen.getByLabelText(BOX)).toHaveAttribute(
      "placeholder",
      "e.g. fever, bleeding, baby not feeding",
    );
    await waitFor(() =>
      expect(screen.getByText("Write the symptoms before you save")).toBeInTheDocument(),
    );
  });

  it("saves the symptoms as the comment of the answer", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: /^Yes/ }));
    await user.type(screen.getByLabelText(BOX), "fever, baby not feeding");
    await waitFor(
      () =>
        expect(
          posts().some(([, init]) => String((init as RequestInit).body).includes("fever, baby not feeding")),
        ).toBe(true),
      { timeout: 4000 },
    );
    await waitFor(() =>
      expect(screen.queryByText("Write the symptoms before you save")).not.toBeInTheDocument(),
    );
  });

  it("clears the symptoms when the answer is changed to No", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: /^Yes/ }));
    await user.type(screen.getByLabelText(BOX), "fever");
    await user.click(screen.getByRole("radio", { name: /^No/ }));
    expect(screen.queryByLabelText(BOX)).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /^Yes/ }));
    expect(screen.getByLabelText(BOX)).toHaveValue("");
  });
});
