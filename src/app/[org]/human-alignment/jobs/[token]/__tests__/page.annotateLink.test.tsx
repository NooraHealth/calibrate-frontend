/**
 * "Copy job link" on a job's own page. The job reports which task it belongs to once it has loaded, so a job of the week-1 ticket
 * review task copies the temporary address and any other job copies the address of the page. The job view and the page chrome are
 * stubbed.
 */
import React from "react";
import { render, screen, setupUser } from "@/test-utils";

const TASK_ID = "6c0d851b-fda2-4690-a921-b71d7f538199";
const HOST = "https://calibrate-frontend-bnuanop5d-tech-noorahealths-projects.vercel.app";
let mockTaskId = TASK_ID;

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), prefetch: jest.fn() }),
  usePathname: () => "/human-alignment/jobs/tok_job",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ token: "tok_job" }),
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

jest.mock("../../../../../../lib/api", () => ({
  ...jest.requireActual("../../../../../../lib/api"),
  apiClient: () => Promise.resolve({ items: [], evaluators: [] }),
}));

jest.mock("../../../../../../components/human-labelling/AnnotationJobView", () => ({
  ...jest.requireActual("../../../../../../components/human-labelling/AnnotationJobView"),
  AnnotationJobView: ({ onLoaded }: { onLoaded?: (m: unknown) => void }) => {
    React.useEffect(() => {
      onLoaded?.({
        task: { uuid: mockTaskId, name: "A task", type: "conversation" },
        annotator: { uuid: "ann-1", name: "Asha" },
        jobStatus: "pending",
        evaluators: [],
        humanScores: [],
        job: { uuid: "job-1", is_public: false, view_token: null },
      });
    }, [onLoaded]);
    return null;
  },
}));
jest.mock("../../../../../../components/human-labelling/SendForReviewFlow", () => ({ SendForReviewFlow: () => null }));
jest.mock("../../../../../../components/ShareButton", () => ({ ShareButton: () => null }));
jest.mock("../../../../../../components/human-labelling/EvaluatorScoreCards", () => ({
  ...jest.requireActual("../../../../../../components/human-labelling/EvaluatorScoreCards"),
  // the page hands its action buttons (the copy button among them) to this component, so it draws just those
  EvaluatorScoreCards: ({ actions }: { actions?: React.ReactNode }) => <div>{actions}</div>,
}));

import AdminAnnotateJobPage from "../page";

async function copied() {
  const user = setupUser();
  render(<AdminAnnotateJobPage />);
  const spy = jest.spyOn(navigator.clipboard, "writeText");
  await user.click(await screen.findByRole("button", { name: /Copy job link/ }));
  return spy.mock.calls.map((c) => c[0]);
}

it("copies the temporary address for a job of the week-1 ticket review task", async () => {
  mockTaskId = TASK_ID;
  expect(await copied()).toEqual([`${HOST}/annotate-job/tok_job`]);
});

it("copies the address of the page for a job of any other task", async () => {
  mockTaskId = "t-1";
  expect(await copied()).toEqual([`${window.location.origin}/annotate-job/tok_job`]);
});
