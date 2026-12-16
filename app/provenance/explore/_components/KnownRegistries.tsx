import "@/i18n/namespaces/provenance-explorer";
import {
  INDEPENDENT_REGISTRIES,
  KNOWN_REGISTRIES,
  type IndependentRegistry,
  type KnownRegistry,
} from "@/lib/provenance-site/knownRegistries";
import { presetFor } from "@/lib/provenance-site/networks";
import { CARD, H2, LINK, SMALL } from "../../_components/ui";
import { tr } from "./explorerText";

const ITEM =
  "tw-flex tw-w-full tw-flex-col tw-items-start tw-gap-1 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-3 tw-text-left focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

type Selection = Readonly<{
  current: { chainId: number; registry: string } | null;
  onOpen: (known: KnownRegistry) => void;
}>;

export default function KnownRegistries(props: Selection) {
  return (
    <>
      <RegistryGroup
        {...props}
        headingId="explorer-known-heading"
        heading={tr("provenance.explorer.known.heading")}
        intro={tr("provenance.explorer.known.intro")}
        registries={KNOWN_REGISTRIES}
      />
      <RegistryGroup
        {...props}
        headingId="explorer-independent-heading"
        heading={tr("provenance.explorer.independent.heading")}
        intro={tr("provenance.explorer.independent.intro")}
        registries={INDEPENDENT_REGISTRIES}
      />
    </>
  );
}

function RegistryGroup({
  current,
  onOpen,
  headingId,
  heading,
  intro,
  registries,
}: Selection &
  Readonly<{
    headingId: string;
    heading: string;
    intro: string;
    registries: readonly (KnownRegistry | IndependentRegistry)[];
  }>) {
  return (
    <section
      aria-labelledby={headingId}
      className={`${CARD} tw-flex tw-flex-col tw-gap-3`}
    >
      <div className="tw-flex tw-flex-col tw-gap-1">
        <h2 id={headingId} className={H2}>
          {heading}
        </h2>
        <p className={SMALL}>{intro}</p>
      </div>
      <ul className="tw-m-0 tw-grid tw-list-none tw-gap-2 tw-p-0 md:tw-grid-cols-2">
        {registries.map((known) => {
          const active =
            current !== null &&
            current.chainId === known.chainId &&
            current.registry.toLowerCase() === known.registry.toLowerCase();
          const network =
            presetFor(known.chainId)?.name ??
            tr("provenance.explorer.known.chain", { chainId: known.chainId });
          return (
            <li
              key={`${known.chainId}:${known.registry}`}
              className="tw-flex tw-min-w-0 tw-flex-col tw-gap-2 only:tw-col-span-full"
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onOpen(known)}
                className={`${ITEM} tw-flex-1 ${
                  active
                    ? "tw-border-primary-400/70 tw-bg-primary-500/10"
                    : "tw-border-white/10 tw-bg-iron-900/40 hover:tw-bg-iron-900"
                }`}
              >
                <span className="tw-text-sm tw-font-semibold tw-text-iron-50">
                  {tr(known.name)}
                </span>
                <span className="tw-text-sm tw-leading-6 tw-text-iron-300">
                  {tr(known.note)}
                </span>
                <span className="tw-break-all tw-font-mono tw-text-xs tw-text-iron-400">
                  {network} · {known.registry}
                </span>
              </button>
              {"operatorUrl" in known && (
                <a
                  href={known.operatorUrl}
                  rel="noreferrer"
                  target="_blank"
                  className={`${LINK} tw-self-start tw-text-sm tw-leading-6`}
                >
                  {tr(known.operatorLabel)}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
