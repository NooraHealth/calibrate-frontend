import { render, screen, setupUser, waitFor, within } from "@/test-utils";
import {
  AnnotationJobView,
  jobStatusLabel,
  jobStatusPillClass,
  type AnnotationJobMeta,
} from "../AnnotationJobView";
import { ITEM_PARAM, readUrlParam } from "../valueFilterUrl";
import { isTourActive, runTour } from "../../../lib/onboarding/engine";
import { act } from "@/test-utils";
import { TICKET_HELP } from "@/lib/ticketHelp";
import { NOORA_DISPLAY } from "../noora";

function setSearch(search: string) {
  window.history.replaceState(null, "", `/annotate-job/tok${search}`);
}

// jsdom doesn't implement scrollIntoView; the shared conversation renderer
// (TestDetailView, used by LlmItemPane) calls it to keep the latest message
// in view.
beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

jest.mock("../../../lib/onboarding/engine", () => ({
  runTour: jest.fn(),
  stopTour: jest.fn(),
  isTourActive: jest.fn(() => false),
}));

const TOUR_SEEN_KEY = "calibrate:onboarding:v1:labelling-job:job-1";
// Only the tests about the intro start without having seen it.
beforeEach(() => {
  window.localStorage.setItem(TOUR_SEEN_KEY, "skipped");
});

const confettiMock = jest.fn();
jest.mock("canvas-confetti", () => ({
  __esModule: true,
  default: (...args: unknown[]) => confettiMock(...args),
}));

jest.mock("../../../lib/api", () => ({
  getBackendUrl: () => "https://backend.example.com",
}));

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

const evaluators = [
  {
    uuid: "ev-1",
    name: "Correctness",
    description: "Is the answer right",
    evaluator_type: "custom",
    output_type: "binary" as const,
  },
  {
    uuid: "ev-2",
    name: "Quality",
    description: "How good",
    evaluator_type: "custom",
    output_type: "rating" as const,
    scale_min: 1,
    scale_max: 5,
  },
];

const evaluatorsWithReasoning = (mode: "optional" | "required" | "hidden") =>
  evaluators.map((ev) => ({ ...ev, reasoning_mode: mode }));

const items = [
  {
    id: 1,
    uuid: "item-1",
    task_id: "task-1",
    payload: { name: "Item One", chat_history: [], agent_response: "hi" },
    created_at: "2024-01-01",
    deleted_at: null,
  },
  {
    id: 2,
    uuid: "item-2",
    task_id: "task-1",
    payload: { name: "Item Two", chat_history: [], agent_response: "bye" },
    created_at: "2024-01-02",
    deleted_at: null,
  },
];

function jobResponse(overrides: Record<string, unknown> = {}) {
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
    task: { uuid: "task-1", name: "My Task", type: "llm" },
    evaluators,
    items,
    annotations: [],
    read_only: false,
    ...overrides,
  };
}

describe("jobStatusPillClass / jobStatusLabel", () => {
  it("maps every status to a pill class and label", () => {
    expect(jobStatusLabel("pending")).toBe("Pending");
    expect(jobStatusLabel("in_progress")).toBe("In progress");
    expect(jobStatusLabel("completed")).toBe("Completed");
    expect(jobStatusPillClass("pending")).toContain("gray");
    expect(jobStatusPillClass("in_progress")).toContain("yellow");
    expect(jobStatusPillClass("completed")).toContain("green");
  });
});

