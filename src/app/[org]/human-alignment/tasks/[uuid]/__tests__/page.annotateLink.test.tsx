/**
 * The links on a labelling task's Jobs tab. The task page knows its own id, so a task that is the week-1 ticket review gets the
 * temporary address and any other task keeps the address of the page. The page chrome and the dialogs are stubbed.
 */
import React from "react";
import { render, screen } from "@/test-utils";

const TASK_ID = "6c0d851b-fda2-4690-a921-b71d7f538199";
const HOST = "https://calibrate-frontend-ngj13hhor-tech-noorahealths-projects.vercel.app";
let mockUuid = TASK_ID;

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), prefetch: jest.fn() }),
  usePathname: () => "/human-alignment/tasks/x",
  useSearchParams: () => new URLSearchParams("tab=jobs"),
  useParams: () => ({ uuid: mockUuid }),
  redirect: jest.fn(),
  notFound: jest.fn(),
}));

jest.mock("../../../../../../components/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useHideFloatingButton: () => {},
}));

jest.mock("../../../../../../hooks", () => ({
  ...jest.requireActual("../../../../../../hooks"),
  useAccessToken: () => "test-token",
}));

jest.mock("../../../../../../components/human-labelling/ManageEvaluatorsDialog", () => ({ ManageEvaluatorsDialog: () => null }));
jest.mock("../../../../../../components/human-labelling/AssignAnnotatorsDialog", () => ({ AssignAnnotatorsDialog: () => null }));
jest.mock("../../../../../../components/AddTestDialog", () => ({ AddTestDialog: () => null }));
jest.mock("../../../../../../components/human-labelling/AddLlmGeneralItemsDialog", () => ({ AddLlmGeneralItemsDialog: () => null }));
jest.mock("jspdf", () => ({ jsPDF: class {} }));

const job = (n: number) => ({
  uuid: `job-${n}`,
  task_id: mockUuid,
  annotator_id: `ann-${n}`,
  annotator_name: `Annotator ${n}`,
  public_token: `tok_${n}`,
  status: "pending",
  created_at: "2026-11-30T00:00:00Z",
  completed_at: null,
  item_count: 30,
  completed_item_count: 0,
});

jest.mock("../../../../../../lib/api", () => ({
  ...jest.requireActual("../../../../../../lib/api"),
  apiClient: (endpoint: string) => {
    if (endpoint === `/annotation-tasks/${mockUuid}`) {
      return Promise.resolve({
        uuid: mockUuid,
        name: "A task",
        type: "conversation",
        evaluators: [],
        items: [],
        jobs: [job(1), job(2)],
      });
    }
    if (endpoint.endsWith("/agreement")) {
      return Promise.resolve({ human_human: { current: null, pair_count: 0 }, evaluators_with_humans: { current: null, pair_count: 0 }, evaluators: [] });
    }
    if (endpoint.includes("/summary")) {
      return Promise.resolve({ items: [], rows: [], evaluators: [], annotators: [], pagination: { total: 0, limit: 50, offset: 0 } });
    }
    if (endpoint.endsWith("/evaluator-runs")) return Promise.resolve({ runs: [], evaluators: [] });
    return Promise.resolve([]);
  },
}));

import LabellingTaskPage from "../page";

it("uses the temporary address for every job of the week-1 ticket review task", async () => {
  mockUuid = TASK_ID;
  render(<LabellingTaskPage />);
  expect(await screen.findByText(`${HOST}/annotate-job/tok_1`)).toBeInTheDocument();
  expect(screen.getByText(`${HOST}/annotate-job/tok_2`)).toBeInTheDocument();
  expect(screen.queryByText(`${window.location.origin}/annotate-job/tok_1`)).toBeNull();
});

it("keeps the address of the page for any other task", async () => {
  mockUuid = "t-1";
  render(<LabellingTaskPage />);
  expect(await screen.findByText(`${window.location.origin}/annotate-job/tok_1`)).toBeInTheDocument();
  expect(screen.getByText(`${window.location.origin}/annotate-job/tok_2`)).toBeInTheDocument();
  expect(document.body.textContent).not.toContain(".vercel.app");
});
