import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { cidToText } from "@/lib/museum/onchain/cid";
import { familyOf } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { profileVersionNumbers } from "@/lib/museum/onchain/profile";
import type { RegistryRelease } from "@/lib/museum/onchain/registry";
import { recordsInRelease } from "@/lib/museum/onchain/releases";
import {
  CopyValue,
  FactList,
  formatCount,
  formatUtcDateTime,
  SectionHeading,
  TEXT_LINK,
} from "./OnchainParts";

const locale = DEFAULT_LOCALE;
const MUSEUM_REPOSITORY =
  "https://github.com/6529-Collections/6529networkmuseum";
const NO_COMMIT = /^0x0*$/u;

function releaseContents(
  records: number,
  texts: number,
  indexFiles: number | null,
  isSealed: boolean
): string {
  if (records === 0 && texts === 0) {
    // A release that names only a file index says so, open or sealed.
    if (indexFiles !== null) {
      return t(locale, "museum.onchain.releases.contentsIndex", {
        files: formatCount(indexFiles),
      });
    }
    // A release opened a moment ago, before its first record.
    if (!isSealed) return t(locale, "museum.onchain.releases.contentsNone");
  }
  if (texts === 0) {
    return t(
      locale,
      records === 1
        ? "museum.onchain.releases.contentsRecordsOne"
        : "museum.onchain.releases.contentsRecords",
      { records: formatCount(records) }
    );
  }
  if (records === 0) {
    return t(
      locale,
      texts === 1
        ? "museum.onchain.releases.contentsTextsOne"
        : "museum.onchain.releases.contentsTexts",
      { texts: formatCount(texts) }
    );
  }
  // The same words as the summary and the checks: texts are records too.
  return t(
    locale,
    texts === 1
      ? "museum.onchain.index.recordsWithOneText"
      : "museum.onchain.index.recordsWithTexts",
    { total: formatCount(records + texts), texts: formatCount(texts) }
  );
}

/** "Gives 589 records a new version, in profile version 1.2." */
function renewedLine(count: number, versions: readonly string[]): string {
  // No verified record to read the profile from: say only how many.
  if (versions.length === 0) {
    return t(
      locale,
      count === 1
        ? "museum.onchain.releases.changeRenewedPlainOne"
        : "museum.onchain.releases.changeRenewedPlain",
      { count: formatCount(count) }
    );
  }
  return t(
    locale,
    count === 1
      ? "museum.onchain.releases.changeRenewedOne"
      : "museum.onchain.releases.changeRenewed",
    { count: formatCount(count), versions: formatList(locale, [...versions]) }
  );
}

/**
 * What a release changed: the records whose first version it published, and
 * the records it gave a new version, with the profile versions they are in.
 */
function releaseChange(
  view: OnchainMuseumView,
  release: RegistryRelease
): string | null {
  const end = release.firstSequence + release.recordCount;
  const { records } = view.snapshot;
  const added = records.filter(
    (record) =>
      record.firstSequence >= release.firstSequence &&
      record.firstSequence < end
  ).length;
  const renewed = records.filter(
    (record) =>
      record.version.releaseId === release.releaseId &&
      record.version.version > 1
  );
  const parts: string[] = [];
  if (added > 0) {
    parts.push(
      t(
        locale,
        added === 1
          ? "museum.onchain.releases.changeAddedOne"
          : "museum.onchain.releases.changeAdded",
        { count: formatCount(added) }
      )
    );
  }
  if (renewed.length > 0) {
    const versions = profileVersionNumbers(
      renewed
        .filter((record) => record.state === "verified")
        .map((record) => record.profile)
    );
    parts.push(renewedLine(renewed.length, versions));
  }
  return parts.length === 0 ? null : parts.join(" ");
}

/**
 * The registry's releases: the records each holds (a release keeps counting
 * the subjects it first published after a later release supersedes them),
 * whether it is sealed, and its manifest, file index and source commit.
 */