describe("AnnotationJobView", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("shows a loading state, then the job", async () => {
    let resolveFn: (v: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFn = resolve;
      }),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    expect(screen.getByText("Loading")).toBeInTheDocument();
    resolveFn(jsonResponse(jobResponse()));
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://backend.example.com/public/annotation-jobs/tok",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("uses the viewer-token endpoint for public-readonly mode", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public-readonly" />);
    await waitFor(() =>
      expect(screen.getByText("Correctness")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://backend.example.com/public/annotation-jobs/view/tok",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("says the link does not work, with no code on screen", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404));
    render(<AnnotationJobView token="bad-tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("This link does not work")).toBeInTheDocument(),
    );
    expect(screen.queryByText("404")).not.toBeInTheDocument();
  });

  it("shows an error state for other non-ok statuses", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Request failed (500)")).toBeInTheDocument(),
    );
  });

  it("shows an error state when fetch throws", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("network down")).toBeInTheDocument(),
    );
  });

  it("does nothing when token is empty", () => {
    render(<AnnotationJobView token="" mode="public" />);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls onLoaded with the job meta once loaded", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    const onLoaded = jest.fn();
    render(<AnnotationJobView token="tok" mode="public" onLoaded={onLoaded} />);
    await waitFor(() => expect(onLoaded).toHaveBeenCalled());
    const meta: AnnotationJobMeta = onLoaded.mock.calls[0][0];
    expect(meta.task).toEqual({ uuid: "task-1", name: "My Task", type: "llm" });
    expect(meta.annotator).toEqual({ uuid: "ann-1", name: "Alice" });
    expect(meta.jobStatus).toBe("pending");
    expect(meta.evaluators).toEqual([
      { uuid: "ev-1", name: "Correctness" },
      { uuid: "ev-2", name: "Quality" },
    ]);
    expect(meta.job).toEqual({
      uuid: "job-1",
      is_public: false,
      view_token: null,
    });
  });

  it("starts on the first incomplete item in write mode", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          annotations: [
            {
              uuid: "a1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-1",
              value: { value: true },
              created_at: "",
              updated_at: "",
            },
            {
              uuid: "a2",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-2",
              value: { value: 3 },
              created_at: "",
              updated_at: "",
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );
    // item-1 has both evaluators saved, so it starts on item-2.
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
  });

  it("always starts on item 1 in admin / read-only mode even with incomplete items", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse({ read_only: true })));
    render(<AnnotationJobView token="tok" mode="admin" fillViewport={false} />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );
    // Admin mode hides the top task header row.
    expect(screen.queryByText("My Task")).not.toBeInTheDocument();
  });

  it("navigates with Previous/Next and the sidebar item buttons", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    const sidebarButtons = screen.getAllByLabelText(/^Case 2/);
    await user.click(sidebarButtons[0]);
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
  });

  it("keeps the address bar pointed at whichever item is open", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );
    expect(readUrlParam(ITEM_PARAM)).toBe("item-1");

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
    expect(readUrlParam(ITEM_PARAM)).toBe("item-2");
  });

  it("reopens the item named in the address bar on reload, in every mode", async () => {
    setSearch(`?${ITEM_PARAM}=item-2`);
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 2 of 2")).toBeInTheDocument(),
    );
  });

  it("falls back to the default start item when the address bar names one no longer in the job", async () => {
    setSearch(`?${ITEM_PARAM}=item-missing`);
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );
  });

  it("shows 'No cases in this job.' when there are no items", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse({ items: [] })));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("No cases in this job.")).toBeInTheDocument(),
    );
  });

  it("disables Submit until every evaluator is answered, then submits and advances", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );

    const submitButton = () =>
      screen.getByRole("button", { name: "Submit & Next" });

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
    );
    await user.click(submitButton());

    await waitFor(() =>
      expect(screen.getByText("Case 2 of 2")).toBeInTheDocument(),
    );
    const postCall = fetchMock.mock.calls[1];
    expect(postCall[0]).toBe(
      "https://backend.example.com/public/annotation-jobs/tok/annotations",
    );
    const body = JSON.parse(postCall[1].body);
    expect(body.item_id).toBe("item-1");
    expect(body.annotations).toEqual([
      { evaluator_id: "ev-1", value: { value: true } },
      { evaluator_id: "ev-2", value: { value: 3 } },
    ]);
  });

  it("includes reasoning in the submitted payload when provided", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(jobResponse({ items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));
    await user.type(
      screen.getAllByPlaceholderText("Add your reasoning")[0],
      "Solid answer",
    );

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: [], count: 1, status: "completed" }),
    );
    await user.click(screen.getByRole("button", { name: "Mark as complete" }));

    await waitFor(() => expect(confettiMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const ev1 = body.annotations.find(
      (a: { evaluator_id: string }) => a.evaluator_id === "ev-1",
    );
    expect(ev1.value.reasoning).toBe("Solid answer");
  });

  it("shows the completed badge and does not refire confetti on later renders", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({ job: { ...jobResponse().job, status: "completed" } }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Completed")).toBeInTheDocument(),
    );
    // Job already loaded as completed (not a transition), so no confetti.
    expect(confettiMock).not.toHaveBeenCalled();
  });

  it("shows the save-failed error on a 400 save response", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(jobResponse({ items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 400));
    await user.click(screen.getByRole("button", { name: "Mark as complete" }));

    await waitFor(() =>
      expect(screen.getByText("Save failed (400)")).toBeInTheDocument(),
    );
  });

  it("shows a generic save-failed error on other non-ok statuses", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(jobResponse({ items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    await user.click(screen.getByRole("button", { name: "Mark as complete" }));

    await waitFor(() =>
      expect(screen.getByText("Save failed (500)")).toBeInTheDocument(),
    );
  });

  it("shows 'Update' for an already-saved item and re-saves it", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        jobResponse({
          items: [items[0]],
          annotations: [
            {
              uuid: "a1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-1",
              value: { value: true },
              created_at: "",
              updated_at: "",
            },
            {
              uuid: "a2",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-2",
              value: { value: 4 },
              created_at: "",
              updated_at: "",
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Update" }),
      ).toBeInTheDocument(),
    );

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: [], count: 1, status: "pending" }),
    );
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("shows 'Update', not 'Mark as complete', when an answer on the last finished item changes", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        jobResponse({
          items: [items[0]],
          annotations: [
            {
              uuid: "a1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-1",
              value: { value: true },
              created_at: "",
              updated_at: "",
            },
            {
              uuid: "a2",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-2",
              value: { value: 4 },
              created_at: "",
              updated_at: "",
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Update" }),
      ).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "3" }));
    expect(screen.getByRole("button", { name: "Update" })).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Mark as complete" }),
    ).not.toBeInTheDocument();
  });

  it("only sends a changed item comment, not an unchanged one", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        jobResponse({
          items: [items[0]],
          annotations: [
            {
              uuid: "c1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: null,
              value: { comment: "existing note" },
              created_at: "",
              updated_at: "",
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );
    expect(screen.getByText("existing note")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: [], count: 1, status: "pending" }),
    );
    await user.click(screen.getByRole("button", { name: "Mark as complete" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(
      body.annotations.some(
        (a: { evaluator_id: string | null }) => a.evaluator_id === null,
      ),
    ).toBe(false);
  });

  it("sends an item comment change alongside evaluator answers", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(jobResponse({ items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("My Task")).toBeInTheDocument(),
    );

    await user.type(
      screen.getByPlaceholderText("Add any notes about this case"),
      "A note",
    );
    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: [], count: 1, status: "pending" }),
    );
    await user.click(screen.getByRole("button", { name: "Mark as complete" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const commentEntry = body.annotations.find(
      (a: { evaluator_id: string | null }) => a.evaluator_id === null,
    );
    expect(commentEntry.value.comment).toBe("A note");
  });

  it("renders read-only evaluator cards and item comment in admin mode", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          read_only: true,
          items: [items[0]],
          annotations: [
            {
              uuid: "a1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: "ev-1",
              value: { value: true, reasoning: "great" },
              created_at: "",
              updated_at: "",
            },
            {
              uuid: "c1",
              job_id: "job-1",
              item_id: "item-1",
              evaluator_id: null,
              value: { comment: "admin note" },
              created_at: "",
              updated_at: "",
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="admin" fillViewport={false} />);
    await waitFor(() =>
      expect(screen.getByText("Correctness")).toBeInTheDocument(),
    );
    // Read mode: no write buttons, no Submit button rendered.
    expect(
      screen.queryByRole("button", { name: "Correct" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Submit & Next" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("admin note")).toBeInTheDocument();
  });

  it("hides the comments block in read-only mode when there is no comment", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(jobResponse({ read_only: true, items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="admin" fillViewport={false} />);
    await waitFor(() =>
      expect(screen.getByText("Correctness")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Comments")).not.toBeInTheDocument();
  });

  it("shows a message when a task has no evaluators", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(jobResponse({ evaluators: [], items: [items[0]] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(
        screen.getByText("No evaluators are attached to this task."),
      ).toBeInTheDocument(),
    );
  });

  it("shows an unsupported-evaluator-type message for unknown output types", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          evaluators: [
            {
              uuid: "ev-3",
              name: "Weird",
              description: null,
              evaluator_type: "custom",
              output_type: "text",
            },
          ],
          items: [items[0]],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(
        screen.getByText("Unsupported evaluator type (text)"),
      ).toBeInTheDocument(),
    );
  });

  it.each([
    ["public", 1],
    ["admin", 0],
    ["public-readonly", 0],
  ] as const)(
    "in %s mode draws %i divider between the columns",
    async (mode, dividers) => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode={mode} />);
      await waitFor(() =>
        expect(screen.getByText("Correctness")).toBeInTheDocument(),
      );
      expect(
        screen.queryAllByRole("separator", { name: "Resize the columns" }),
      ).toHaveLength(dividers);
    },
  );

  it("renders the STT pane side-by-side layout for stt tasks", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "STT Task", type: "stt" },
          items: [
            {
              id: 1,
              uuid: "item-1",
              task_id: "task-1",
              payload: {
                reference_transcript: "hello world",
                predicted_transcript: "hello word",
              },
              created_at: "2024-01-01",
              deleted_at: null,
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("hello world")).toBeInTheDocument(),
    );
    expect(screen.getByText("hello word")).toBeInTheDocument();
  });

  it("renders the TTS item pane with text and an audio player", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "TTS Task", type: "tts" },
          items: [
            {
              id: 1,
              uuid: "item-1",
              task_id: "task-1",
              payload: {
                name: "Clip 1",
                text: "hello world",
                audio_path: "https://example.com/a.wav",
              },
              created_at: "2024-01-01",
              deleted_at: null,
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("hello world")).toBeInTheDocument(),
    );
    expect(screen.getByText("Generated audio")).toBeInTheDocument();
    expect(screen.getByLabelText("Play")).toBeInTheDocument();
  });

  it("falls back to a raw JSON payload dump for unknown task types", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "Mystery Task", type: "mystery" },
          items: [
            {
              id: 1,
              uuid: "item-1",
              task_id: "task-1",
              payload: { foo: "bar" },
              created_at: "2024-01-01",
              deleted_at: null,
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Item payload")).toBeInTheDocument(),
    );
    expect(screen.getByText(/"foo": "bar"/)).toBeInTheDocument();
  });

  it("auto-submits an answered item when the annotator jumps to another item instead of clicking Submit", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
    );
    // Jump straight to item 2 via the index list, never touching Submit & Next.
    const item2Buttons = screen.getAllByLabelText(/^Case 2/);
    await user.click(item2Buttons[0]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.item_id).toBe("item-1");
    expect(body.annotations).toEqual([
      { evaluator_id: "ev-1", value: { value: true } },
      { evaluator_id: "ev-2", value: { value: 3 } },
    ]);
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
  });

  it("also auto-submits when leaving via the Next button", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
    );
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).item_id).toBe("item-1");
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
  });

  it("warns before leaving a partially-answered item and stays on cancel", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    // Answer only one of the two evaluators, then try to move on.
    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Review incomplete")).toBeInTheDocument();
    // Still on item 1, nothing saved.
    expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Stay" }));
    expect(screen.queryByText("Review incomplete")).not.toBeInTheDocument();
    expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves a partially-answered item without saving when confirmed", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(
      screen.getByRole("button", { name: "Leave without saving" }),
    );

    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
    // Still just the initial GET — the partial answer was never sent.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("warns before leaving when only a comment was typed", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.type(
      screen.getByPlaceholderText("Add any notes about this case"),
      "work in progress",
    );
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Review incomplete")).toBeInTheDocument();
  });

  it("does not re-save an already-submitted item when navigating away", async () => {
    const user = setupUser();
    const ann = (item: string, ev: string, value: unknown) => ({
      uuid: `${item}-${ev}`,
      job_id: "job-1",
      item_id: item,
      evaluator_id: ev,
      value: { value },
      created_at: "",
      updated_at: "",
    });
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        jobResponse({
          annotations: [
            ann("item-1", "ev-1", true),
            ann("item-1", "ev-2", 3),
            ann("item-2", "ev-1", true),
            ann("item-2", "ev-2", 4),
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  describe("editing and removing saved answers", () => {
    const ann = (item: string, ev: string, value: unknown) => ({
      uuid: `${item}-${ev}`,
      job_id: "job-1",
      item_id: item,
      evaluator_id: ev,
      value: { value },
      created_at: "",
      updated_at: "",
    });
    // item-1 saved as Correct / 3; item-2 untouched.
    const savedItemOne = [
      ann("item-1", "ev-1", true),
      ann("item-1", "ev-2", 3),
    ];
    const postBody = () =>
      JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1].body);

    async function renderJob(overrides: Record<string, unknown> = {}) {
      setSearch(`?${ITEM_PARAM}=item-1`);
      fetchMock.mockResolvedValueOnce(
        jsonResponse(jobResponse({ annotations: savedItemOne, ...overrides })),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
    }
    afterEach(() => setSearch(""));

    it("stays on the item after Update and keeps it finished when an optional answer is removed", async () => {
      const user = setupUser();
      await renderJob({
        evaluators: [evaluators[0], { ...evaluators[1], is_optional: true }],
      });

      await user.click(screen.getByRole("button", { name: "3" }));
      // Not saved yet, so the item reads as started rather than finished.
      expect(
        screen.getAllByRole("button", { name: "Case 1 (in progress)" }).length,
      ).toBeGreaterThan(0);

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: [], count: 1, status: "in_progress" }),
      );
      await user.click(screen.getByRole("button", { name: "Update" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

      await waitFor(() =>
        expect(
          screen.getAllByRole("button", { name: "Case 1 (completed)" }).length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
    });

    it("sends a null value for a removed saved answer and unmarks the item", async () => {
      const user = setupUser();
      await renderJob();
      expect(
        screen.getAllByRole("button", { name: "Case 1 (completed)" }).length,
      ).toBeGreaterThan(0);

      await user.click(screen.getByRole("button", { name: "Correct" }));
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: [], count: 1, status: "in_progress" }),
      );
      await user.click(screen.getByRole("button", { name: "Update" }));

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(postBody().annotations).toEqual([
        { evaluator_id: "ev-1", value: null },
        { evaluator_id: "ev-2", value: { value: 3 } },
      ]);
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Case 1 (completed)" }),
        ).not.toBeInTheDocument(),
      );
      // The rating is still answered, so the item reads as started.
      expect(
        screen.getAllByRole("button", { name: "Case 1 (in progress)" }).length,
      ).toBeGreaterThan(0);
    });

    it("marks an item in progress once one of its answers is picked", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(
        screen.queryByRole("button", { name: "Case 1 (in progress)" }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Correct" }));

      const started = screen.getAllByRole("button", {
        name: "Case 1 (in progress)",
      });
      await user.hover(started[0]);
      // The hover text names only the state, not the item again.
      expect(await screen.findByText("In progress")).toBeInTheDocument();
      expect(
        screen.queryByText("Case 1 (in progress)"),
      ).not.toBeInTheDocument();
    });

    it("asks before discarding a removed answer and puts it back on Discard", async () => {
      const user = setupUser();
      await renderJob();
      await user.click(screen.getByRole("button", { name: "Correct" }));
      await user.click(screen.getByRole("button", { name: "Next" }));

      expect(screen.getByText("Discard your changes?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      // Back to what was saved, so item 1 is finished again.
      expect(
        screen.getAllByRole("button", { name: "Case 1 (completed)" }).length,
      ).toBeGreaterThan(0);
    });

    it("does not ask for reasoning on answers put back by Discard", async () => {
      const user = setupUser();
      await renderJob({ evaluators: evaluatorsWithReasoning("required") });
      await user.click(screen.getByRole("button", { name: "5" }));
      await user.click(screen.getByRole("button", { name: "Next" }));
      await user.click(screen.getByRole("button", { name: "Discard changes" }));
      await user.click(screen.getByRole("button", { name: "Previous" }));
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: [], count: 2, status: "in_progress" }),
      );
      await user.click(screen.getByRole("button", { name: "Update" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(postBody().annotations).toContainEqual({
        evaluator_id: "ev-2",
        value: { value: 3 },
      });
    });

    it("keeps a changed answer on Stay and saves it only on Update", async () => {
      const user = setupUser();
      await renderJob();
      await user.click(screen.getByRole("button", { name: "5" }));
      await user.click(screen.getByRole("button", { name: "Next" }));

      expect(screen.getByText("Discard your changes?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Stay" }));
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: [], count: 2, status: "in_progress" }),
      );
      await user.click(screen.getByRole("button", { name: "Update" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(postBody().annotations).toContainEqual({
        evaluator_id: "ev-2",
        value: { value: 5 },
      });
    });

    it("drops the Completed pill when a save reopens a completed job", async () => {
      const user = setupUser();
      await renderJob({
        job: { ...jobResponse().job, status: "completed" },
        annotations: [
          ...savedItemOne,
          ann("item-2", "ev-1", true),
          ann("item-2", "ev-2", 4),
        ],
      });
      expect(screen.getByText("Completed")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Correct" }));
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: [], count: 1, status: "in_progress" }),
      );
      await user.click(screen.getByRole("button", { name: "Update" }));

      await waitFor(() =>
        expect(screen.queryByText("Completed")).not.toBeInTheDocument(),
      );
    });

    it("treats a saved answer with no value as unanswered", async () => {
      await renderJob({
        annotations: [ann("item-1", "ev-1", null), ann("item-1", "ev-2", 3)],
      });
      expect(
        screen.queryByRole("button", { name: "Case 1 (completed)" }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Update" })).toBeEnabled();
      expect(screen.getByText("1 of 2 answered")).toBeInTheDocument();
    });
  });

  it("keeps the annotator on the item and shows an error if the auto-save fails", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    await user.click(screen.getByRole("button", { name: "3" }));

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() =>
      expect(screen.getByText("Save failed (500)")).toBeInTheDocument(),
    );
    expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
  });

  describe("admin value filter", () => {
    const ann = (item: string, ev: string, value: unknown) => ({
      uuid: `${item}-${ev}`,
      job_id: "job-1",
      item_id: item,
      evaluator_id: ev,
      value: { value },
      created_at: "",
      updated_at: "",
    });

    // item-1: Correct / 3, item-2: Wrong / 5.
    const annotations = [
      ann("item-1", "ev-1", true),
      ann("item-1", "ev-2", 3),
      ann("item-2", "ev-1", false),
      ann("item-2", "ev-2", 5),
    ];

    const renderAdmin = async (
      overrides: Record<string, unknown> = {},
      itemCount = 2,
    ) => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({ read_only: true, annotations, ...overrides }),
        ),
      );
      const user = setupUser();
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText(`Case 1 of ${itemCount}`)).toBeInTheDocument(),
      );
      return user;
    };

    // Open the filter bar's panel, pick an evaluator, then tick one value.
    const addFilter = async (
      user: ReturnType<typeof setupUser>,
      evaluatorName: string,
      valueLabel: string,
    ) => {
      await user.click(screen.getByRole("button", { name: "+ Add filter" }));
      // The row in the panel reads "<name> ›".
      await user.click(
        screen.getByRole("button", { name: `${evaluatorName} ›` }),
      );
      await user.click(screen.getByRole("button", { name: valueLabel }));
    };

    const queryAddFilter = () =>
      screen.queryByRole("button", { name: "+ Add filter" });

    it("does not show the filter in the annotator view", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(queryAddFilter()).not.toBeInTheDocument();
    });

    it("does not show the filter before anything has been labelled", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ read_only: true, annotations: [] })),
      );
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(queryAddFilter()).not.toBeInTheDocument();
    });

    it("does not show the filter on the shared read-only link", async () => {
      // That viewer sees the job as it was labelled, with no controls of
      // their own — the filter belongs to whoever owns the task.
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ read_only: true, annotations })),
      );
      render(
        <AnnotationJobView
          token="tok"
          mode="public-readonly"
          fillViewport={false}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(queryAddFilter()).not.toBeInTheDocument();
    });

    it("narrows the item strip to items scored a picked rating", async () => {
      const user = await renderAdmin();
      await addFilter(user, "Quality", "5");

      expect(
        screen.getByRole("button", { name: "Quality is 5" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Case 1 of 1")).toBeInTheDocument();
      // Only item-2 matched, and it keeps its original number.
      expect(screen.getAllByLabelText(/^Case 2/)).toHaveLength(2);
      expect(screen.queryByLabelText(/^Case 1/)).not.toBeInTheDocument();
      expect(screen.getByText("Item Two")).toBeInTheDocument();
    });

    it("narrows the item strip on a binary evaluator's verdict", async () => {
      const user = await renderAdmin();
      await addFilter(user, "Correctness", "Wrong");

      expect(
        screen.getByRole("button", { name: "Correctness is Wrong" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Case 1 of 1")).toBeInTheDocument();
      expect(screen.getAllByLabelText(/^Case 2/)).toHaveLength(2);
    });

    it("keeps only the items matching every filter when two are on", async () => {
      // item-3 is the only one that is both Correct and scored 5.
      const thirdItem = {
        id: 3,
        uuid: "item-3",
        task_id: "task-1",
        payload: { name: "Item Three", chat_history: [], agent_response: "yo" },
        created_at: "2024-01-03",
        deleted_at: null,
      };
      const user = await renderAdmin(
        {
          items: [...items, thirdItem],
          annotations: [
            ...annotations,
            ann("item-3", "ev-1", true),
            ann("item-3", "ev-2", 5),
          ],
        },
        3,
      );

      await addFilter(user, "Correctness", "Correct");
      // Correct alone still leaves item-1 and item-3.
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();

      await addFilter(user, "Quality", "5");
      expect(screen.getByText("Case 1 of 1")).toBeInTheDocument();
      expect(screen.getByText("Item Three")).toBeInTheDocument();
      expect(screen.getAllByLabelText(/^Case 3/)).toHaveLength(2);
      expect(screen.queryByLabelText(/^Case 1/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/^Case 2/)).not.toBeInTheDocument();
    });

    it("says nothing matches when no item has the picked value", async () => {
      const user = await renderAdmin();
      await addFilter(user, "Quality", "4");

      expect(
        screen.getByText("No cases match this filter."),
      ).toBeInTheDocument();
      expect(screen.getByText("Case 0 of 0")).toBeInTheDocument();
    });

    it("restores the full list when the filter tag is removed", async () => {
      const user = await renderAdmin();
      await addFilter(user, "Quality", "5");
      expect(screen.getByText("Case 1 of 1")).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: "Remove Quality is 5" }),
      );
      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
      expect(screen.getAllByLabelText(/^Case 1/)).toHaveLength(2);
      expect(screen.getByText("Item One")).toBeInTheDocument();
    });

    it("shows Clear all only once two filters are on and drops both", async () => {
      const user = await renderAdmin();
      await addFilter(user, "Correctness", "Wrong");
      expect(
        screen.queryByRole("button", { name: "Clear all" }),
      ).not.toBeInTheDocument();

      await addFilter(user, "Quality", "5");
      await user.click(screen.getByRole("button", { name: "Clear all" }));

      expect(screen.getByText("Case 1 of 2")).toBeInTheDocument();
      expect(
        screen.queryByText("Correctness is Wrong"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Quality is 5")).not.toBeInTheDocument();
    });
  });

  describe("reporting the items on screen", () => {
    // The filter row is the only thing that draws this strip. Its own class
    // list is what tells it apart from the rows around it.
    const filterStrips = () =>
      document.querySelectorAll("div.py-2\\.5.flex-wrap");

    const ann = (item: string, ev: string, value: unknown) => ({
      uuid: `${item}-${ev}`,
      job_id: "job-1",
      item_id: item,
      evaluator_id: ev,
      value: { value },
      created_at: "",
      updated_at: "",
    });

    it("reports every item when nothing is filtered out", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const onVisibleItemsChange = jest.fn();
      render(
        <AnnotationJobView
          token="tok"
          mode="public"
          onVisibleItemsChange={onVisibleItemsChange}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(
        onVisibleItemsChange.mock.calls
          .at(-1)![0]
          .map((it: { uuid: string }) => it.uuid),
      ).toEqual(["item-1", "item-2"]);
    });

    it("reports the narrowed list when a filter is applied", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            read_only: true,
            annotations: [ann("item-1", "ev-2", 3), ann("item-2", "ev-2", 5)],
          }),
        ),
      );
      const onVisibleItemsChange = jest.fn();
      const user = setupUser();
      render(
        <AnnotationJobView
          token="tok"
          mode="admin"
          fillViewport={false}
          onVisibleItemsChange={onVisibleItemsChange}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );

      await user.click(screen.getByRole("button", { name: "+ Add filter" }));
      await user.click(screen.getByRole("button", { name: "Quality ›" }));
      await user.click(screen.getByRole("button", { name: "5" }));

      expect(screen.getByText("Case 1 of 1")).toBeInTheDocument();
      expect(
        onVisibleItemsChange.mock.calls
          .at(-1)![0]
          .map((it: { uuid: string }) => it.uuid),
      ).toEqual(["item-2"]);
    });

    it("draws no filter strip in the annotator view", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(
        <AnnotationJobView
          token="tok"
          mode="public"
          onVisibleItemsChange={jest.fn()}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      expect(filterStrips()).toHaveLength(0);
    });
  });

  describe("optional evaluators", () => {
    // ev-2 (the rating) is optional here; ev-1 stays required.
    const withOptionalRating = (overrides: Record<string, unknown> = {}) =>
      jobResponse({
        evaluators: [evaluators[0], { ...evaluators[1], is_optional: true }],
        items: [items[0]],
        ...overrides,
      });

    it("submits with the optional evaluator left blank and omits it from the request", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(jsonResponse(withOptionalRating()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(screen.getByText("Optional")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Correct" }));
      const submitButton = screen.getByRole("button", {
        name: "Mark as complete",
      });
      expect(submitButton).toBeEnabled();

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: ["ev-1"], count: 1, status: "pending" }),
      );
      await user.click(submitButton);
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      const body = JSON.parse(fetchMock.mock.calls[1][1].body);
      expect(body.annotations).toEqual([
        { evaluator_id: "ev-1", value: { value: true } },
      ]);
    });

    it("still blocks submitting while a required evaluator is blank", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(jsonResponse(withOptionalRating()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );

      // Answering only the optional one does not unblock it.
      await user.click(screen.getByRole("button", { name: "3" }));
      fetchMock.mockClear();
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );
      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        screen.getByText("This question needs an answer"),
      ).toBeInTheDocument();
    });

    it("shows a skipped optional evaluator in the admin view, without Not answered while a required one is blank", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(withOptionalRating({ read_only: true })),
      );
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText("Correctness")).toBeInTheDocument(),
      );
      expect(screen.getByText("Quality")).toBeInTheDocument();
      expect(screen.queryByText("Not answered")).not.toBeInTheDocument();
    });

    it("says Not answered on a skipped optional evaluator once the required one is answered", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          withOptionalRating({
            read_only: true,
            annotations: [
              {
                item_id: items[0].uuid,
                evaluator_id: "ev-1",
                value: { value: true },
              },
            ],
          }),
        ),
      );
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText("Quality")).toBeInTheDocument(),
      );
      expect(screen.getAllByText("Not answered")).toHaveLength(1);
    });

    it("still shows an optional evaluator the annotator did answer", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          withOptionalRating({
            read_only: true,
            annotations: [
              {
                item_id: items[0].uuid,
                evaluator_id: "ev-2",
                value: { value: 3 },
              },
            ],
          }),
        ),
      );
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText("Correctness")).toBeInTheDocument(),
      );
      expect(screen.getByText("Quality")).toBeInTheDocument();
      expect(screen.queryByText("Not answered")).not.toBeInTheDocument();
    });

    it("asks before leaving an optional answer added to a row that was already submitted", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          withOptionalRating({
            items,
            annotations: [
              {
                item_id: items[0].uuid,
                evaluator_id: "ev-1",
                value: { value: true },
              },
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );

      // Item 1 is already saved with only its required evaluator answered,
      // so the view opens on item 2. Go back to item 1, answer the optional
      // evaluator there, and move on: the annotator is asked, so the new
      // answer is never dropped without them knowing.
      await user.click(screen.getAllByLabelText(/^Case 1/)[0]);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );
      await user.click(screen.getByRole("button", { name: "3" }));
      await user.click(screen.getAllByLabelText(/^Case 2/)[0]);

      expect(screen.getByText("Discard your changes?")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("does not mark rows finished before anything is saved when every evaluator is optional", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: evaluators.map((ev) => ({
              ...ev,
              is_optional: true,
            })),
            items: [items[0]],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      // "Update" is the label for a row already saved. Nothing is saved yet.
      expect(
        screen.queryByRole("button", { name: "Update" }),
      ).not.toBeInTheDocument();
    });

    it("moves to the next item without saving when nothing was answered", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          jobResponse({
            evaluators: evaluators.map((ev) => ({ ...ev, is_optional: true })),
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );

      await user.click(screen.getByRole("button", { name: "Submit & Next" }));

      expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("comments and reasoning job settings", () => {
    const singleItemJob = (job: Record<string, unknown> = {}) =>
      jobResponse({
        items: [items[0]],
        job: { ...jobResponse().job, ...job },
      });
    const singleItemJobWithReasoning = (
      mode: "optional" | "required" | "hidden",
    ) =>
      jobResponse({
        items: [items[0]],
        evaluators: evaluatorsWithReasoning(mode),
      });

    it("keeps the comments box and asks for an optional reason only once answered when both settings are absent", async () => {
      fetchMock.mockResolvedValue(jsonResponse(singleItemJob()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(
        screen.getByPlaceholderText("Add any notes about this case"),
      ).toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText("Add your reasoning"),
      ).not.toBeInTheDocument();
      await setupUser().click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getAllByPlaceholderText("Add your reasoning")).toHaveLength(
        1,
      );
    });

    it("hides the comments box when the job has comments switched off", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(singleItemJob({ comments_enabled: false })),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(
        screen.queryByPlaceholderText("Add any notes about this case"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Comments (optional)")).not.toBeInTheDocument();
      // The reasons are untouched by this setting.
      await setupUser().click(screen.getByRole("button", { name: "Correct" }));
      expect(
        screen.getByPlaceholderText("Add your reasoning"),
      ).toBeInTheDocument();
    });

    it("keeps the comments box when the job explicitly switches comments on", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(singleItemJob({ comments_enabled: true })),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(
        screen.getByPlaceholderText("Add any notes about this case"),
      ).toBeInTheDocument();
    });

    it("hides the reasoning box on labels that hide reasoning", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(singleItemJobWithReasoning("hidden")),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(
        screen.queryByPlaceholderText("Add your reasoning"),
      ).not.toBeInTheDocument();
      // The comments box is untouched by this setting.
      expect(
        screen.getByPlaceholderText("Add any notes about this case"),
      ).toBeInTheDocument();
    });

    it("marks a reasoning box as required once its label is answered", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValue(
        jsonResponse(singleItemJobWithReasoning("required")),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );
      expect(
        screen.queryByPlaceholderText("Add your reasoning"),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getAllByPlaceholderText("Add your reasoning")).toHaveLength(
        1,
      );
      expect(
        screen.queryByText("Reasoning (optional)"),
      ).not.toBeInTheDocument();
    });

    it("marks each empty reasoning box instead of only warning at the top", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(singleItemJobWithReasoning("required")),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );

      await user.click(screen.getByRole("button", { name: "Correct" }));
      await user.click(screen.getByRole("button", { name: "3" }));
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );

      // Both boxes are marked, and nothing was sent.
      expect(
        screen.getAllByText("Add your reasoning for this score"),
      ).toHaveLength(2);
      screen
        .getAllByPlaceholderText("Add your reasoning")
        .forEach((box) => expect(box.className).toContain("border-red-500"));
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Typing in one clears its own mark and leaves the other marked.
      const boxes = screen.getAllByPlaceholderText("Add your reasoning");
      await user.type(boxes[0], "It is right");
      expect(
        screen.getAllByText("Add your reasoning for this score"),
      ).toHaveLength(1);
      expect(boxes[0].className).not.toContain("border-red-500");

      // Still refused while the second one is empty.
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await user.type(
        screen.getAllByPlaceholderText("Add your reasoning")[1],
        "Reads well",
      );
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
      );
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(
        screen.queryByText("Add your reasoning for this score"),
      ).not.toBeInTheDocument();
      const body = JSON.parse(fetchMock.mock.calls[1][1].body);
      expect(body.annotations).toEqual([
        {
          evaluator_id: "ev-1",
          value: { value: true, reasoning: "It is right" },
        },
        { evaluator_id: "ev-2", value: { value: 3, reasoning: "Reads well" } },
      ]);
    });

    it("offers to leave without saving when reasoning is missing", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          jobResponse({ evaluators: evaluatorsWithReasoning("required") }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Case 1 of 2")).toBeInTheDocument(),
      );

      await user.click(screen.getByRole("button", { name: "Correct" }));
      await user.click(screen.getByRole("button", { name: "3" }));
      await user.click(screen.getByRole("button", { name: "Next" }));

      // The annotator is not trapped: they are told why and can move on.
      expect(
        screen.getByText(
          "This case cannot be saved yet because some labels still need reasoning. If you leave, your answers will not be saved.",
        ),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await user.click(
        screen.getByRole("button", { name: "Leave without saving" }),
      );
      expect(screen.getByText("Case 2 of 2")).toBeInTheDocument();
    });

    it("does not demand reasoning for a label that arrived already answered", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          jobResponse({
            items: [items[0]],
            evaluators: evaluatorsWithReasoning("required"),
            annotations: [
              {
                uuid: "a-1",
                job_id: "job-1",
                item_id: "item-1",
                evaluator_id: "ev-1",
                value: { value: true },
                created_at: "2024-01-01T00:00:00Z",
                updated_at: "2024-01-01T00:00:00Z",
              },
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );

      // The annotator answers the remaining label and explains only that one.
      await user.click(screen.getByRole("button", { name: "3" }));
      await user.type(
        screen.getAllByPlaceholderText("Add your reasoning")[1],
        "Reads well",
      );
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
      );
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(
        screen.queryByText("Add your reasoning for this score"),
      ).not.toBeInTheDocument();
    });

    it("skips a blank optional evaluator instead of demanding reasoning for it", async () => {
      const user = setupUser();
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          jobResponse({
            evaluators: [
              { ...evaluators[0], reasoning_mode: "required" },
              {
                ...evaluators[1],
                is_optional: true,
                reasoning_mode: "required",
              },
            ],
            items: [items[0]],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("My Task")).toBeInTheDocument(),
      );

      await user.click(screen.getByRole("button", { name: "Correct" }));
      await user.type(
        screen.getAllByPlaceholderText("Add your reasoning")[0],
        "Because",
      );

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: ["ev-1"], count: 1, status: "pending" }),
      );
      await user.click(
        screen.getByRole("button", { name: "Mark as complete" }),
      );
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      const body = JSON.parse(fetchMock.mock.calls[1][1].body);
      expect(body.annotations).toEqual([
        { evaluator_id: "ev-1", value: { value: true, reasoning: "Because" } },
      ]);
    });

    it("still shows saved reasoning in the read-only view when reasoning is hidden", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            read_only: true,
            items: [items[0]],
            evaluators: evaluatorsWithReasoning("hidden"),
            annotations: [
              {
                uuid: "a1",
                job_id: "job-1",
                item_id: "item-1",
                evaluator_id: "ev-1",
                value: { value: true, reasoning: "written earlier" },
                created_at: "",
                updated_at: "",
              },
            ],
          }),
        ),
      );
      render(
        <AnnotationJobView token="tok" mode="admin" fillViewport={false} />,
      );
      await waitFor(() =>
        expect(screen.getByText("Correctness")).toBeInTheDocument(),
      );
      expect(
        screen.getByRole("button", { name: "See reasoning" }),
      ).toBeInTheDocument();
    });

    describe("a different reasoning setting on each label", () => {
      const REASONING_ERROR = "Add your reasoning for this score";
      const cardOf = (name: string) =>
        within(screen.getByText(name).closest(".p-3") as HTMLElement);
      const saveButton = () =>
        screen.getByRole("button", { name: /Mark as complete|Update/ });

      async function renderLabels(overrides: Record<string, unknown>) {
        fetchMock.mockResolvedValueOnce(
          jsonResponse(jobResponse({ items: [items[0]], ...overrides })),
        );
        render(<AnnotationJobView token="tok" mode="public" />);
        await waitFor(() =>
          expect(screen.getByText("My Task")).toBeInTheDocument(),
        );
      }

      const annotation = (ev: string, value: unknown, reasoning?: string) => ({
        uuid: `a-${ev}`,
        job_id: "job-1",
        item_id: "item-1",
        evaluator_id: ev,
        value: { value, ...(reasoning ? { reasoning } : {}) },
        created_at: "",
        updated_at: "",
      });

      it("shows each label its own box and refuses a save only for the required one", async () => {
        const user = setupUser();
        await renderLabels({
          evaluators: [
            { ...evaluators[0], reasoning_mode: "required" },
            { ...evaluators[1], reasoning_mode: "optional" },
            {
              ...evaluators[1],
              uuid: "ev-3",
              name: "Tone",
              scale_min: 6,
              scale_max: 8,
              reasoning_mode: "hidden",
            },
          ],
        });

        const required = cardOf("Correctness");
        const optional = cardOf("Quality");
        const hidden = cardOf("Tone");
        expect(
          required.queryByPlaceholderText("Add your reasoning"),
        ).not.toBeInTheDocument();
        expect(
          optional.queryByPlaceholderText("Add your reasoning"),
        ).not.toBeInTheDocument();
        expect(hidden.queryByText(/^Reasoning/)).not.toBeInTheDocument();
        expect(
          hidden.queryByPlaceholderText("Add your reasoning"),
        ).not.toBeInTheDocument();

        await user.click(required.getByRole("button", { name: "Correct" }));
        await user.click(optional.getByRole("button", { name: "3" }));
        await user.click(hidden.getByRole("button", { name: "7" }));
        await user.click(saveButton());

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(required.getByText(REASONING_ERROR)).toBeInTheDocument();
        expect(optional.queryByText(REASONING_ERROR)).not.toBeInTheDocument();
        expect(hidden.queryByText(REASONING_ERROR)).not.toBeInTheDocument();

        await user.type(
          required.getByPlaceholderText("Add your reasoning"),
          "It is right",
        );
        fetchMock.mockResolvedValueOnce(
          jsonResponse({ saved: [], count: 3, status: "pending" }),
        );
        await user.click(saveButton());

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect(JSON.parse(fetchMock.mock.calls[1][1].body).annotations).toEqual(
          [
            {
              evaluator_id: "ev-1",
              value: { value: true, reasoning: "It is right" },
            },
            { evaluator_id: "ev-2", value: { value: 3 } },
            { evaluator_id: "ev-3", value: { value: 7 } },
          ],
        );
      });

      it("does not ask for reasoning on an uploaded label unticked and ticked again", async () => {
        const user = setupUser();
        await renderLabels({
          evaluators: evaluatorsWithReasoning("required"),
          annotations: [annotation("ev-1", true), annotation("ev-2", 3)],
        });

        const correct = cardOf("Correctness").getByRole("button", {
          name: "Correct",
        });
        await user.click(correct);
        await user.click(correct);

        fetchMock.mockResolvedValueOnce(
          jsonResponse({ saved: [], count: 2, status: "pending" }),
        );
        await user.click(saveButton());

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect(screen.queryByText(REASONING_ERROR)).not.toBeInTheDocument();
      });

      it("refuses a save when saved reasoning on a required label is cleared", async () => {
        const user = setupUser();
        await renderLabels({
          evaluators: evaluatorsWithReasoning("required"),
          annotations: [
            annotation("ev-1", true, "Written earlier"),
            annotation("ev-2", 3, "Also earlier"),
          ],
        });

        await user.clear(
          cardOf("Correctness").getByPlaceholderText("Add your reasoning"),
        );
        await user.click(saveButton());

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(
          cardOf("Correctness").getByText(REASONING_ERROR),
        ).toBeInTheDocument();
      });

      it("refuses a save when the score of an uploaded label with no reasoning changes", async () => {
        const user = setupUser();
        await renderLabels({
          evaluators: evaluatorsWithReasoning("required"),
          annotations: [annotation("ev-1", true), annotation("ev-2", 3)],
        });

        await user.click(cardOf("Quality").getByRole("button", { name: "5" }));
        await user.click(saveButton());

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(
          cardOf("Quality").getByText(REASONING_ERROR),
        ).toBeInTheDocument();
        expect(
          cardOf("Correctness").queryByText(REASONING_ERROR),
        ).not.toBeInTheDocument();
      });

      it("drops the reasoning error when the uploaded score is put back", async () => {
        const user = setupUser();
        await renderLabels({
          evaluators: evaluatorsWithReasoning("required"),
          annotations: [annotation("ev-1", true), annotation("ev-2", 3)],
        });

        await user.click(cardOf("Quality").getByRole("button", { name: "5" }));
        await user.click(saveButton());
        expect(
          cardOf("Quality").getByText(REASONING_ERROR),
        ).toBeInTheDocument();

        await user.click(cardOf("Quality").getByRole("button", { name: "3" }));

        expect(
          cardOf("Quality").queryByText(REASONING_ERROR),
        ).not.toBeInTheDocument();
      });
    });
  });

  it("shows the item description when the payload has one", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          items: [
            {
              ...items[0],
              payload: { ...items[0].payload, description: "Some context" },
            },
          ],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    const heading = await screen.findByRole("button", { name: "Case details" });
    expect(screen.queryByText("Some context")).not.toBeInTheDocument();
    await user.click(heading);
    expect(screen.getByText("Some context")).toBeInTheDocument();
  });

  it("shows the item's metadata when it carries some", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          items: [
            {
              ...items[0],
              metadata: [
                { key: "source", value: "support-chat" },
                { key: "language", value: "hindi" },
              ],
            },
          ],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await user.click(
      await screen.findByRole("button", { name: "Case details" }),
    );
    expect(screen.getByText("Metadata")).toBeInTheDocument();
    expect(screen.getByText("source")).toBeInTheDocument();
    expect(screen.getByText("support-chat")).toBeInTheDocument();
    expect(screen.getByText("language")).toBeInTheDocument();
    expect(screen.getByText("hindi")).toBeInTheDocument();
  });

  it.each([
    ["an empty list", { ...items[0], metadata: [] }],
    ["no metadata field", items[0]],
  ])("shows no metadata heading for an item with %s", async (_label, item) => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse({ items: [item] })));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Item One")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Metadata")).not.toBeInTheDocument();
  });
});

