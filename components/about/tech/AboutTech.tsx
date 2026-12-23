import Link from "next/link";

import TechIndex from "./TechIndex";
import { ReportLabel, ReportCount } from "./TechReportControls";
import {
  FOLLOW_THE_REPO_WAVE_URL,
  TECH_PR_REPORTS,
  TECH_WEEKLY_PR_REPORT,
  getTechReportTotal,
} from "./reports";

export default function AboutTech() {
  return (
    <TechIndex
      followTheRepoHref={FOLLOW_THE_REPO_WAVE_URL}
      latestReportSlug={TECH_WEEKLY_PR_REPORT.slug}
    >
      <div className="tw-overflow-hidden tw-rounded-xl tw-bg-iron-950 tw-ring-1 tw-ring-inset tw-ring-white/10">
        <ul className="tw-m-0 tw-list-none tw-p-0">
          {TECH_PR_REPORTS.map((report) => (
            <li
              className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 last:tw-border-b-0"
              key={report.slug}
            >
              <article className="tw-grid tw-gap-0 md:tw-grid-cols-[minmax(0,1fr)_12rem]">
                <div lang="en-US" className="tw-p-[21px]">
                  <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.1em] tw-text-iron-400">
                    {report.dateLabel}
                  </p>
                  <h3 className="tw-m-0 tw-mt-[13px] tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50 sm:tw-text-lg">
                    <Link
                      href={`/about/tech/${report.slug}`}
                      className="hover:tw-text-primary-200 tw-rounded-sm tw-text-iron-50 tw-no-underline focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950"
                    >
                      {report.title}
                    </Link>
                  </h3>
                  <p className="tw-m-0 tw-mt-[13px] tw-text-sm tw-leading-6 tw-text-iron-400">
                    {report.description}
                  </p>
                </div>
                <div className="tw-flex tw-flex-col tw-justify-center tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-bg-iron-900/30 tw-p-[21px] md:tw-border-l md:tw-border-t-0">
                  <p className="tw-m-0 tw-text-3xl tw-font-semibold tw-tabular-nums tw-leading-none tw-text-iron-50">
                    <ReportCount value={getTechReportTotal(report)} />
                  </p>
                  <p className="tw-m-0 tw-mt-[13px] tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.1em] tw-text-iron-400">
                    <ReportLabel name="prsCovered" />
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </TechIndex>
  );
}