export function Releases({ view }: Readonly<{ view: OnchainMuseumView }>) {
  const { releases } = view.snapshot.registry;
  return (
    <section aria-labelledby="releases" className="tw-mb-12">
      <SectionHeading id="releases">
        {t(locale, "museum.onchain.releases.heading")}
      </SectionHeading>
      <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {t(locale, "museum.onchain.releases.intro")}
      </p>
      <ol className="tw-m-0 tw-mt-5 tw-grid tw-list-none tw-gap-4 tw-p-0 lg:tw-grid-cols-2">
        {releases.map((release) => {
          const records = recordsInRelease(view.snapshot.records, release);
          const change = releaseChange(view, release);
          const texts = records.filter(
            (record) => familyOf(record) === "PRV_DOCUMENT"
          ).length;
          const earlier = releases.find(
            (other) =>
              release.manifestCid !== "0x" &&
              other.releaseId < release.releaseId &&
              other.manifestCid.toLowerCase() ===
                release.manifestCid.toLowerCase()
          );
          const commit = release.sourceCommit.slice(2);
          return (
            <li
              key={release.releaseId}
              className="tw-min-w-0 tw-rounded-2xl tw-border tw-border-solid tw-border-white/10 tw-p-5"
            >
              <h3 className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50">
                {t(locale, "museum.onchain.releases.item", {
                  id: release.releaseId,
                })}
              </h3>
              <p className="tw-m-0 tw-mt-1 tw-text-base tw-text-iron-200">
                {releaseContents(
                  records.length - texts,
                  texts,
                  view.snapshot.media.index.releaseId === release.releaseId
                    ? view.snapshot.media.index.fileCount
                    : null,
                  release.isSealed
                )}
                {view.snapshot.source === "fixture" ? null : (
                  <>
                    {" · "}
                    {release.isSealed
                      ? t(locale, "museum.onchain.releases.sealed", {
                          date: formatUtcDateTime(release.sealedAt),
                        })
                      : t(locale, "museum.onchain.releases.open")}
                  </>
                )}
              </p>
              {change === null ? null : (
                <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-300">
                  {change}
                </p>
              )}
              {earlier === undefined ? null : (
                <p className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-300">
                  {t(locale, "museum.onchain.releases.sameManifest", {
                    id: earlier.releaseId,
                  })}
                </p>
              )}
              <div className="tw-mt-4">
                <FactList
                  facts={[
                    ...(release.manifestCid === "0x"
                      ? []
                      : [
                          {
                            label: t(
                              locale,
                              "museum.onchain.releases.manifest"
                            ),
                            value: (
                              <>
                                <CopyValue
                                  value={cidToText(release.manifestCid)}
                                  field={t(
                                    locale,
                                    "museum.onchain.releases.manifest"
                                  )}
                                  href={`https://media.6529.io/ipfs/${cidToText(release.manifestCid)}`}
                                />
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.manifestHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                    ...(release.rootCid === "0x"
                      ? []
                      : [
                          {
                            label: t(locale, "museum.onchain.releases.rootCid"),
                            value: (
                              <>
                                <CopyValue
                                  value={cidToText(release.rootCid)}
                                  field={t(
                                    locale,
                                    "museum.onchain.releases.rootCid"
                                  )}
                                  href={`https://media.6529.io/ipfs/${cidToText(release.rootCid)}`}
                                />
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.rootCidHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                    ...(NO_COMMIT.test(release.sourceCommit)
                      ? []
                      : [
                          {
                            label: t(
                              locale,
                              "museum.onchain.releases.sourceCommit"
                            ),
                            value: (
                              <>
                                <a
                                  href={`${MUSEUM_REPOSITORY}/commit/${commit}`}
                                  rel="noreferrer"
                                  className={TEXT_LINK}
                                >
                                  <code className="tw-font-mono tw-text-[0.8125rem]">
                                    {commit.slice(0, 12)}
                                  </code>
                                </a>
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.sourceCommitHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