describe("AnnotationJobView expected tool calls", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("shows the expected tool call's name and arguments", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          items: [
            {
              ...items[0],
              is_tool_call: true,
              payload: {
                ...items[0].payload,
                expected_tool_calls: [
                  {
                    tool: "book_appointment",
                    arguments: {
                      city: { match_type: "exact", value: "Bengaluru" },
                    },
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Expected answer")).toBeInTheDocument(),
    );
    expect(screen.getByText("book_appointment")).toBeInTheDocument();
    expect(screen.getByText("city")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru")).toBeInTheDocument();
  });

  it("shows no heading for an item without expected tool calls", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Correctness")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Expected answer")).not.toBeInTheDocument();
  });
});

// A task can hold both kinds of row. Which evaluators a row is answered by
// depends on the row, not on the task.
describe("AnnotationJobView picks the evaluators per row", () => {
  const TOOL_CALL_EVALUATOR = {
    uuid: "ev-tool",
    name: "Tool call correctness",
    description: "Did the agent call the right tool",
    evaluator_type: "tool-call",
    output_type: "binary" as const,
  };

  const mixedJob = (over: Record<string, unknown> = {}) =>
    jobResponse({
      evaluators: [...evaluators, TOOL_CALL_EVALUATOR],
      items: [
        { ...items[0], is_tool_call: true },
        { ...items[1], is_tool_call: false },
      ],
      ...over,
    });

  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("shows only the tool call evaluator on a tool-call row", async () => {
    fetchMock.mockResolvedValue(jsonResponse(mixedJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Tool call correctness")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Correctness")).not.toBeInTheDocument();
    expect(screen.queryByText("Quality")).not.toBeInTheDocument();
  });

  it("saves a tool-call row from its own evaluator alone", async () => {
    // The save used to walk the task's whole evaluator list. On a tool-call
    // row the AI judges had no answer, so it gave up and nothing was sent.
    const user = setupUser();
    fetchMock.mockResolvedValueOnce(jsonResponse(mixedJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Tool call correctness")).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Correct" }));
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ saved: [], count: 1, status: "in_progress" }),
    );
    await user.click(
      screen.getByRole("button", { name: /Submit & Next|Mark as complete/ }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const post = fetchMock.mock.calls.find(
      ([url, opts]) =>
        typeof url === "string" &&
        url.endsWith("/annotations") &&
        (opts as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeTruthy();
    const body = JSON.parse((post![1] as RequestInit).body as string);
    expect(body.annotations).toHaveLength(1);
    expect(body.annotations[0].evaluator_id).toBe("ev-tool");
    expect(body.annotations[0].value.value).toBe(true);
  });

  it("hides the tool call evaluator on every other row", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValue(jsonResponse(mixedJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByText("Tool call correctness")).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(screen.getByText("Correctness")).toBeInTheDocument(),
    );
    expect(screen.getByText("Quality")).toBeInTheDocument();
    expect(screen.queryByText("Tool call correctness")).not.toBeInTheDocument();
  });
});

