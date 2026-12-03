/**
 * The links on an annotator's Jobs tab. Each job carries its own task id, so a job for the week-1 ticket review task gets the
 * temporary address and any other job keeps the address of the page. The page chrome is stubbed.
 */
import React from "react";
import { render, screen } from "@/test-utils";

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  usePathname: () => "/human-alignment/annotators/ann-1",
  useSearchParams: () => new URLSearchParams("tab=jobs"),
  useParams: () => ({ uuid: "ann-1" }),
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

const TASK = "6c0d851b-fda2-4690-a921-b71d7f538199";
const HOST = "https://calibrate-frontend-ngj13hhor-tech-noorahealths-projects.vercel.app";
const job = (n: number, task_id: string) => ({
  uuid: `job-${n}`,
  task_id,
  task_name: `Task ${n}`,
  public_token: `tok_${n}`,
  status: "pending",
  created_at: "2026-11-30T00:00:00Z",
  completed_at: null,
  item_count: 30,
  completed_item_count: 0,
});

jest.mock("../../../../../../lib/api", () => ({
  ...jest.requireActual("../../../../../../lib/api"),
  apiClient: () =>
    Promise.resolve({
      annotator: { uuid: "ann-1", name: "Asha" },
      stats: { current_agreement: null, pair_count: 0, jobs_count: 2, kappa_by_kind: [] },
      jobs: [job(1, TASK), job(2, "t-other")],
    }),
}));

import AnnotatorDetailPage from "../page";

it("uses the temporary address only for the job of the week-1 ticket review task", async () => {
  render(<AnnotatorDetailPage />);
  expect(await screen.findByText(`${HOST}/annotate-job/tok_1`)).toBeInTheDocument();
  expect(screen.getByText(`${window.location.origin}/annotate-job/tok_2`)).toBeInTheDocument();
  expect(screen.queryByText(`${HOST}/annotate-job/tok_2`)).toBeNull();
});
