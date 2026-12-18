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

// The real list owns its own filter panel; this stand-in only reports what the
// view hands it and lets a test change the filters the way the panel would.
jest.mock("../TicketCaseList", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react");
  return {
    TicketCaseList: (props: {
      shown: { uuid: string }[];
      rows: { uuid: string }[];
      filters: {
        countries: string[];
        flags: string[];
        status: string;
      };
      onFiltersChange: (f: unknown) => void;
    }) => {
      const toggle = (key: "countries" | "flags", value: string) => () => {
        const list = props.filters[key];
        props.onFiltersChange({
          ...props.filters,
          [key]: list.includes(value)
            ? list.filter((v) => v !== value)
            : [...list, value],
        });
      };
      const btn = (label: string, onClick: () => void) =>
        React.createElement("button", { key: label, onClick }, label);
      return React.createElement(
        "div",
        {
          "data-testid": "mock-case-list",
          "data-shown": props.shown.map((r) => r.uuid).join(","),
          "data-rows": String(props.rows.length),
        },
        btn("India", toggle("countries", "India")),
        btn("Nepal", toggle("countries", "Nepal")),
        btn("Mars", toggle("countries", "Mars")),
        btn("Emergency", toggle("flags", "emergency")),
        btn("Escalated", toggle("flags", "escalated")),
        btn("Unfinished", () =>
          props.onFiltersChange({ ...props.filters, status: "unfinished" }),
        ),
      );
    },
  };
});

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

const evaluator = {
  uuid: "ev-1",
  name: "Correctness",
  description: "Is the answer right",
  evaluator_type: "custom",
  output_type: "binary" as const,
};

type Spec = {
  n: number;
  country: string;
  emergencyAt?: string; // UTC time of the emergency tag
  escalatedAt?: string; // IST time of the escalation
};

function ticket(spec: Spec) {
  const metadata = [
    { key: "Language", value: "hindi" },
    { key: "Country", value: spec.country },
    { key: "Opened", value: "2026-11-16 19:00:00" },
    { key: "Closed", value: "2026-11-16 20:00:00" },
  ];
  if (spec.escalatedAt) metadata.push({ key: "Escalated", value: spec.escalatedAt });
  return {
    id: spec.n,
    uuid: `ticket-${spec.n}`,
    task_id: "task-1",
    payload: {
      name: `t-${spec.n}`,
      transcript: [
        {
          role: "user",
          label: "User",
          kind: "message",
          content: `Question of case ${spec.n}`,
          at_ist: "2026-11-16 19:01:00",
          ts: Date.UTC(2026, 10, 16, 13, 31, 0),
          ...(spec.emergencyAt ? { emergency_tag: true } : {}),
        },
      ],
    },
    metadata,
    created_at: "2024-01-01",
    deleted_at: null,
  };
}

// t-1 India, t-2 Nepal, t-3 India, t-4 Nepal with the emergency tag only,
// t-5 India with the tag and escalated, t-6 India with the tag and escalated.
const SPECS: Spec[] = [
  { n: 1, country: "India" },
  { n: 2, country: "Nepal" },
  { n: 3, country: "India" },
  { n: 4, country: "Nepal", emergencyAt: "x" },
  { n: 5, country: "India", emergencyAt: "x", escalatedAt: "2026-11-16 19:30:00" },
  { n: 6, country: "India", emergencyAt: "x", escalatedAt: "2026-11-16 18:30:00" },
];

function job(items: unknown[], type = "conversation") {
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
    task: { uuid: "task-1", name: "Tickets", type },
    evaluators: [evaluator],
    items,
    annotations: [],
    read_only: false,
  };
}

let fetchMock: jest.Mock;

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

const open = async (items = SPECS.map(ticket)) => {
  fetchMock.mockImplementation((_u: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? jsonResponse({ saved: [], count: 1, status: "pending" })
        : jsonResponse(job(items)),
    ),
  );
  const user = setupUser();
  render(<AnnotationJobView token="tok" mode="public" />);
  await screen.findByTestId("ticket-pane");
  return user;
};

type User = ReturnType<typeof setupUser>;

/** The list lives in a drawer the top bar opens; nothing of it is in the page until then. */
const openCases = async (user: User) => {
  if (!screen.queryByTestId("case-drawer")) await user.click(screen.getByTestId("case-switcher"));
  return screen.getByTestId("mock-case-list");
};
const closeCases = async (user: User) => {
  if (screen.queryByTestId("case-drawer")) await user.click(screen.getByTestId("case-drawer-close"));
  expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
};
/** Changes one filter the way the panel inside the drawer would, and leaves the drawer open. */
const pick = async (user: User, name: string) => {
  const list = await openCases(user);
  await user.click(within(list).getByRole("button", { name }));
};
/** The cases the page hands the list, read with the drawer open. */
const shown = () => screen.getByTestId("mock-case-list").getAttribute("data-shown");
const expectOpen = (n: number) =>
  expect(screen.getByTestId("ticket-pane")).toHaveTextContent(`Question of case ${n}`);
/** Where the top bar says the reader is, among the cases in play. */
const expectPosition = (text: string) =>
  expect(screen.getByTestId("case-switcher-long")).toHaveTextContent(text);
const nextBtn = () => screen.getByTestId("case-next");
const prevBtn = () => screen.getByTestId("case-prev");

