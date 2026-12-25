"use client";

import "@/i18n/namespaces/provenance-governance";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useState } from "react";
import type { PublicClient } from "viem";
import type { Action } from "@/lib/provenance-core/actions";
import {
  registryPins,
  type RegistryPin,
} from "@/lib/provenance-core/config/registries";
import {
  readOverview,
  readRegistrations,
} from "@/lib/provenance-core/registry";
import { errorText } from "@/lib/provenance-governance/checks";
import {
  makeClient,
  pinnedRpcUrl,
} from "@/lib/provenance-governance/browserClient";
import {
  registrationPlan,
  type RegistrationPlan,
} from "@/lib/provenance-site/registrations";
import { BUTTON, CARD, ERROR_TEXT } from "./ui";

/** The Museum's registry on Ethereum mainnet, the first pin, whose registrations a new registry copies. */
const SOURCE = registryPins[0]!;

async function registrationsOf(client: PublicClient, pin: RegistryPin) {
  const overview = await readOverview(client, pin.registry, {
    chainId: pin.chainId,
  });
  return readRegistrations(client, pin.registry, overview);
}

type State =
  | { readonly status: "idle" }
  | { readonly status: "busy" }
  | { readonly status: "done"; readonly plan: RegistrationPlan }
  | { readonly status: "error"; readonly reason: string };

/**
 * Adds a call for each canonical form, record type and schema that the Museum's registry holds and
 * this registry lacks, so a new registry gets the profile's registrations with one button. The
 * calls join the list like any other, and the signers see each one before they sign.
 */
export default function ProfileRegistrations({
  pin,
  client,
  onAdd,
}: {
  pin: RegistryPin;
  client: PublicClient;
  onAdd: (actions: Action[]) => void;
}) {
  const locale = useBrowserLocale();
  const [state, setState] = useState<State>({ status: "idle" });

  const add = async () => {
    setState({ status: "busy" });
    try {
      const sourceClient = makeClient(
        SOURCE.chainId,
        pinnedRpcUrl(SOURCE.chainId)
      );
      const [source, target] = await Promise.all([
        registrationsOf(sourceClient, SOURCE),
        registrationsOf(client, pin),
      ]);
      const plan = registrationPlan(source, target);
      if (plan.actions.length > 0) onAdd(plan.actions);
      setState({ status: "done", plan });
    } catch (e) {
      setState({ status: "error", reason: errorText(e) });
    }
  };

  return (
    <section
      className={`${CARD} tw-flex tw-flex-col tw-gap-3`}
      aria-labelledby="profile-heading"
    >
      <h2
        id="profile-heading"
        className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "provenance.governance.profile.heading")}
      </h2>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "provenance.governance.profile.body")}
      </p>
      <div>
        <button
          type="button"
          className={BUTTON}
          disabled={state.status === "busy"}
          onClick={() => void add()}
        >
          {t(locale, "provenance.governance.profile.add")}
        </button>
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-2">
        {state.status === "busy" ? (
          <p className="tw-m-0 tw-text-sm tw-text-iron-400">
            {t(locale, "provenance.governance.profile.reading")}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" className={ERROR_TEXT}>
            {t(locale, "provenance.governance.profile.error", {
              reason: state.reason,
            })}
          </p>
        ) : null}
        {state.status === "done" ? (
          <p className="tw-m-0 tw-text-sm tw-text-iron-100">
            {state.plan.actions.length === 0
              ? t(locale, "provenance.governance.profile.none")
              : t(locale, "provenance.governance.profile.added", {
                  count: state.plan.actions.length,
                  canonicalizations: state.plan.counts.canonicalizations,
                  recordTypes: state.plan.counts.recordTypes,
                  schemas: state.plan.counts.schemas,
                })}
          </p>
        ) : null}
        {state.status === "done" && state.plan.conflicts.length > 0 ? (
          <p role="alert" className={ERROR_TEXT}>
            {t(locale, "provenance.governance.profile.conflict", {
              literals: state.plan.conflicts.join(", "),
            })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