describe("AnnotationJobView message versions", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  const withVersions = {
    ...items[0],
    payload: {
      name: "Item One",
      chat_history: [
        {
          role: "user",
          content: "hello",
          label: "English",
          versions: { Hindi: "namaste" },
        },
      ],
      agent_response: "hi",
    },
  };

  it("shows every version with no switch to hide them", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(jobResponse({ items: [withVersions] })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() => expect(screen.getByText("namaste")).toBeInTheDocument());
    expect(screen.queryByText("All versions")).not.toBeInTheDocument();
    expect(screen.queryByText("Default only")).not.toBeInTheDocument();
  });

  describe("guiding the labeller through the questions", () => {
    const itemWithDetails = {
      ...items[0],
      payload: { ...items[0].payload, description: "A mother asks" },
    };

    it("numbers the questions and counts the answers as they are given", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByLabelText("Question 1 of 2");
      expect(screen.getByLabelText("Question 2 of 2")).toBeInTheDocument();
      expect(screen.getByText("0 of 2 answered")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getByText("1 of 2 answered")).toBeInTheDocument();
    });

    it("fills the green bar as questions are answered", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Answer the questions below");
      expect(
        screen.queryByRole("progressbar", { name: "Questions answered" }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Correct" }));
      const bar = screen.getByRole("progressbar", {
        name: "Questions answered",
      });
      expect(bar).toHaveAttribute("aria-valuenow", "1");
      expect(bar.firstElementChild).toHaveStyle({ width: "50%" });
      expect(screen.getByText("1/2")).toBeInTheDocument();
    });

    it("keeps the question number and its button agreeing while a required reason is missing", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: evaluators.map((ev) => ({
              ...ev,
              reasoning_mode: "required",
            })),
          }),
        ),
      );
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await user.click(await screen.findByRole("button", { name: "Correct" }));
      expect(screen.getByLabelText("Question 1 of 2")).not.toHaveClass(
        "bg-foreground",
      );
      expect(
        screen.getByRole("button", { name: "Go to question 1" }),
      ).not.toHaveClass("bg-foreground");
    });

    it("disables the save button when a row has nothing to answer and nothing to save", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            items: [{ ...items[0], is_tool_call: true }],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      expect(
        await screen.findByRole("button", { name: /Mark as complete/ }),
      ).toBeDisabled();
    });

    it("says every question is answered in place of the count", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Answer the questions below");
      expect(screen.queryByText("0/2")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getByText("1/2")).toBeInTheDocument();
      expect(
        screen.queryByText("Answer the questions below"),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "3" }));
      expect(screen.getByText("All questions answered")).toBeInTheDocument();
      expect(screen.queryByText("2/2")).not.toBeInTheDocument();
    });

    it("says the same when the item has one question", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ evaluators: [evaluators[0]] })),
      );
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await user.click(await screen.findByRole("button", { name: "Correct" }));
      expect(screen.getByText("All questions answered")).toBeInTheDocument();
    });

    it("steps through the items with the up and down arrows, but not while typing", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Item One");
      await user.keyboard("{ArrowUp}");
      expect(screen.getByText("Item One")).toBeInTheDocument();
      await user.keyboard("{ArrowDown}");
      await screen.findByText("Item Two");
      await user.keyboard("{ArrowDown}");
      expect(screen.getByText("Item Two")).toBeInTheDocument();
      await user.click(
        screen.getByPlaceholderText("Add any notes about this case"),
      );
      await user.keyboard("{ArrowUp}");
      expect(screen.getByText("Item Two")).toBeInTheDocument();
    });

    it("fills the bar across the job as items are saved, not as they are answered", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      const bar = await screen.findByRole("progressbar", { name: "Cases done" });
      expect(bar).toHaveAttribute("aria-valuenow", "0");

      await user.click(screen.getByRole("button", { name: "Correct" }));
      await user.click(screen.getByRole("button", { name: "3" }));
      expect(bar).toHaveAttribute("aria-valuenow", "0");

      fetchMock.mockResolvedValueOnce(
        jsonResponse({ saved: ["ev-1", "ev-2"], count: 2, status: "pending" }),
      );
      await user.click(screen.getByRole("button", { name: "Submit & Next" }));
      await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "1"));
      expect(bar.firstElementChild).toHaveStyle({ width: "50%" });
    });

    it("shows no bar across the job to someone only reading it", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ read_only: true })),
      );
      render(<AnnotationJobView token="tok" mode="admin" />);
      await screen.findByText("Correctness");
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });

    it("gives each question a button that goes to it and fills in once answered, in a colour that does not read as a verdict", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      const { container } = render(
        <AnnotationJobView token="tok" mode="public" />,
      );
      const second = await screen.findByRole("button", {
        name: "Go to question 2",
      });
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();
      await user.click(second);
      expect(scroll.mock.contexts).toEqual([
        container.querySelector("#question-ev-2"),
      ]);
      expect(second).not.toHaveClass("bg-foreground");
      await user.click(screen.getByRole("button", { name: "3" }));
      expect(second).toHaveClass("bg-foreground");
      expect(second).not.toHaveClass("bg-green-600");
    });

    it("draws no question buttons for an item with one question", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ evaluators: [evaluators[0]] })),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Correctness");
      expect(
        screen.queryByRole("button", { name: "Go to question 1" }),
      ).not.toBeInTheDocument();
    });

    it("sends Submit to the first question left, marks those left, and clears each as it is answered", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      const { container } = render(
        <AnnotationJobView token="tok" mode="public" />,
      );
      await screen.findByText("0 of 2 answered");
      fetchMock.mockClear();
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();

      await user.click(screen.getByRole("button", { name: "Submit & Next" }));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(scroll.mock.contexts).toEqual([
        container.querySelector("#question-ev-1"),
      ]);
      expect(screen.getAllByText("This question needs an answer")).toHaveLength(
        2,
      );

      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getAllByText("This question needs an answer")).toHaveLength(
        1,
      );
    });

    it("opens an item already started on its first required question left", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            annotations: [
              {
                uuid: "a1",
                job_id: "job-1",
                item_id: "item-1",
                evaluator_id: "ev-1",
                value: { value: true },
                created_at: "",
                updated_at: "",
              },
            ],
          }),
        ),
      );
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();
      const { container } = render(
        <AnnotationJobView token="tok" mode="public" />,
      );
      await screen.findByText("1 of 2 answered");
      expect(scroll.mock.contexts).toContain(
        container.querySelector("#question-ev-2"),
      );
    });

    const toolCallItem = (payload: Record<string, unknown>) => ({
      ...items[0],
      is_tool_call: true,
      payload: {
        ...items[0].payload,
        agent_response: "",
        expected_tool_calls: [{ tool: "book_visit", arguments: {} }],
        ...payload,
      },
    });
    const toolEvaluator = {
      ...evaluators[0],
      evaluator_type: "tool-call",
    };

    it("heads a tool call the agent made as its answer, in the item column above the expected one", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: [toolEvaluator],
            items: [
              toolCallItem({
                actual_tool_calls: [{ tool: "send_sms", arguments: {} }],
              }),
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      const answer = await screen.findByText("Agent's answer");
      const expected = screen.getByText("Expected answer");
      expect(
        answer.compareDocumentPosition(expected) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: "Collapse parameters" }),
      ).not.toBeInTheDocument();
    });

    it("heads a reply in words the agent gave in place of a tool call as its answer too", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: [toolEvaluator],
            items: [
              toolCallItem({ agent_response: "Call us", actual_tool_calls: [] }),
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      expect(await screen.findByText("Agent's answer")).toBeInTheDocument();
    });

    it("outlines the first question left, and moves on as it is answered", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      const { container } = render(
        <AnnotationJobView token="tok" mode="public" />,
      );
      await screen.findByText("Correctness");
      const first = container.querySelector("#question-ev-1 > div");
      const second = container.querySelector("#question-ev-2 > div");
      expect(first).toHaveClass("ring-foreground/60");
      expect(second).not.toHaveClass("ring-foreground/60");
      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(first).not.toHaveClass("ring-foreground/60");
      expect(second).toHaveClass("ring-foreground/60");
    });

    it("clears the red marks when the labeller moves to another item", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("0 of 2 answered");
      await user.click(screen.getByRole("button", { name: "Submit & Next" }));
      await user.click(screen.getByRole("button", { name: "Next" }));
      await screen.findByText("Item Two");
      expect(
        screen.queryByText("This question needs an answer"),
      ).not.toBeInTheDocument();
    });

    it("does not move a read-only reader to a question", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            read_only: true,
            annotations: [
              {
                uuid: "a1",
                job_id: "job-1",
                item_id: "item-1",
                evaluator_id: "ev-1",
                value: { value: true },
                created_at: "",
                updated_at: "",
              },
            ],
          }),
        ),
      );
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();
      const { container } = render(
        <AnnotationJobView token="tok" mode="admin" />,
      );
      await screen.findByText("Correctness");
      expect(scroll.mock.contexts).not.toContain(
        container.querySelector("#question-ev-2"),
      );
    });

    it("orders the item details, then the questions, then the comments", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ items: [itemWithDetails] })),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      const details = await screen.findByText("Case details");
      const question = screen.getByLabelText("Question 1 of 2");
      const comments = screen.getByText("Comments (optional)");
      expect(
        details.compareDocumentPosition(question) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        question.compareDocumentPosition(comments) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("does not count an answer as finished until it has its required reason", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: evaluators.map((ev) => ({
              ...ev,
              reasoning_mode: "required",
            })),
          }),
        ),
      );
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("0 of 2 answered");
      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(screen.getByText("0 of 2 answered")).toBeInTheDocument();
      await user.type(
        screen.getAllByPlaceholderText(/reasoning/i)[0],
        "Because",
      );
      expect(screen.getByText("1 of 2 answered")).toBeInTheDocument();
    });

    it("counts an answer that arrived saved with no reason, since the save accepts it", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            evaluators: evaluators.map((ev) => ({
              ...ev,
              reasoning_mode: "required",
            })),
            annotations: [
              {
                uuid: "a1",
                job_id: "job-1",
                item_id: "item-1",
                evaluator_id: "ev-1",
                value: { value: true },
                created_at: "",
                updated_at: "",
              },
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      expect(await screen.findByText("1 of 2 answered")).toBeInTheDocument();
    });

    it("starts each item from the top of the right column", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = (await screen.findByLabelText("Question 1 of 2")).closest(
        ".md\\:overflow-y-auto",
      ) as HTMLElement;
      const row = pane.parentElement as HTMLElement;
      pane.scrollTop = 400;
      row.scrollTop = 400;
      await user.click(screen.getByRole("button", { name: "Next" }));
      await screen.findByText("Item Two");
      expect(pane.scrollTop).toBe(0);
      expect(row.scrollTop).toBe(0);
    });

    it("keeps a comment above the answers for someone only reading them", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(
          jobResponse({
            read_only: true,
            annotations: [
              {
                item_id: "item-1",
                evaluator_id: null,
                value: { comment: "A note" },
              },
            ],
          }),
        ),
      );
      render(<AnnotationJobView token="tok" mode="admin" />);
      const comment = await screen.findByText("A note");
      expect(
        comment.compareDocumentPosition(screen.getByText("Correctness")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("gives no guidance to someone only reading the answers", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ read_only: true })),
      );
      render(<AnnotationJobView token="tok" mode="admin" />);
      await screen.findByText("Correctness");
      expect(screen.queryByText(/answered$/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/^Question 1/)).not.toBeInTheDocument();
    });
  });
});

