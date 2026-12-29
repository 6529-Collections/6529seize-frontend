import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  INDEPENDENT_REGISTRIES,
  KNOWN_REGISTRIES,
  type IndependentRegistry,
  type KnownRegistry,
} from "@/lib/provenance-site/knownRegistries";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import { LINK } from "../../_components/ui";
import { integer } from "./explorerText";

type Selection = Readonly<{
  current: { chainId: number; registry: string } | null;
  onOpen: (known: KnownRegistry) => void;
}>;

const mainnet = KNOWN_REGISTRIES.filter(({ chainId }) => chainId === 1);
const tests = KNOWN_REGISTRIES.filter(({ chainId }) => chainId !== 1);
export const DISCLOSURE =
  "tw-min-h-10 tw-cursor-pointer tw-content-center tw-rounded-sm tw-py-2 tw-text-sm tw-font-medium tw-text-iron-200 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";

export function listedRegistry(chainId: number, address: string) {
  return [...KNOWN_REGISTRIES, ...INDEPENDENT_REGISTRIES].find(
    (item) =>
      item.chainId === chainId &&
      item.registry.toLowerCase() === address.toLowerCase()
  );
}

function Choice({
  known,
  current,
  onOpen,
}: Selection & Readonly<{ known: KnownRegistry | IndependentRegistry }>) {
  const locale = useBrowserLocale();
  const active =
    current !== null &&
    current.chainId === known.chainId &&
    current.registry.toLowerCase() === known.registry.toLowerCase();
  const independent = "operatorUrl" in known;
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col">
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onOpen(known)}
        className={`tw-flex tw-w-full tw-flex-1 tw-items-start tw-justify-between tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-p-3 tw-text-left focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 sm:tw-px-4 ${active ? "tw-border-primary-400 tw-bg-primary-500/10" : "tw-border-iron-700 tw-bg-iron-950 hover:tw-border-iron-500 hover:tw-bg-iron-900"}`}
      >
        <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
          <span className="tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-50">
            {t(locale, known.name)}
          </span>
          <span className="tw-text-xs tw-leading-5 tw-text-iron-300">
            {t(locale, known.note)}
          </span>
          {known.chainId !== 1 && (
            <span className="tw-break-all tw-font-mono tw-text-xs tw-text-iron-400">
              {known.registry}
            </span>
          )}
        </span>
        {active && (
          <CheckCircleIcon
            aria-hidden="true"
            className="tw-size-5 tw-shrink-0 tw-text-primary-300"
          />
        )}
      </button>
      {independent && (
        <p className="tw-m-0 tw-mt-1 tw-text-xs tw-leading-6 tw-text-iron-400">
          <a
            href={known.operatorUrl}
            rel="noreferrer"
            className={`${LINK} tw-inline-block`}
          >
            {t(locale, known.operatorLabel)}
          </a>
        </p>
      )}
    </div>
  );
}

export default function KnownRegistries(props: Selection) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-grid tw-gap-3 sm:tw-grid-cols-2">
      <h2 className="tw-sr-only">
        {t(locale, "provenance.explorer.known.choose")}
      </h2>
      <fieldset
        className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        aria-label={t(locale, "provenance.explorer.known.heading")}
      >
        {mainnet.map((known) => (
          <Choice key={known.registry} known={known} {...props} />
        ))}
      </fieldset>
      <fieldset
        className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        aria-label={t(locale, "provenance.explorer.independent.heading")}
      >
        <div className="tw-grid tw-gap-3">
          {INDEPENDENT_REGISTRIES.map((known) => (
            <Choice key={known.registry} known={known} {...props} />
          ))}
        </div>
        <p className="tw-m-0 tw-mt-1 tw-text-xs tw-leading-6 tw-text-iron-400">
          {t(locale, "provenance.explorer.independent.intro")}
        </p>
      </fieldset>
    </div>
  );
}

export function TestRegistries(props: Selection) {
  const locale = useBrowserLocale();
  return (
    <details className="tw-min-w-0">
      <summary className={DISCLOSURE}>
        {t(locale, "provenance.explorer.known.tests", {
          count: integer(locale, tests.length),
        })}
      </summary>
      <div className="tw-grid tw-gap-2 tw-pb-3">
        {tests.map((known) => (
          <Choice key={known.registry} known={known} {...props} />
        ))}
      </div>
    </details>
  );
}
