"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId } from "react";
import type { Address, Hex } from "viem";
import { REGISTRY_RELEASE, RELEASE_LINKS } from "@/lib/provenance-deploy/build";
import {
  H3,
  HINT,
  INPUT,
  LABEL,
  LINK,
  SMALL,
} from "@/app/provenance/_components/ui";
import {
  CommandBlock,
  Message,
  StepCard,
  ValueRow,
  type Async,
  type StepState,
} from "./parts";

export interface LoadedCode {
  readonly code: Hex;
  /** keccak256 of `code`, computed in the browser. */
  readonly hash: Hex;
}

function recomputeCommands(owner: Address, salt: Hex): string[] {
  return [
    `git clone ${RELEASE_LINKS.repository}`,
    "cd 6529-provenance",
    `git checkout ${REGISTRY_RELEASE.tag}`,
    "git rev-parse HEAD",
    "git submodule update --init",
    "forge build",
    `forge script script/Deploy.s.sol --sig "initCodeHash(address)" ${owner}`,
    `forge script script/Deploy.s.sol --sig "predict(address,bytes32)" ${owner} ${salt}`,
  ];
}

function SecondCheck({
  testnet,
  owner,
  salt,
  secondAck,
  secondWho,
  onSecondAck,
  onSecondWho,
}: Readonly<{
  testnet: boolean;
  owner: Address;
  salt: Hex;
  secondAck: boolean;
  secondWho: string;
  onSecondAck: (value: boolean) => void;
  onSecondWho: (text: string) => void;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  return (
    <section
      aria-labelledby={`${id}-second`}
      className="tw-flex tw-flex-col tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-4"
    >
      <h3 id={`${id}-second`} className={H3}>
        {t(locale, "provenance.wizard.second.heading")}
      </h3>
      <p className={SMALL}>{t(locale, "provenance.wizard.second.body")}</p>
      <p className={SMALL}>{t(locale, "provenance.wizard.second.needs")}</p>
      <CommandBlock
        label={t(locale, "provenance.wizard.second.commands")}
        lines={recomputeCommands(owner, salt)}
      />
      {testnet ? (
        <p className={HINT}>{t(locale, "provenance.wizard.second.optional")}</p>
      ) : null}
      <label className="tw-flex tw-items-start tw-gap-3 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          className="tw-mt-1 tw-size-4"
          checked={secondAck}
          onChange={(event) => onSecondAck(event.target.checked)}
        />
        {t(locale, "provenance.wizard.second.ack")}
      </label>
      {secondAck ? (
        <div className="tw-flex tw-flex-col tw-gap-1">
          <label htmlFor={`${id}-who`} className={LABEL}>
            {t(locale, "provenance.wizard.second.who")}
          </label>
          <input
            id={`${id}-who`}
            className={INPUT}
            autoComplete="off"
            maxLength={200}
            value={secondWho}
            onChange={(event) => onSecondWho(event.target.value)}
            aria-describedby={`${id}-who-hint`}
          />
          <p id={`${id}-who-hint`} className={HINT}>
            {t(locale, "provenance.wizard.second.whoHint")}
          </p>
        </div>
      ) : null}
    </section>
  );
}

export default function BuildStep({
  state,
  testnet,
  code,
  owner,
  salt,
  initHash,
  predicted,
  secondAck,
  secondWho,
  onSecondAck,
  onSecondWho,
}: Readonly<{
  state: StepState;
  testnet: boolean;
  code: Async<LoadedCode>;
  owner: Address | null;
  salt: Hex | null;
  initHash: Hex | null;
  predicted: Address | null;
  secondAck: boolean;
  secondWho: string;
  onSecondAck: (value: boolean) => void;
  onSecondWho: (text: string) => void;
}>) {
  const locale = useBrowserLocale();
  const matches =
    code.status === "done" &&
    code.value.hash.toLowerCase() ===
      REGISTRY_RELEASE.creationCodeHash.toLowerCase();
  const verdict = (ok: boolean) => ({
    ok,
    text: t(
      locale,
      ok ? "provenance.wizard.build.matches" : "provenance.wizard.build.differs"
    ),
  });
  return (
    <StepCard
      id="build"
      number={5}
      heading={t(locale, "provenance.wizard.build.heading")}
      state={state}
    >
      <p className={SMALL}>
        {t(locale, "provenance.wizard.build.body", {
          tag: REGISTRY_RELEASE.tag,
        })}
      </p>
      <div aria-live="polite">
        {code.status === "busy" ? (
          <Message tone="notice">
            {t(locale, "provenance.wizard.build.loading")}
          </Message>
        ) : null}
        {code.status === "error" ? (
          <Message tone="stop">{code.message}</Message>
        ) : null}
        {code.status === "done" ? (
          <Message tone={matches ? "success" : "stop"}>
            {t(
              locale,
              matches
                ? "provenance.wizard.build.ok"
                : "provenance.wizard.build.mismatch",
              { tag: REGISTRY_RELEASE.tag }
            )}
          </Message>
        ) : null}
      </div>
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2">
        <ValueRow
          label={t(locale, "provenance.wizard.build.release")}
          value={`${REGISTRY_RELEASE.tag} · ${REGISTRY_RELEASE.commit}`}
        />
        {code.status === "done" ? (
          <ValueRow
            label={t(locale, "provenance.wizard.build.creation")}
            value={code.value.hash}
            verdict={verdict(locale, matches)}
          />
        ) : null}
        <ValueRow
          label={t(locale, "provenance.wizard.build.runtime")}
          value={REGISTRY_RELEASE.runtimeCodeHash}
          hint={t(locale, "provenance.wizard.build.runtimeHint")}
        />
        {initHash === null ? null : (
          <ValueRow
            label={t(locale, "provenance.wizard.build.init")}
            value={initHash}
          />
        )}
        {predicted === null ? null : (
          <ValueRow
            label={t(locale, "provenance.wizard.build.address")}
            value={predicted}
          />
        )}
      </dl>
      <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-text-sm">
        <a
          href={RELEASE_LINKS.snapshot}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {t(locale, "provenance.wizard.build.snapshot")}
        </a>
        <a
          href={RELEASE_LINKS.security}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {t(locale, "provenance.wizard.build.security")}
        </a>
      </p>
      {owner === null || salt === null ? null : (
        <SecondCheck
          testnet={testnet}
          owner={owner}
          salt={salt}
          secondAck={secondAck}
          secondWho={secondWho}
          onSecondAck={onSecondAck}
          onSecondWho={onSecondWho}
        />
      )}
    </StepCard>
  );
}