describe("AnnotationJobView intro and walkthrough", () => {
  let fetchMock: jest.Mock;
  const introName = "Welcome to your labelling task";
  const runTourMock = jest.mocked(runTour);
  const isTourActiveMock = jest.mocked(isTourActive);

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.removeItem(TOUR_SEEN_KEY);
    fetchMock = jest.fn().mockResolvedValue(jsonResponse(jobResponse()));
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("opens on a labeller's first visit, and Skip is remembered", async () => {
    const user = setupUser();
    const first = render(<AnnotationJobView token="tok" mode="public" />);
    expect(await screen.findByRole("dialog", { name: introName })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.queryByRole("dialog", { name: introName })).not.toBeInTheDocument();
    expect(runTourMock).not.toHaveBeenCalled();
    first.unmount();

    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Correctness");
    expect(screen.queryByRole("dialog", { name: introName })).not.toBeInTheDocument();
  });

  it("does not open for someone only reading the job, or on a finished job", async () => {
    const reading = render(<AnnotationJobView token="tok" mode="admin" />);
    await screen.findByText("Correctness");
    expect(screen.queryByRole("dialog", { name: introName })).not.toBeInTheDocument();
    reading.unmount();

    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({ job: { ...jobResponse().job, status: "completed" } }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Correctness");
    expect(screen.queryByRole("dialog", { name: introName })).not.toBeInTheDocument();
  });

  it("starts the walkthrough from what this item actually has", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          items: [
            { ...items[0], payload: { ...items[0].payload, description: "Context" } },
          ],
          comments_enabled: true,
          evaluators: [{ ...evaluators[0], reasoning_mode: "required" }, evaluators[1]],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await user.click(await screen.findByRole("button", { name: "Begin" }));
    expect(screen.queryByRole("dialog", { name: introName })).not.toBeInTheDocument();
    const titles = runTourMock.mock.calls[0][0].steps.map((step) => step.title);
    expect(titles).toEqual([
      "Read the conversation",
      "Case details",
      "Binary questions",
      "Rating questions",
      "Add a reason",
      "Leave a comment",
      "Check your progress",
      "Submit your answers",
    ]);
  });

  it("uses the tool-call steps on a tool-call item, and the tool-call intro when every item is one", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          evaluators: [{ ...evaluators[0], evaluator_type: "tool-call" }],
          items: [{ ...items[0], is_tool_call: true }],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    expect(await screen.findByText("Is the answer right?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Begin" }));
    expect(runTourMock.mock.calls[0][0].steps[0].title).toBe("Compare the two answers");
  });

  it.each([
    ["stt", "Do they match?"],
    ["tts", "Does the audio match?"],
    ["conversation", "Was the agent polite?"],
    ["llm-general", "Is the output correct?"],
  ])("shows a %s job its own intro", async (type, question) => {
    fetchMock.mockResolvedValue(
      jsonResponse(jobResponse({ task: { uuid: "task-1", name: "My Task", type } })),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    expect(await screen.findByText(question)).toBeInTheDocument();
  });

  it("shows a question answered with its reason box for the reason step, saving nothing", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          evaluators: evaluators.map((ev) => ({ ...ev, reasoning_mode: "optional" })),
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await user.click(await screen.findByRole("button", { name: "Begin" }));
    const step = runTourMock.mock.calls[0][0].steps.find(
      (s) => s.title === "Add a reason",
    );
    expect(screen.queryByPlaceholderText("Add your reasoning")).not.toBeInTheDocument();
    fetchMock.mockClear();

    await act(async () => {
      await step?.prepare?.();
    });
    expect(screen.getByPlaceholderText("Add your reasoning")).toBeInTheDocument();
    expect(document.querySelector(step?.anchor ?? "")).toContainElement(
      screen.getByPlaceholderText("Add your reasoning"),
    );
    expect(screen.getByRole("button", { name: /Correct/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("progressbar", { name: "Questions answered" }),
    ).toHaveAttribute("aria-valuenow", "1");

    act(() => step?.leave?.());
    expect(screen.getByText("0 of 2 answered")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Add your reasoning")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the red marks from an earlier Submit when the walkthrough starts", async () => {
    window.localStorage.setItem(TOUR_SEEN_KEY, "skipped");
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await user.click(await screen.findByRole("button", { name: "Submit & Next" }));
    expect(screen.getAllByText("This question needs an answer")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "How this works" }));
    await user.click(screen.getByRole("button", { name: "Begin" }));
    expect(
      screen.queryByText("This question needs an answer"),
    ).not.toBeInTheDocument();
  });

  it("marks the comment box for the walkthrough even on a job with no evaluators", async () => {
    window.localStorage.setItem(TOUR_SEEN_KEY, "skipped");
    fetchMock.mockResolvedValue(jsonResponse(jobResponse({ evaluators: [] })));
    const { container } = render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Comments (optional)");
    expect(
      container.querySelector('[data-tutorial="job-comments"]'),
    ).toHaveTextContent("Comments (optional)");
  });

  it("opens from the intro when How this works in the top row is pressed", async () => {
    window.localStorage.setItem(TOUR_SEEN_KEY, "skipped");
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await user.click(await screen.findByRole("button", { name: "How this works" }));
    expect(screen.getByRole("dialog", { name: introName })).toBeInTheDocument();
    expect(runTourMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Begin" }));
    expect(runTourMock.mock.calls[0][0].id).toBe("labelling-job:job-1");
    expect(runTourMock.mock.calls[0][0].showStepCount).toBe(true);
  });

  it("opens again on a different job after one was skipped", async () => {
    window.localStorage.setItem(TOUR_SEEN_KEY, "skipped");
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({ job: { ...jobResponse().job, uuid: "job-2" } }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    expect(await screen.findByRole("dialog", { name: introName })).toBeInTheDocument();
    window.localStorage.removeItem("calibrate:onboarding:v1:labelling-job:job-2");
  });

  it("keeps the arrow keys from moving items while the intro or walkthrough is up", async () => {
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByRole("dialog", { name: introName });
    await user.keyboard("{ArrowDown}");
    expect(screen.getByText("Item One")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Skip" }));
    isTourActiveMock.mockReturnValueOnce(true);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByText("Item One")).toBeInTheDocument();
  });
});

describe("AnnotationJobView support tickets", () => {
  const DENSITY_KEY = "calibrate:ticket-density";
  const ticketItem = {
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
      ],
    },
    metadata: [
      { key: "Language", value: "hindi" },
      { key: "Opened", value: "2026-11-16 19:00:00" },
      { key: "Closed", value: "2026-11-16 20:00:00" },
    ],
    created_at: "2024-01-01",
    deleted_at: null,
  };
  const ticketJob = () =>
    jobResponse({
      task: { uuid: "task-1", name: "Tickets", type: "conversation" },
      items: [ticketItem],
    });

  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.removeItem(DENSITY_KEY);
    // Answers a test leaves unsaved are kept in the browser; the next test starts without them.
    window.localStorage.removeItem("calibrate:labelling-draft:job-1");
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  type User = ReturnType<typeof setupUser>;
  /** Opens the drawer of cases from the top row, and hands back the list inside it. */
  const openCases = async (user: User) => {
    await user.click(screen.getByTestId("case-switcher"));
    return within(screen.getByTestId("case-drawer")).getByTestId("ticket-case-list");
  };
  const closeCases = async (user: User) => {
    await user.click(screen.getByTestId("case-drawer-close"));
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
  };
  /** Waits for a row of the list to read as given ("Case 1, in progress"), opening the drawer for it and closing it again. */
  const expectCaseRow = async (user: User, name: string | RegExp) => {
    const list = await openCases(user);
    expect(await within(list).findByRole("button", { name })).toBeInTheDocument();
    await closeCases(user);
  };
  /** Which case is open, as the top row says it ("Case 2 of 3"). */
  const expectOpenCase = (n: number, total: number) =>
    waitFor(() =>
      expect(screen.getByTestId("case-switcher-long")).toHaveTextContent(new RegExp(`^Case ${n} of ${total}\\b`)),
    );
  /** Picks an answer of a question, found by the question's full name. */
  const answer = (user: User, question: string, label: string) =>
    user.click(within(screen.getByRole("radiogroup", { name: question })).getByRole("radio", { name: label }));
  /** The stage tab of a stage, found by the heading of the stage. */
  const stageTab = (title: string) =>
    within(screen.getByRole("navigation", { name: "Steps of this case" })).queryByRole("button", {
      name: new RegExp(`^${title}, \\d+ of \\d+ answered$`),
    });

  it("offers Settings, and a ticket follows the density picked there", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("ticket-pane")).toHaveAttribute(
      "data-density",
      "comfortable",
    );

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const density = within(screen.getByRole("group", { name: "Density" }));
    expect(density.getByRole("button", { name: "Comfortable" })).toHaveAttribute("aria-pressed", "true");
    await user.click(density.getByRole("button", { name: "Compact" }));
    expect(density.getByRole("button", { name: "Compact" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("ticket-pane")).toHaveAttribute(
      "data-density",
      "compact",
    );
    expect(window.localStorage.getItem(DENSITY_KEY)).toBe("compact");
  });

  it("opens a ticket in the density saved on this browser", async () => {
    window.localStorage.setItem(DENSITY_KEY, "compact");
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toHaveAttribute(
        "data-density",
        "compact",
      ),
    );
  });

  it("keeps the list of cases in a drawer the top row opens, with no fold buttons and nothing of the list in the page while it is closed", async () => {
    const user = setupUser();
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toBeInTheDocument(),
    );
    // The two columns are the ticket and the questions, and neither folds away.
    expect(screen.getByTestId("review-reading")).toContainElement(screen.getByTestId("ticket-pane"));
    expect(screen.getByTestId("review-questions")).toContainElement(screen.getByTestId("question-stages"));
    for (const name of ["Hide cases", "Show cases", "Hide questions", "Show questions"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-case-list")).not.toBeInTheDocument();
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
    expect(screen.getByTestId("case-switcher")).toHaveAttribute("aria-expanded", "false");

    // The button in the top row opens it, and its close button closes it.
    const list = await openCases(user);
    expect(screen.getByRole("dialog", { name: "List of cases" })).toContainElement(list);
    expect(screen.getByTestId("case-switcher")).toHaveAttribute("aria-expanded", "true");
    expect(within(list).queryByRole("button", { name: "Hide cases" })).not.toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /All cases/ })).not.toBeInTheDocument();
    await closeCases(user);
    expect(screen.queryByTestId("ticket-case-list")).not.toBeInTheDocument();

    // Escape or a click on the dimmed page closes it too, and a slash does not open it.
    await openCases(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
    await user.keyboard("/");
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
    await openCases(user);
    await user.click(screen.getByTestId("case-drawer-scrim"));
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
    // The chat stays.
    expect(screen.getByTestId("ticket-pane")).toBeInTheDocument();
  });

  it("offers no fold buttons on a job that holds no tickets", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "How this works" })).toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Hide questions" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide cases" })).not.toBeInTheDocument();
  });

  it("has no Settings for a job that holds no tickets", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "How this works" })).toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: /Settings/ })).not.toBeInTheDocument();
  });

  it("wears the Noora Health look, with the logo, on a job of tickets", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const { container } = render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toBeInTheDocument(),
    );
    expect(container.querySelector(".skin-noora")).not.toBeNull();
    expect(screen.getByAltText("Noora Health")).toBeInTheDocument();
  });

  it("keeps every other job looking as it did, with no logo", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    const { container } = render(<AnnotationJobView token="tok" mode="public" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "How this works" })).toBeInTheDocument(),
    );
    expect(container.querySelector(".skin-noora")).toBeNull();
    expect(screen.queryByAltText("Noora Health")).not.toBeInTheDocument();
  });

  it("does not dress the reviewer's own view of a ticket job", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const { container } = render(<AnnotationJobView token="tok" mode="admin" />);
    await waitFor(() =>
      expect(screen.getByTestId("ticket-pane")).toBeInTheDocument(),
    );
    expect(container.querySelector(".skin-noora")).toBeNull();
    expect(screen.queryByAltText("Noora Health")).not.toBeInTheDocument();
  });

  it("keeps the phone case numbers a wrapping grid on an ordinary job, and one row only in the Noora look", async () => {
    // The one-row layout is written as `noora:` classes, so it applies only inside
    // `.skin-noora`: an ordinary job keeps the grid it always had.
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    const { container, unmount } = render(<AnnotationJobView token="tok" mode="public" />);
    const strip = await screen.findByTestId("mobile-case-strip");
    const plain = strip.className.split(/\s+/);
    expect(plain).toContain("overflow-y-auto");
    expect(plain).not.toContain("overflow-x-auto");
    expect(plain).toContain("noora:overflow-x-auto");
    expect(strip.firstElementChild?.className).toContain("grid-cols-8");
    expect(container.querySelector(".skin-noora")).toBeNull();
    expect(within(strip).getAllByRole("button")).toHaveLength(2);
    unmount();

    // A ticket job swaps the numbers for the list of cases in its drawer, so it has no strip.
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const second = render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByTestId("mobile-case-strip")).not.toBeInTheDocument();
    const list = await openCases(setupUser());
    expect(second.container.querySelector(".skin-noora")?.contains(list)).toBe(true);
    expect(screen.queryByTestId("mobile-case-strip")).not.toBeInTheDocument();
  });

  it("has no top row in the card of a ticket job, whose position and Previous and Next sit in the page's top row, while an ordinary job keeps its buttons and its position", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const first = render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByTestId("submit-bar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("case-status")).not.toBeInTheDocument();
    const card = within(screen.getByRole("main"));
    expect(card.queryByRole("button", { name: "Next case" })).not.toBeInTheDocument();
    expect(card.queryByRole("button", { name: "Previous" })).not.toBeInTheDocument();
    expect(card.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    expect(card.queryByText(/^Case \d+ of \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Previous" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    // The one position and the one Previous and Next are in the top row.
    const top = within(screen.getByTestId("review-topbar"));
    expect(top.getByText(/^Case \d+ of \d+$/)).toHaveTextContent("Case 1 of 1");
    expect(screen.getAllByText(/^Case \d+ of \d+$/)).toHaveLength(1);
    expect(top.getByRole("button", { name: "Previous case" })).toBeDisabled();
    expect(top.getByRole("button", { name: "Next case" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Next case" })).toHaveLength(1);
    first.unmount();

    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    render(<AnnotationJobView token="tok" mode="public" />);
    const bar = await screen.findByTestId("submit-bar");
    expect(within(bar).getByRole("button", { name: /Submit/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("opens the welcome again from the Help menu, and has no such button in the Settings menu or the top row", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByRole("button", { name: "How this works" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(within(screen.getByRole("group", { name: "Settings" })).queryByText("How this works")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(within(screen.getByRole("menu", { name: "Help" })).getByRole("menuitem", { name: "How this works" }));
    // The welcome of a ticket job is one card headed by the job's own name.
    const welcome = await screen.findByRole("dialog", { name: "Tickets" });
    expect(within(welcome).getByRole("button", { name: "Begin" })).toBeInTheDocument();
    expect(screen.queryByText("Welcome to your labelling task")).not.toBeInTheDocument();
  });

  it("keeps the whole page inside landmarks, so a screen reader can jump between its parts", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const { container } = render(<AnnotationJobView token="tok" mode="public" />);
    const main = await screen.findByRole("main");
    // The logo, the title and the case switcher sit in a banner of their own;
    // the ticket and the questions are in the one main area, the questions a
    // region named "Questions". The brand band that shows progress sits between
    // the banner and the main area. The list of cases is no landmark of the
    // page any more: it is a window named "List of cases" that opens over it.
    const banner = container.querySelector("header");
    expect(container.querySelectorAll("header")).toHaveLength(1);
    expect(banner).toBe(screen.getByTestId("review-topbar"));
    expect(banner?.contains(screen.getByAltText("Noora Health"))).toBe(true);
    expect(banner?.contains(screen.getByRole("heading", { level: 1, name: "Tickets" }))).toBe(true);
    expect(banner?.contains(screen.getByTestId("case-switcher"))).toBe(true);
    expect(main.contains(screen.getByRole("progressbar", { name: "Cases done" }))).toBe(false);
    expect(screen.getAllByRole("progressbar", { name: "Cases done" })).toHaveLength(1);
    expect(main.contains(screen.getByTestId("ticket-pane"))).toBe(true);
    expect(main.contains(screen.getByRole("region", { name: "Questions" }))).toBe(true);
    expect(screen.queryByRole("navigation", { name: "List of cases" })).not.toBeInTheDocument();
    expect(container.querySelectorAll("main")).toHaveLength(1);
    await openCases(setupUser());
    const drawer = screen.getByRole("dialog", { name: "List of cases" });
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(screen.queryByRole("navigation", { name: "List of cases" })).not.toBeInTheDocument();
  });

  it("lists each ticket with what the user wrote, and opens the one picked", async () => {
    const second = {
      ...ticketItem,
      id: 2,
      uuid: "ticket-2",
      payload: {
        name: "t-2",
        transcript: [
          {
            role: "user",
            label: "User",
            kind: "message",
            content: "My baby will not feed",
            at_ist: "2026-11-16 19:30:00",
            ts: Date.UTC(2026, 10, 16, 14, 0, 0),
          },
        ],
      },
    };
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "Tickets", type: "conversation" },
          items: [ticketItem, second],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    await expectOpenCase(1, 2);
    const list = await openCases(user);
    expect(within(list).getByText("Is my baby ok")).toBeInTheDocument();
    expect(within(list).getByText("My baby will not feed")).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Case 1, not answered" })).toHaveAttribute("aria-current", "true");
    await user.click(within(list).getByRole("button", { name: "Case 2, not answered" }));
    // Picking a row opens that ticket and closes the drawer.
    expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
    await expectOpenCase(2, 2);
    expect(within(screen.getByTestId("ticket-pane")).getAllByText("My baby will not feed").length).toBeGreaterThan(0);
    const again = await openCases(user);
    expect(within(again).getByRole("button", { name: "Case 2, not answered" })).toHaveAttribute("aria-current", "true");
    expect(within(again).getByRole("button", { name: "Case 1, not answered" })).not.toHaveAttribute("aria-current");
  });

  it("copies a ticket's full ID from the button on its row, without selecting the row", async () => {
    const longId = "77286594-f7cd-4880-4d30-40705fd6c6e8";
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "Tickets", type: "conversation" },
          items: [{ ...ticketItem, payload: { ...ticketItem.payload, name: longId } }],
        }),
      ),
    );
    const user = setupUser();
    const writeText = jest.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    const list = await openCases(user);
    await user.click(within(list).getByRole("button", { name: "Copy ticket ID" }));
    expect(writeText).toHaveBeenCalledWith(longId);
    // The row was not picked, so the drawer is still open.
    expect(screen.getByTestId("case-drawer")).toBeInTheDocument();
    writeText.mockRestore();
  });

  it("keeps the ticket list out of the reviewer's own view of a ticket job", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="admin" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByTestId("ticket-case-list")).not.toBeInTheDocument();
  });

  it("shows where a case stands in its row of the list, which follows the case as it is answered, and not in the top row", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    await expectCaseRow(user, "Case 1, not answered");
    await answer(user, "Correctness", "Correct");
    await expectCaseRow(user, "Case 1, in progress");
    expect(screen.queryByTestId("case-status")).not.toBeInTheDocument();
  });

  it("shows no status chip on an ordinary job or in the reviewer's own view", async () => {
    fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
    const first = render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("mobile-case-strip");
    expect(screen.queryByTestId("case-status")).not.toBeInTheDocument();
    first.unmount();

    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="admin" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByTestId("case-status")).not.toBeInTheDocument();
  });

  it("names a ticket in the list by what the user wrote, and never shows its long id", async () => {
    const longId = "77286594-f7cd-4880-4d30-40705fd6c6e8";
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "Tickets", type: "conversation" },
          items: [{ ...ticketItem, payload: { ...ticketItem.payload, name: longId } }],
        }),
      ),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.queryByText(longId)).not.toBeInTheDocument();
    const list = await openCases(setupUser());
    expect(within(list).getByText("Is my baby ok")).toBeInTheDocument();
    expect(screen.queryByText(longId)).not.toBeInTheDocument();
  });

  it("moves between tickets from the top row or the list, with no switcher left in the ticket's own head", async () => {
    window.history.replaceState(null, "", "/");
    const second = { ...ticketItem, id: 2, uuid: "ticket-2" };
    fetchMock.mockResolvedValue(
      jsonResponse(
        jobResponse({
          task: { uuid: "task-1", name: "Tickets", type: "conversation" },
          items: [ticketItem, second],
        }),
      ),
    );
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    const band = await screen.findByTestId("ticket-band");
    expect(screen.queryByRole("button", { name: /^Next(?! (case|question|ticket))/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Previous(?! (case|question|ticket))/ })).not.toBeInTheDocument();
    // The ticket's own head no longer carries a switcher.
    expect(within(band).queryByText(/^Ticket \d+ of \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next ticket" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Previous ticket" })).not.toBeInTheDocument();
    const top = within(screen.getByTestId("review-topbar"));
    await expectOpenCase(1, 2);
    expect(top.getByRole("button", { name: "Previous case" })).toBeDisabled();
    await user.click(top.getByRole("button", { name: "Next case" }));
    await expectOpenCase(2, 2);
    expect(top.getByRole("button", { name: "Next case" })).toBeDisabled();
    await expectCaseRow(user, "Case 2, not answered");
    await user.click(top.getByRole("button", { name: "Previous case" }));
    await expectOpenCase(1, 2);
    const list = await openCases(user);
    expect(within(list).getByRole("button", { name: "Case 1, not answered" })).toHaveAttribute("aria-current", "true");
    await user.click(within(list).getByRole("button", { name: "Case 2, not answered" }));
    await expectOpenCase(2, 2);
    // The arrow keys still change the case, but not while the drawer is open.
    await user.keyboard("{ArrowLeft}");
    await expectOpenCase(1, 2);
    await openCases(user);
    await user.keyboard("{ArrowRight}");
    await closeCases(user);
    await expectOpenCase(1, 2);
  });

  it("keeps the page header's own Previous and Next in the reviewer's view of a ticket job", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    render(<AnnotationJobView token="tok" mode="admin" />);
    await screen.findByTestId("ticket-pane");
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-position")).not.toBeInTheDocument();
  });

  describe("answers not yet saved", () => {
    const DRAFT_KEY = "calibrate:labelling-draft:job-1";
    beforeEach(() => window.localStorage.removeItem(DRAFT_KEY));
    afterEach(() => window.localStorage.removeItem(DRAFT_KEY));

    it("asks before the tab closes or a link is followed, only while an answer is unsaved", async () => {
      fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      const closing = () => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      };
      expect(closing()).toBe(false);

      await user.click(screen.getByRole("radio", { name: "Correct" }));
      expect(closing()).toBe(true);

      const link = document.createElement("a");
      link.href = "/agents";
      link.textContent = "Go to agents";
      document.body.appendChild(link);
      await user.click(link);
      expect(screen.getByText("Leave this page?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("Leave this page?")).not.toBeInTheDocument();
      link.remove();
    });

    it("keeps what was typed in this browser and puts it back when the job opens again", async () => {
      fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
      const user = setupUser();
      const first = render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      await answer(user, "Correctness", "Correct");
      const kept = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "{}");
      expect(Object.values(kept.fields)).toEqual([
        { value: true, comment: "" },
      ]);
      first.unmount();

      fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      // The restored answer is the picked one of its question, and nothing else is.
      const question = within(screen.getByRole("radiogroup", { name: "Correctness" }));
      expect(question.getByRole("radio", { name: "Correct" })).toHaveAttribute("aria-checked", "true");
      expect(question.getAllByRole("radio", { checked: true })).toHaveLength(1);
      expect(within(screen.getByRole("radiogroup", { name: "Quality" })).queryByRole("radio", { checked: true })).not.toBeInTheDocument();
    });

    it("keeps nothing for a job that holds no tickets, or for the reviewer", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByRole("button", { name: "Correct" });
      await user.click(screen.getByRole("button", { name: "Correct" }));
      expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    });
  });

  it("opens a ticket job on its own welcome, not the generic conversation one, and Begin starts the work with no walkthrough", async () => {
    window.localStorage.removeItem(TOUR_SEEN_KEY);
    fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    // One card, headed by the job's own name, with three points and one button.
    const welcome = await screen.findByRole("dialog", { name: "Tickets" });
    expect(within(welcome).getByRole("heading", { name: "Tickets" })).toBeInTheDocument();
    expect(within(welcome).getAllByRole("listitem")).toHaveLength(3);
    expect(within(welcome).getByText("1 case, in a few short steps")).toBeInTheDocument();
    expect(within(welcome).getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByText("Was the agent polite?")).not.toBeInTheDocument();
    expect(screen.queryByText("Welcome to your labelling task")).not.toBeInTheDocument();

    await user.click(within(welcome).getByRole("button", { name: "Begin" }));
    expect(screen.queryByRole("dialog", { name: "Tickets" })).not.toBeInTheDocument();
    expect(runTour).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(TOUR_SEEN_KEY)).not.toBeNull();
    expect(screen.getByTestId("ticket-pane")).toBeInTheDocument();
  });

  it("offers to continue reviewing on the welcome of a ticket job with a case already done", async () => {
    window.localStorage.removeItem(TOUR_SEEN_KEY);
    fetchMock.mockResolvedValue(
      jsonResponse({
        ...ticketJob(),
        evaluators: [evaluators[0]],
        items: [ticketItem, { ...ticketItem, id: 2, uuid: "ticket-2" }],
        annotations: [
          { uuid: "a1", job_id: "job-1", item_id: "ticket-1", evaluator_id: "ev-1", value: { value: true }, created_at: "", updated_at: "" },
        ],
      }),
    );
    render(<AnnotationJobView token="tok" mode="public" />);
    const welcome = await screen.findByRole("dialog", { name: "Tickets" });
    expect(within(welcome).getByRole("button", { name: "Continue reviewing" })).toBeInTheDocument();
    expect(within(welcome).queryByRole("button", { name: "Begin" })).not.toBeInTheDocument();
  });

  it("offers an explanation under a question the team has written one for, on a ticket only", async () => {
    TICKET_HELP["Correctness"] = { definition: "Is what the nurse said right" };
    try {
      const user = setupUser();
      fetchMock.mockResolvedValue(jsonResponse(ticketJob()));
      const first = render(<AnnotationJobView token="tok" mode="public" />);
      const links = await screen.findAllByRole("button", { name: "What does this mean?" });
      expect(links).toHaveLength(1);
      await user.click(links[0]);
      expect(screen.getByText("Is what the nurse said right")).toBeInTheDocument();
      first.unmount();

      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Correctness");
      expect(screen.queryByRole("button", { name: "What does this mean?" })).not.toBeInTheDocument();
    } finally {
      delete TICKET_HELP["Correctness"];
    }
  });

  describe("the summary and profile card, and the candidate responses", () => {
    const at = "2026-11-16 19:01:00";
    const withNotes = (labels: [string, string][]) => ({
      ...ticketItem,
      payload: {
        ...ticketItem.payload,
        transcript: [
          ...ticketItem.payload.transcript,
          ...labels.map(([label, content], i) => ({
            role: "note",
            label,
            kind: "note",
            content,
            at_ist: at,
            ts: Date.UTC(2026, 10, 16, 13, 31, 0) + i + 1,
          })),
        ],
      },
    });
    const jobWith = (item: unknown) =>
      jobResponse({
        task: { uuid: "task-1", name: "Tickets", type: "conversation" },
        items: [item],
      });

    it("keeps the summary and profile out of the questions panel, in the public and the reviewer's view and with no evaluators", async () => {
      const notes = withNotes([
        ["Summarized query (English)", "Baby has a fever"],
        ["Profile summary", "Second pregnancy"],
      ]);
      const first = render(<AnnotationJobView token="tok" mode="public" />);
      first.unmount();
      for (const [mode, extra] of [
        ["public", {}],
        ["admin", {}],
        ["public", { evaluators: [] }],
      ] as const) {
        fetchMock.mockResolvedValue(jsonResponse({ ...jobWith(notes), ...extra }));
        const { container, unmount } = render(<AnnotationJobView token="tok" mode={mode} />);
        await screen.findByTestId("ticket-pane");
        expect(screen.queryByTestId("ticket-context")).not.toBeInTheDocument();
        expect(screen.queryByTestId("ticket-panel-head")).not.toBeInTheDocument();
        // The labeller's questions are their own column; the reviewer keeps the old one.
        const panel = (mode === "admin"
          ? container.querySelector(".md\\:overflow-y-auto.md\\:scroll-pt-28")
          : screen.getByTestId("review-questions")) as HTMLElement;
        expect(panel).not.toBeNull();
        expect(within(panel).queryByText("Baby has a fever")).not.toBeInTheDocument();
        expect(within(panel).queryByText("Second pregnancy")).not.toBeInTheDocument();
        expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
        unmount();
      }
    });

    it("shows the summary above the questions that ask about it, on that stage alone, and never the profile", async () => {
      const notes = withNotes([
        ["Summarized query (English)", "Baby has a fever"],
        ["Profile summary", "Second pregnancy"],
      ]);
      const ev = (uuid: string, name: string) => ({ uuid, name, description: null, evaluator_type: "custom", output_type: "binary" as const });
      fetchMock.mockResolvedValue(
        jsonResponse({
          ...jobWith(notes),
          evaluators: [ev("u1", "Urgency of the case"), ev("s1", "Summarized query: is it accurate?")],
        }),
      );
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      const panel = screen.getByTestId("review-questions");
      // The first stage is about the user's message: no summary there.
      expect(screen.getByTestId("stage-title")).toHaveTextContent("The user's message");
      expect(screen.queryByTestId("summary-card")).not.toBeInTheDocument();
      expect(within(panel).queryByText("Baby has a fever")).not.toBeInTheDocument();

      await user.click(screen.getByTestId("primary-action"));
      expect(screen.getByTestId("stage-title")).toHaveTextContent("The summary");
      const card = screen.getByTestId("summary-card");
      expect(panel).toContainElement(card);
      expect(within(card).getByText("Baby has a fever")).toBeInTheDocument();
      expect(
        card.compareDocumentPosition(screen.getByRole("radiogroup", { name: "Summarized query: is it accurate?" })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(within(panel).queryByText("Second pregnancy")).not.toBeInTheDocument();
    });

    it("draws no card for a ticket with no summary or profile", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobWith(withNotes([["Response 1", "First candidate text"]]))),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(screen.queryByTestId("ticket-context")).not.toBeInTheDocument();
    });

    it("draws no card on any other kind of job", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await waitFor(() =>
        expect(screen.getByText("Correctness")).toBeInTheDocument(),
      );
      expect(screen.queryByTestId("ticket-context")).not.toBeInTheDocument();
    });

    it("leaves a staff note with another label in the conversation, and out of the card", async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(jobWith(withNotes([["NOTE: MSE to MO", "Please look at this"]]))),
      );
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = await screen.findByTestId("ticket-pane");
      expect(within(pane).getByText("Please look at this")).toBeInTheDocument();
      expect(screen.queryByTestId("ticket-context")).not.toBeInTheDocument();
    });

  });

  describe("landing on Ticket opened, in the job view", () => {
    const at = "2026-11-16 19:01:00";
    const base = Date.UTC(2026, 10, 16, 13, 31, 0);
    const candidate = (n: number) => ({
      ...ticketItem,
      id: n,
      uuid: `ticket-${n}`,
      payload: {
        name: `t-${n}`,
        transcript: [
          ...ticketItem.payload.transcript,
          { role: "note", label: "Summarized query (English)", kind: "note", content: `Summary ${n}`, at_ist: at, ts: base + 1 },
          { role: "note", label: "Response 1", kind: "note", content: `Candidate ${n}`, at_ist: at, ts: base + 2 },
        ],
      },
    });
    const plain = (n: number) => ({ ...ticketItem, id: n, uuid: `ticket-${n}`, payload: { ...ticketItem.payload, name: `t-${n}` } });
    const jobOf = (list: unknown[], extra: Record<string, unknown> = {}) =>
      jobResponse({ task: { uuid: "task-1", name: "Tickets", type: "conversation" }, items: list, ...extra });
    const answered = (itemUuid: string) => [
      { uuid: "a1", job_id: "job-1", item_id: itemUuid, evaluator_id: "ev-1", value: { value: true }, created_at: "", updated_at: "" },
    ];
    // The column of questions, which the page puts back at the top for each ticket.
    const questionsPane = async () => {
      await screen.findByRole("radiogroup", { name: "Correctness" });
      return screen.getByTestId("review-questions");
    };
    const pick = async (user: User, n: number) => {
      const list = await openCases(user);
      await user.click(within(list).getByRole("button", { name: new RegExp(`^Case ${n},`) }));
    };

    it("opens a started ticket with candidate responses at the top of the questions, not on the first question left", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([candidate(1)], { annotations: answered("ticket-1") })));
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();
      const { container } = render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(scroll.mock.contexts).not.toContain(container.querySelector("#question-ev-2"));
    });

    it("still opens a started ticket without candidate responses on its first question left", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([plain(1)], { annotations: answered("ticket-1") })));
      const scroll = jest.mocked(Element.prototype.scrollIntoView);
      scroll.mockClear();
      const { container } = render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(scroll.mock.contexts).toContain(container.querySelector("#question-ev-2"));
    });

    it("puts the questions back at the top on switching ticket, and leaves the stacked row for the ticket to scroll", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([candidate(1), candidate(2)])));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = await questionsPane();
      const row = pane.parentElement as HTMLElement;
      pane.scrollTop = 400;
      row.scrollTop = 400;
      await pick(user, 2);
      await expectOpenCase(2, 2);
      expect(pane.scrollTop).toBe(0);
      expect(row.scrollTop).toBe(400);
    });

    it("puts the questions back at the top on picking tickets in the list, forwards and back", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([candidate(1), candidate(2), candidate(3)])));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = await questionsPane();
      for (const n of [2, 1, 3]) {
        pane.scrollTop = 300;
        await pick(user, n);
        await expectOpenCase(n, 3);
        expect(pane.scrollTop).toBe(0);
      }
    });

    it("opens the ticket named by the ?item= link, at the top of the questions", async () => {
      setSearch("?" + ITEM_PARAM + "=ticket-2");
      fetchMock.mockResolvedValue(jsonResponse(jobOf([candidate(1), candidate(2)])));
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = await questionsPane();
      await expectOpenCase(2, 2);
      expect(screen.getByTestId("ticket-id-chip")).toHaveTextContent("t-2");
      expect(pane.scrollTop).toBe(0);
      expect(screen.getByTestId("ticket-opened")).toBeInTheDocument();
      setSearch("");
    });

    it("leaves a ticket without candidate responses as it was: the stacked row goes back to the top", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([plain(1), plain(2)])));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      const pane = await questionsPane();
      const row = pane.parentElement as HTMLElement;
      pane.scrollTop = 400;
      row.scrollTop = 400;
      await pick(user, 2);
      await waitFor(() => expect(pane.scrollTop).toBe(0));
      expect(row.scrollTop).toBe(0);
    });

    it("starts the next ticket's questions at the top of their own scrolling area, on the same stage too", async () => {
      // On a wide screen the questions scroll inside the stage, not the column.
      const scrollTo = jest.fn();
      const before = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTo");
      Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
      try {
        fetchMock.mockResolvedValue(jsonResponse(jobOf([plain(1), plain(2)])));
        const user = setupUser();
        render(<AnnotationJobView token="tok" mode="public" />);
        await questionsPane();
        const body = screen.getByTestId("stage-body");
        // A change of stage does go back to the top.
        scrollTo.mockClear();
        await user.click(screen.getByTestId("primary-action"));
        await user.click(screen.getByTestId("stage-back"));
        expect(scrollTo.mock.contexts).toContain(body);
        expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
        // Another ticket, opening on the stage the reader was already on, starts
        // afresh: its questions are drawn anew, so nothing of the last scroll is kept.
        await pick(user, 2);
        await expectOpenCase(2, 2);
        expect(screen.getByTestId("stage-body")).not.toBe(body);
      } finally {
        if (before) Object.defineProperty(Element.prototype, "scrollTo", before);
        else delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
      }
    });
  });

  describe("what a rater is not told, on the whole job page", () => {
    it("shows no word of the Co-pilot, an AI, a draft or a generated reply, and no ai- tag, anywhere on a rubric ticket job", async () => {
      const at = "2026-11-16 19:01:00";
      const base = Date.UTC(2026, 10, 16, 13, 31, 0);
      const item = {
        ...ticketItem,
        payload: {
          name: "t-1",
          transcript: [
            { ...ticketItem.payload.transcript[0], tags: ["ai-Medical", "Probed"], emergency_tag: true },
            { role: "note", label: "Summarized query (English)", kind: "note", content: "Asks about the baby", at_ist: at, ts: base + 1 },
            { role: "note", label: "Response 1", kind: "note", content: "First candidate", at_ist: at, ts: base + 2 },
            { role: "note", label: "Response 2", kind: "note", content: "Second candidate", at_ist: at, ts: base + 3 },
            { role: "note", label: "Profile summary", kind: "note", content: "Second pregnancy", at_ist: at, ts: base + 4 },
          ],
        },
      };
      fetchMock.mockResolvedValue(
        jsonResponse(jobResponse({ task: { uuid: "task-1", name: "Tickets", type: "conversation" }, items: [item] })),
      );
      const { container } = render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-responses");
      expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent("Two responses to review for this query");
      expect(screen.getByText("Probed")).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/co-?pilot|\bAI\b|\bai-|generat(?:e|ed)|\bdraft/i);
    });
  });

  describe("the sticky summary head, and the header of a rubric ticket job", () => {
    const at = "2026-11-16 19:01:00";
    const base = Date.UTC(2026, 10, 16, 13, 31, 0);
    const rubric = (n: number) => ({
      ...ticketItem,
      id: n,
      uuid: `ticket-${n}`,
      payload: {
        name: `t-${n}`,
        transcript: [
          ...ticketItem.payload.transcript,
          { role: "note", label: "Summarized query (English)", kind: "note", content: `Summary ${n}`, at_ist: at, ts: base + 1 },
          { role: "note", label: "Response 1", kind: "note", content: `Candidate ${n}`, at_ist: at, ts: base + 2 },
          { role: "note", label: "Profile summary", kind: "note", content: `Profile ${n}`, at_ist: at, ts: base + 3 },
        ],
      },
    });
    const withoutNotes = (n: number) => ({ ...ticketItem, id: n, uuid: `ticket-${n}`, payload: { ...ticketItem.payload, name: `t-${n}` } });
    const jobOf = (list: unknown[], extra: Record<string, unknown> = {}, name = "Tickets") =>
      jobResponse({ task: { uuid: "task-1", name, type: "conversation" }, items: list, ...extra });

    it("draws no head, and no strip, for a ticket without a summary or profile", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobOf([withoutNotes(1)])));
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(screen.queryByTestId("ticket-panel-head")).not.toBeInTheDocument();
      expect(document.querySelector('[data-tutorial="job-progress"]')).toBeNull();
      // The questions are the stages, every question of the open one drawn at once.
      expect(document.querySelector('[data-tutorial="job-question"]')).toBeNull();
      expect(screen.getByTestId("question-stages")).toBeInTheDocument();
      expect(screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"))).toEqual(["Correctness", "Quality"]);
    });

    it("changes nothing on any other kind of job", async () => {
      fetchMock.mockResolvedValue(jsonResponse(jobResponse()));
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByText("Correctness");
      expect(screen.queryByTestId("ticket-panel-head")).not.toBeInTheDocument();
      expect(document.querySelector('[data-tutorial="job-progress"]')).toHaveClass("sticky", "top-0");
    });

    it("no longer draws the summary card or its head in the questions panel, in either view, and keeps the questions in their stages", async () => {
      for (const mode of ["public", "admin"] as const) {
        fetchMock.mockResolvedValue(jsonResponse(mode === "admin" ? { ...jobOf([rubric(1)]), evaluators: [] } : jobOf([rubric(1)])));
        const { unmount } = render(<AnnotationJobView token="tok" mode={mode} />);
        await screen.findByTestId("ticket-pane");
        expect(screen.queryByTestId("ticket-panel-head")).not.toBeInTheDocument();
        expect(screen.queryByTestId("ticket-context")).not.toBeInTheDocument();
        unmount();
      }
      fetchMock.mockResolvedValue(jsonResponse(jobOf([rubric(1)])));
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(document.querySelector('[data-tutorial="job-progress"]')).toBeNull();
      expect(document.querySelector('[data-tutorial="job-question"]')).toBeNull();
      expect(screen.getByTestId("question-stages")).toBeInTheDocument();
      expect(screen.getAllByRole("radiogroup").map((g) => g.getAttribute("aria-label"))).toEqual(["Correctness", "Quality"]);
    });

    describe("the header", () => {
      const NAME = "Weekly review 21 Sep 2026 to 29 Nov 2026 (ticket view v3)";

      it("shows a rubric ticket job's name without its trailing (ticket view ...)", async () => {
        fetchMock.mockResolvedValue(jsonResponse(jobOf([rubric(1)], {}, NAME)));
        render(<AnnotationJobView token="tok" mode="public" />);
        const h1 = await screen.findByRole("heading", { level: 1 });
        expect(h1).toHaveTextContent(/^Weekly review 21 Sep 2026 to 29 Nov 2026$/);
        expect(h1).not.toHaveTextContent("ticket view");
      });

      it("sets that header in the page's own sans-serif at a clear weight, not the display serif", async () => {
        fetchMock.mockResolvedValue(jsonResponse(jobOf([rubric(1)], {}, NAME)));
        render(<AnnotationJobView token="tok" mode="public" />);
        const h1 = await screen.findByRole("heading", { level: 1 });
        expect(h1.className).not.toContain(NOORA_DISPLAY);
        expect(h1).toHaveClass("font-semibold");
        expect(screen.getByTestId("review-topbar")).toContainElement(h1);
      });

      it("keeps that header to one line in the top row, and leaves it out of the top row on a phone, where the welcome carries the whole name", async () => {
        window.localStorage.removeItem(TOUR_SEEN_KEY);
        fetchMock.mockResolvedValue(jsonResponse(jobOf([rubric(1)], {}, NAME)));
        render(<AnnotationJobView token="tok" mode="public" />);
        const h1 = await screen.findByRole("heading", { level: 1 });
        // The top row has no room to wrap a long name: it is cut short from the
        // medium breakpoint up and not drawn below it.
        expect(h1).toHaveClass("truncate", "hidden", "md:block");
        // The welcome is where the whole name can be read, wrapping as it needs to.
        const welcome = screen.getByRole("heading", { level: 2, name: "Weekly review 21 Sep 2026 to 29 Nov 2026" });
        expect(welcome).toHaveClass("break-words");
        expect(welcome).not.toHaveClass("truncate");
      });

      it("leaves the name alone on a ticket job without a summary or profile (Safety Review), in the same top row and face as any ticket job", async () => {
        fetchMock.mockResolvedValue(jsonResponse(jobOf([withoutNotes(1)], {}, NAME)));
        render(<AnnotationJobView token="tok" mode="public" />);
        const h1 = await screen.findByRole("heading", { level: 1 });
        expect(h1).toHaveTextContent(NAME);
        // Every ticket job a labeller answers now has the one top row, so the
        // display face is no longer used here.
        expect(screen.getByTestId("review-topbar")).toContainElement(h1);
        expect(h1.className).not.toContain(NOORA_DISPLAY);
        expect(h1).toHaveClass("truncate", "font-semibold");
      });

      it("leaves the name of any other kind of job as it is", async () => {
        fetchMock.mockResolvedValue(jsonResponse(jobResponse({ task: { uuid: "task-1", name: NAME, type: "llm" } })));
        render(<AnnotationJobView token="tok" mode="public" />);
        await screen.findByText("Correctness");
        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(NAME);
      });

      it("does not rename anything it sent or received: the task name in the data is the full one", async () => {
        const body = jobOf([rubric(1)], {}, NAME);
        fetchMock.mockResolvedValue(jsonResponse(body));
        render(<AnnotationJobView token="tok" mode="public" />);
        await screen.findByRole("heading", { level: 1 });
        expect((body.task as { name: string }).name).toBe(NAME);
        expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit)?.method === "GET")).toBe(true);
      });
    });
  });
  describe("saving as the answers are given", () => {
    const second = { ...ticketItem, id: 2, uuid: "ticket-2", payload: { ...ticketItem.payload, name: "t-2" } };
    const jobWith = (evs: unknown[], list: unknown[] = [ticketItem]) =>
      jobResponse({ task: { uuid: "task-1", name: "Tickets", type: "conversation" }, items: list, evaluators: evs });
    const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
    const bodyOf = (n: number) => JSON.parse((posts()[n][1] as RequestInit).body as string);
    // Every read answers with the job, every save with the given result.
    const serve = (job: unknown, save: () => Promise<Response> | Response) =>
      fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
        init?.method === "POST" ? Promise.resolve(save()) : Promise.resolve(jsonResponse(job)),
      );
    const saved = () => jsonResponse({ saved: [], count: 1, status: "pending" });

    it("saves a pick on its own, says so, and clears it when the picked option is tapped again", async () => {
      serve(jobWith([evaluators[0]]), saved);
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      const status = screen.getByTestId("save-status");
      expect(within(status).getByText("Saves as you go")).toBeInTheDocument();
      await answer(user, "Correctness", "Correct");
      expect(screen.getByRole("radio", { name: "Correct" })).toHaveAttribute("aria-checked", "true");
      await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
      expect(bodyOf(0)).toEqual({ item_id: "ticket-1", annotations: [{ evaluator_id: "ev-1", value: { value: true } }] });
      expect(await within(status).findByText("Saved")).toBeInTheDocument();
      await expectCaseRow(user, "Case 1, completed");
      expect(screen.getByTestId("case-switcher")).toHaveAccessibleName(/^Case 1 of 1, 1 done\./);

      await answer(user, "Correctness", "Correct");
      expect(screen.getByRole("radio", { name: "Correct" })).toHaveAttribute("aria-checked", "false");
      await waitFor(() => expect(posts()).toHaveLength(2), { timeout: 3000 });
      expect(bodyOf(1).annotations).toEqual([{ evaluator_id: "ev-1", value: null }]);
    });

    describe("a ticket whose two responses are the same", () => {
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
      const noteRow = (label: string, content: string) => ({ role: "note", label, kind: "note", content, at_ist: "2026-11-16 19:02:00", ts: Date.UTC(2026, 10, 16, 13, 32, 0) });
      const withResponses = (one: string, two: string) => ({
        ...ticketItem,
        payload: { ...ticketItem.payload, transcript: [...ticketItem.payload.transcript, noteRow("Response 1", one), noteRow("Response 2", two)] },
      });
      const run = async (item: unknown, evs = rubric) => {
        serve(jobWith(evs, [item]), saved);
        const user = setupUser();
        render(<AnnotationJobView token="tok" mode="public" />);
        await screen.findByTestId("ticket-pane");
        return user;
      };

      it("asks the response question once and saves it for both, with the note on the comparison", async () => {
        const user = await run(withResponses("Rest and drink water", "Rest and drink water"));
        // One stage stands for both responses, and it is the only stage.
        expect(screen.getByRole("radiogroup", { name: "Response – Clinical accuracy" })).toBeInTheDocument();
        expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
        expect(screen.getByTestId("stage-title")).toHaveTextContent("The response");
        expect(within(screen.getByRole("navigation", { name: "Steps of this case" })).getAllByRole("button")).toHaveLength(1);
        expect(stageTab("Response 2")).not.toBeInTheDocument();
        expect(stageTab("Compare the responses")).not.toBeInTheDocument();
        expect(screen.queryByRole("radiogroup", { name: "Response 2 – Clinical accuracy" })).not.toBeInTheDocument();
        expect(screen.queryByText("Clinical preference between responses")).not.toBeInTheDocument();
        expect(screen.getByTestId("shared-note")).toHaveTextContent(/^Both responses are exactly the same, so you answer once$/);
        // Nothing to switch on: the two are the same already.
        expect(screen.queryByTestId("merge-switch")).not.toBeInTheDocument();
        await user.click(screen.getByRole("radio", { name: "Correct" }));
        await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
        expect(bodyOf(0).annotations).toEqual(
          expect.arrayContaining([
            { evaluator_id: "r1", value: { value: true } },
            { evaluator_id: "r2", value: { value: true } },
            { evaluator_id: "cmp", value: { value: true, reasoning: "Exact same response so cant be compared" } },
          ]),
        );
      });

      it("copies a cleared answer and a reason to the second response too", async () => {
        const user = await run(withResponses("Same", "Same"));
        await user.click(screen.getByRole("radio", { name: "Correct" }));
        await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
        await user.click(screen.getByRole("radio", { name: "Correct" }));
        await waitFor(() => expect(posts()).toHaveLength(2), { timeout: 3000 });
        expect(bodyOf(1).annotations).toEqual(expect.arrayContaining([{ evaluator_id: "r1", value: null }, { evaluator_id: "r2", value: null }]));
      });

      it("asks every question as usual when the responses differ", async () => {
        const user = await run(withResponses("Rest", "Drink water"));
        // Only the open stage lists its questions; the others are a tab each.
        expect(screen.getByRole("radiogroup", { name: "Response 1 – Clinical accuracy" })).toBeInTheDocument();
        expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
        expect(stageTab("Response 1")).toHaveAttribute("aria-current", "step");
        expect(stageTab("Response 2")).toBeInTheDocument();
        expect(stageTab("Compare the responses")).toBeInTheDocument();
        expect(screen.queryByRole("radiogroup", { name: "Response – Clinical accuracy" })).not.toBeInTheDocument();
        expect(screen.queryByTestId("shared-note")).not.toBeInTheDocument();
        // Each of the other two stages asks its own question.
        await user.click(stageTab("Response 2") as HTMLElement);
        expect(screen.getByRole("radiogroup", { name: "Response 2 – Clinical accuracy" })).toBeInTheDocument();
        await user.click(stageTab("Compare the responses") as HTMLElement);
        expect(screen.getByRole("radiogroup", { name: "Clinical preference between responses" })).toBeInTheDocument();
      });

      it("does not require the comparison when its rubric has no row for the same response", async () => {
        const plain = [rubric[0], rubric[1], ev("cmp", "Clinical preference between responses")];
        const user = await run(withResponses("Same", "Same"), plain);
        await user.click(screen.getByRole("radio", { name: "Correct" }));
        await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
        const sent = bodyOf(0).annotations.map((a: { evaluator_id: string }) => a.evaluator_id);
        expect(sent).toEqual(expect.arrayContaining(["r1", "r2"]));
        expect(sent).not.toContain("cmp");
        await expectCaseRow(user, "Case 1, completed");
      });
    });

    it("saves a case that is only partly answered", async () => {
      serve(jobWith(evaluators), saved);
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      await answer(user, "Correctness", "Correct");
      await waitFor(() => expect(posts()).toHaveLength(1), { timeout: 3000 });
      expect(bodyOf(0).annotations).toHaveLength(1);
      await expectCaseRow(user, "Case 1, in progress");
    });

    it("says when a save failed, keeps the answer, and saves again on Try again", async () => {
      let ok = false;
      serve(jobWith([evaluators[0]]), () => (ok ? saved() : jsonResponse({}, 500)));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      const status = screen.getByTestId("save-status");
      await answer(user, "Correctness", "Correct");
      expect(await within(status).findByText(/^Not saved\./, undefined, { timeout: 3000 })).toBeInTheDocument();
      expect(status).toHaveAttribute("data-status", "error");
      // The answer is still the picked one.
      expect(screen.getByRole("radio", { name: "Correct" })).toHaveAttribute("aria-checked", "true");
      // The same edit is not tried again on its own.
      await new Promise((r) => setTimeout(r, 900));
      expect(posts()).toHaveLength(1);
      ok = true;
      await user.click(within(status).getByRole("button", { name: "Try again" }));
      expect(await within(status).findByText("Saved")).toBeInTheDocument();
      expect(posts()).toHaveLength(2);
      expect(bodyOf(1).annotations).toEqual([{ evaluator_id: "ev-1", value: { value: true } }]);
      expect(within(status).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    });

    it("treats a dropped connection as a failed save", async () => {
      fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
        init?.method === "POST" ? Promise.reject(new Error("offline")) : Promise.resolve(jsonResponse(jobWith([evaluators[0]]))),
      );
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      await user.click(screen.getByRole("radio", { name: "Correct" }));
      expect(await screen.findByText(/^Not saved\./, undefined, { timeout: 3000 })).toBeInTheDocument();
    });

    it("saves an answer whose reason is required, and keeps the case unfinished until the reason is written", async () => {
      serve(jobWith([{ ...evaluators[0], reasoning_mode: "required" }]), saved);
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      await user.click(screen.getByRole("radio", { name: "Correct" }));
      expect(await screen.findByText("Saved. A reason is needed", undefined, { timeout: 3000 })).toBeInTheDocument();
      expect(bodyOf(0).annotations).toEqual([{ evaluator_id: "ev-1", value: { value: true } }]);
      expect(screen.getByTestId("save-status")).toHaveAttribute("data-status", "reason");
      await expectCaseRow(user, "Case 1, in progress");

      await user.type(screen.getByRole("textbox", { name: "Reason (required)" }), "It is right");
      await waitFor(() => expect(posts()).toHaveLength(2), { timeout: 3000 });
      expect(bodyOf(1).annotations).toEqual([{ evaluator_id: "ev-1", value: { value: true, reasoning: "It is right" } }]);
      await expectCaseRow(user, "Case 1, completed");
      expect(within(screen.getByTestId("save-status")).getByText("Saved")).toBeInTheDocument();
    });

    it("moves on with the Next case button after the last stage, saving first, and never blocks on a failed save", async () => {
      serve(jobWith([evaluators[0]], [ticketItem, second]), () => jsonResponse({}, 500));
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      await expectOpenCase(1, 2);
      await answer(user, "Correctness", "Correct");
      // The main button moves through the stages first, then on to the next case.
      const main = () => screen.getByTestId("primary-action");
      expect(main()).toHaveTextContent("Continue");
      await user.click(main());
      expect(screen.getByTestId("review-view")).toBeInTheDocument();
      expect(main()).toHaveTextContent("Next case");
      await user.click(main());
      await expectOpenCase(2, 2);
      expect(posts().length).toBeGreaterThanOrEqual(1);
      // The next case opens on its own first stage, nothing answered, and the last case has no Next case.
      expect(screen.getByRole("radio", { name: "Correct" })).toHaveAttribute("aria-checked", "false");
      await user.click(main());
      expect(screen.getByTestId("review-view")).toBeInTheDocument();
      expect(screen.queryByTestId("primary-action")).not.toBeInTheDocument();
      expect(screen.getByText("This is the last case")).toBeInTheDocument();
    });

    it("shows every question of a stage at once, and moves with Continue and Back, with no Next question or Previous question", async () => {
      serve(jobWith(evaluators), saved);
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      expect(screen.queryByRole("button", { name: "Next question" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Previous question" })).not.toBeInTheDocument();
      expect(screen.queryByText(/^Question \d+/)).not.toBeInTheDocument();
      // Both questions are answerable together: neither is folded away.
      expect(screen.getByTestId("stage-title")).toHaveTextContent("Questions");
      expect(within(screen.getByRole("radiogroup", { name: "Correctness" })).getByRole("radio", { name: "Correct" })).toBeInTheDocument();
      expect(within(screen.getByRole("radiogroup", { name: "Quality" })).getByRole("radio", { name: "3" })).toBeInTheDocument();
      // The first stage has nowhere to go back to.
      expect(screen.queryByTestId("stage-back")).not.toBeInTheDocument();

      await user.click(screen.getByTestId("primary-action"));
      expect(screen.getByTestId("review-view")).toBeInTheDocument();
      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
      await user.click(screen.getByTestId("stage-back"));
      expect(screen.queryByTestId("review-view")).not.toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Correct" })).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "3" })).toBeInTheDocument();
    });

    it("opens a case that is already fully answered on the review, and any other on its first stage with something left", async () => {
      const done = { uuid: "a1", job_id: "job-1", item_id: "ticket-1", evaluator_id: "ev-1", value: { value: true }, created_at: "", updated_at: "" };
      serve({ ...jobWith([evaluators[0]], [ticketItem, second]), annotations: [done] }, saved);
      const user = setupUser();
      render(<AnnotationJobView token="tok" mode="public" />);
      await screen.findByTestId("ticket-pane");
      // The job opens on its first case with anything left, on that case's first stage.
      await expectOpenCase(2, 2);
      expect(screen.queryByTestId("review-view")).not.toBeInTheDocument();
      expect(screen.getByRole("radiogroup", { name: "Correctness" })).toBeInTheDocument();
      // Going back to the finished case lands on its review, which offers the way on.
      await user.click(screen.getByTestId("case-prev"));
      await expectOpenCase(1, 2);
      expect(await screen.findByTestId("review-view")).toBeInTheDocument();
      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
      expect(screen.getByTestId("primary-action")).toHaveTextContent("Next case");
      await user.click(screen.getByTestId("primary-action"));
      await expectOpenCase(2, 2);
      expect(screen.queryByTestId("review-view")).not.toBeInTheDocument();
      expect(screen.getByRole("radiogroup", { name: "Correctness" })).toBeInTheDocument();
    });
  });

});