describe("AnnotationJobView case list filters on a ticket job", () => {
  it("hands the list every case until a filter is set", async () => {
    const user = await open();
    // Nothing of the list is drawn until the drawer is opened.
    expect(screen.queryByTestId("mock-case-list")).not.toBeInTheDocument();
    expectPosition("Case 1 of 6");
    await openCases(user);
    expect(shown()).toBe("ticket-1,ticket-2,ticket-3,ticket-4,ticket-5,ticket-6");
    expect(screen.getByTestId("mock-case-list")).toHaveAttribute("data-rows", "6");
  });

  it("steps only through the chosen country and stops at its last case", async () => {
    const user = await open();
    await pick(user, "India");
    expect(shown()).toBe("ticket-1,ticket-3,ticket-5,ticket-6");
    await closeCases(user);
    expectPosition("Case 1 of 4");
    expect(prevBtn()).toBeDisabled();
    await user.click(nextBtn());
    expectOpen(3);
    expectPosition("Case 2 of 4");
    await user.click(nextBtn());
    expectOpen(5);
    await user.click(nextBtn());
    expectOpen(6);
    expectPosition("Case 4 of 4");
    expect(nextBtn()).toBeDisabled();
    await user.click(prevBtn());
    expectOpen(5);
  });

  it("shows the union of two ticked countries and keeps the arrows inside it", async () => {
    const items = [
      ...SPECS,
      { n: 7, country: "Brazil" },
    ].map(ticket);
    const user = await open(items);
    await pick(user, "Nepal");
    await pick(user, "India");
    expect(shown()).toBe("ticket-1,ticket-2,ticket-3,ticket-4,ticket-5,ticket-6");
    await closeCases(user);
    // Ticking Nepal first hid case 1, so case 2 was opened and stays open.
    await waitFor(() => expectOpen(2));
    expectPosition("Case 2 of 6");
    for (const n of [3, 4, 5, 6]) {
      await user.click(nextBtn());
      expectOpen(n);
    }
    // Case 7 is in another country, so the arrows stop at 6.
    expectPosition("Case 6 of 6");
    expect(nextBtn()).toBeDisabled();
    await pick(user, "Nepal");
    expect(shown()).toBe("ticket-1,ticket-3,ticket-5,ticket-6");
  });

  it("keeps only the cases that carry the Emergency flag, and only those that were Escalated", async () => {
    const user = await open();
    await pick(user, "Emergency");
    expect(shown()).toBe("ticket-4,ticket-5,ticket-6");
    // The open case (1) was hidden, so the first case left is opened.
    await waitFor(() => expectOpen(4));
    expectPosition("Case 1 of 3");
    expect(prevBtn()).toBeDisabled();
    await pick(user, "Emergency");
    await pick(user, "Escalated");
    expect(shown()).toBe("ticket-5,ticket-6");
    await waitFor(() => expectOpen(5));
    expectPosition("Case 1 of 2");
    expect(prevBtn()).toBeDisabled();
    expect(nextBtn()).toBeEnabled();
  });

  it("follows the filter with the keyboard", async () => {
    const user = await open();
    await pick(user, "India");
    // The arrows belong to the drawer while it is open, so the case does not change.
    await user.keyboard("{ArrowDown}");
    expectOpen(1);
    await closeCases(user);
    await user.keyboard("{ArrowDown}");
    expectOpen(3);
    await user.keyboard("{ArrowDown}");
    expectOpen(5);
    await user.keyboard("{ArrowUp}");
    expectOpen(3);
  });

  it("opens the first case of the list when a filter hides the open one", async () => {
    const user = await open();
    await pick(user, "Nepal");
    await waitFor(() => expectOpen(2));
    expectPosition("Case 1 of 2");
  });

  it("leaves the open case alone when the filter matches nothing", async () => {
    const user = await open();
    await pick(user, "Mars");
    expect(shown()).toBe("");
    expectOpen(1);
    expect(prevBtn()).toBeDisabled();
    expect(nextBtn()).toBeDisabled();
  });

  it("keeps an answered case in the Unfinished list until another is opened", async () => {
    const user = await open();
    await pick(user, "Unfinished");
    expect(shown()).toBe("ticket-1,ticket-2,ticket-3,ticket-4,ticket-5,ticket-6");
    await closeCases(user);
    await user.click(screen.getByRole("radio", { name: "Correct" }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "POST"),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.getByTestId("save-status")).toHaveTextContent("Saved"));
    // Answered, yet still the open case, so it stays in the list.
    expectOpen(1);
    await openCases(user);
    expect(shown()).toContain("ticket-1");
    await closeCases(user);
    await user.click(nextBtn());
    expectOpen(2);
    await openCases(user);
    await waitFor(() => expect(shown()).toBe("ticket-2,ticket-3,ticket-4,ticket-5,ticket-6"));
    expectPosition("Case 1 of 5");
  });

  it("moves on with Next case after an answer, along the filter", async () => {
    const user = await open();
    await pick(user, "India");
    await closeCases(user);
    await user.click(screen.getByRole("radio", { name: "Correct" }));
    // The one stage of questions, then the review, whose main button moves on.
    expect(screen.getByTestId("primary-action")).toHaveTextContent("Continue");
    await user.click(screen.getByTestId("primary-action"));
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    expect(screen.getByTestId("primary-action")).toHaveTextContent("Next case");
    await user.click(screen.getByTestId("primary-action"));
    await waitFor(() => expectOpen(3));
  });

  it("does not filter a job that holds no tickets: every item is stepped through", async () => {
    const plain = [1, 2, 3].map((n) => ({
      id: n,
      uuid: `item-${n}`,
      task_id: "task-1",
      payload: { name: `Item ${n}`, chat_history: [], agent_response: `reply ${n}` },
      created_at: "2024-01-01",
      deleted_at: null,
    }));
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(job(plain, "llm"))));
    const user = setupUser();
    render(<AnnotationJobView token="tok" mode="public" />);
    await screen.findByText("Case 1 of 3");
    expect(screen.queryByTestId("mock-case-list")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Case 2 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Case 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
