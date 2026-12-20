"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId } from "react";
import type { Address, Hex } from "viem";
import type { TargetState } from "@/lib/provenance-deploy/checks";
import {
  HINT,
  INPUT,
  LABEL,
  PRIMARY,
  SMALL,
} from "@/app/provenance/_components/ui";
import {
  Message,
  StepCard,
  ValueRow,
  type Async,
  type StepState,
} from "./parts";

function TargetResult({ check }: Readonly<{ check: Async<TargetState> }>) {
  const locale = useBrowserLocale();
  if (check.status === "busy")
    return (
      <Message tone="notice">{t(locale, "provenance.wizard.checking")}</Message>
    );
  if (check.status === "error")
    return <Message tone="stop">{check.message}</Message>;
  if (check.status !== "done") return null;
  const target = check.value;
  if (target.kind === "empty")
    return (
      <Message tone="success">
        {t(locale, "provenance.wizard.name.free")}
      </Message>
    );
  if (target.kind === "deployed")
    return (
      <Message tone="success">
        {t(locale, "provenance.wizard.name.deployed")}
      </Message>
    );
  return (
    <Message tone="stop">
      {target.owner === null
        ? t(locale, "provenance.wizard.name.taken")
        : t(locale, "provenance.wizard.name.takenOwner", {
            owner: target.owner,
          })}
    </Message>
  );
}

export default function NameStep({
  state,
  nameText,
  nameError,
  phrase,
  salt,
  predicted,
  ownSalt,
  ownSaltError,
  check,
  onName,
  onOwnSalt,
  onCheck,
}: Readonly<{
  state: StepState;
  nameText: string;
  nameError: string | null;
  phrase: string | null;
  salt: Hex | null;
  predicted: Address | null;
  /** The visitor's own salt text, or null while the name sets the salt. */
  ownSalt: string | null;
  ownSaltError: string | null;
  check: Async<TargetState>;
  onName: (text: string) => void;
  onOwnSalt: (text: string | null) => void;
  onCheck: () => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  return (
    <StepCard
      id="name"
      number={4}
      heading={t(locale, "provenance.wizard.name.heading")}
      state={state}
    >
      <p className={SMALL}>{t(locale, "provenance.wizard.name.body")}</p>
      {ownSalt === null ? (
        <div className="tw-flex tw-flex-col tw-gap-1">
          <label htmlFor={`${id}-name`} className={LABEL}>
            {t(locale, "provenance.wizard.name.label")}
          </label>
          <input
            id={`${id}-name`}
            className={INPUT}
            autoComplete="off"
            maxLength={80}
            value={nameText}
            onChange={(event) => onName(event.target.value)}
            aria-describedby={`${id}-name-hint`}
            aria-invalid={nameError === null ? undefined : true}
          />
          <p id={`${id}-name-hint`} className={HINT}>
            {nameError ?? t(locale, "provenance.wizard.name.hint")}
          </p>
        </div>
      ) : (
        <div className="tw-flex tw-flex-col tw-gap-1">
          <label htmlFor={`${id}-salt`} className={LABEL}>
            {t(locale, "provenance.wizard.name.ownSaltLabel")}
          </label>
          <input
            id={`${id}-salt`}
            className={`${INPUT} tw-font-mono`}
            autoComplete="off"
            spellCheck={false}
            value={ownSalt}
            onChange={(event) => onOwnSalt(event.target.value)}
            aria-describedby={`${id}-salt-hint`}
            aria-invalid={ownSaltError === null ? undefined : true}
          />
          <p id={`${id}-salt-hint`} className={HINT}>
            {ownSaltError ?? t(locale, "provenance.wizard.name.ownSaltHint")}
          </p>
        </div>
      )}
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-200">
        <input
          type="checkbox"
          className="tw-mt-1 tw-size-4"
          checked={ownSalt !== null}
          onChange={(event) => onOwnSalt(event.target.checked ? "" : null)}
        />
        {t(locale, "provenance.wizard.name.ownSalt")}
      </label>
      {salt === null ? null : (
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2">
          {phrase === null ? null : (
            <ValueRow
              label={t(locale, "provenance.wizard.name.phrase")}
              value={phrase}
            />
          )}
          <ValueRow
            label={t(locale, "provenance.wizard.name.salt")}
            value={salt}
          />
          {predicted === null ? null : (
            <ValueRow
              label={t(locale, "provenance.wizard.name.address")}
              value={predicted}
            />
          )}
        </dl>
      )}
      <div>
        <button
          type="button"
          className={PRIMARY}
          disabled={predicted === null || check.status === "busy"}
          onClick={onCheck}
        >
          {t(locale, "provenance.wizard.name.check")}
        </button>
      </div>
      <div aria-live="polite" className="tw-flex tw-flex-col tw-gap-3">
        <TargetResult check={check} />
      </div>
    </StepCard>
  );
}
