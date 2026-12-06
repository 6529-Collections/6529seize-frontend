import "@/i18n/namespaces/provenance-explorer";
import type { Release } from "@/lib/provenance-core/registry";
import { CARD, H2, HINT, MONO, SMALL } from "../../_components/ui";
import { cidText, integer, tr, utcTime } from "./explorerText";

const TH =
  "tw-whitespace-nowrap tw-border-0 tw-border-b tw-border-solid tw-border-white/10 tw-px-3 tw-py-2 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400";
const TD =
  "tw-border-0 tw-border-b tw-border-solid tw-border-white/5 tw-px-3 tw-py-2 tw-align-top tw-text-sm tw-text-iron-100";

/** The registry's newest releases, at most `MAX_RELEASES`, oldest of them first. */
export default function ReleaseTable({
  releases,
  total,
}: Readonly<{ releases: readonly Release[]; total: number }>) {
  return (
    <section
      aria-labelledby="explorer-releases-heading"
      className={`${CARD} tw-flex tw-flex-col tw-gap-3`}
    >
      <h2 id="explorer-releases-heading" className={H2}>
        {tr("provenance.explorer.releases.heading")}
      </h2>
      {releases.length < total ? (
        <p className={HINT}>
          {tr("provenance.explorer.list.newest", {
            shown: integer(releases.length),
            total: integer(total),
          })}
        </p>
      ) : null}
      {total === 0 ? (
        <p className={SMALL}>{tr("provenance.explorer.releases.empty")}</p>
      ) : null}
      {releases.length === 0 ? null : (
        <div
          className="tw-overflow-x-auto"
          role="region"
          aria-labelledby="explorer-releases-heading"
          tabIndex={0}
        >
          <table className="tw-w-full tw-min-w-[44rem] tw-border-collapse">
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.release")}
                </th>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.label")}
                </th>
                <th scope="col" className={`${TH} tw-text-right`}>
                  {tr("provenance.explorer.releases.records")}
                </th>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.state")}
                </th>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.opened")}
                </th>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.sealed")}
                </th>
                <th scope="col" className={TH}>
                  {tr("provenance.explorer.releases.manifest")}
                </th>
              </tr>
            </thead>
            <tbody>
              {releases.map((release) => (
                <tr key={release.releaseId}>
                  <th scope="row" className={`${TD} tw-font-semibold`}>
                    {integer(release.releaseId)}
                  </th>
                  <td className={TD}>
                    {release.label === ""
                      ? tr("provenance.explorer.none")
                      : release.label}
                  </td>
                  <td className={`${TD} tw-text-right tw-tabular-nums`}>
                    {integer(release.recordCount)}
                  </td>
                  <td className={TD}>
                    {tr(
                      release.isSealed
                        ? "provenance.explorer.releases.stateSealed"
                        : "provenance.explorer.releases.stateOpen"
                    )}
                  </td>
                  <td className={TD}>{utcTime(release.openedAt)}</td>
                  <td className={TD}>
                    {release.isSealed
                      ? utcTime(release.sealedAt)
                      : tr("provenance.explorer.none")}
                  </td>
                  <td className={TD}>
                    <span className={MONO}>{cidText(release.manifestCid)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
