import {
  museumInteger,
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { ReactNode } from "react";
import { ethereumAddressUrl } from "@/components/museum/catalogue/explorer";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import "@/i18n/namespaces/museum-squiggle";
import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";
import { shortHex } from "@/lib/museum/squiggle/format";
import { SQUIGGLE_VIEWER } from "@/lib/museum/squiggle/viewer";
import { KEPT_P5, KEPT_PAGE, KEPT_READ_ON, KEPT_SCRIPT } from "./record";

/**
 * Label beside value from `sm`; on a phone the label sits above its value,
 * so a half digest (32 characters) fits on one line.
 */
const FACT_GRID =
  "tw-m-0 tw-grid tw-grid-cols-1 tw-gap-y-0.5 tw-text-sm tw-leading-6 sm:tw-grid-cols-[minmax(6.5rem,8rem)_minmax(0,1fr)] sm:tw-gap-x-5 sm:tw-gap-y-2.5";

const MONO_TEXT = "tw-font-mono tw-text-xs tw-leading-5";

/** Addresses and CIDs break anywhere. */
const MONO = `tw-break-all ${MONO_TEXT}`;

function Row({
  label,
  children,
}: Readonly<{ label: ReactNode; children: ReactNode }>) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-mb-3 tw-min-w-0 tw-break-words tw-text-iron-100 sm:tw-mb-0">
        {children}
      </dd>
    </div>
  );
}

function Group({
  id,
  title,
  note,
  children,
}: Readonly<{
  id: string;
  title: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <section
      aria-labelledby={id}
      className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-5"
    >
      <h3
        id={id}
        className="tw-m-0 tw-mb-4 tw-text-base tw-font-semibold tw-text-iron-50"
      >
        {title}
      </h3>
      <dl className={FACT_GRID}>{children}</dl>
      {note === undefined ? null : (
        <p className="tw-m-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400">
          {note}
        </p>
      )}
    </section>
  );
}

/** A contract's name, and its address linked to Etherscan. */
function Contract({
  name,
  address,
}: Readonly<{ name: ReactNode; address: string }>) {
  return (
    <>
      <span className="tw-block">{name}</span>
      <a
        href={ethereumAddressUrl(address)}
        rel="noopener noreferrer"
        className={`${TEXT_LINK} ${MONO}`}
      >
        {address}
      </a>
    </>
  );
}

function Code({ children }: Readonly<{ children: ReactNode }>) {
  return <code className={`${MONO} tw-text-iron-200`}>{children}</code>;
}

/**
 * A long code that can break only at its middle, so it wraps as two even
 * lines, never with a few characters left over on a line of their own.
 */
function Halves({ value }: Readonly<{ value: string }>) {
  const middle = Math.ceil(value.length / 2);
  return (
    <>
      {value.slice(0, middle)}
      <wbr />
      {value.slice(middle)}
    </>
  );
}

/** A SHA-256 digest, as two lines of 32 characters when it wraps. */
function Digest({ value }: Readonly<{ value: string }>) {
  return (
    <span className={`${MONO_TEXT} tw-text-iron-200`}>
      <Halves value={value} />
    </span>
  );
}

/**
 * Where each part of #6529 is kept: the script and p5.js 1.0.0 on Ethereum,
 * the page Art Blocks' on-chain generator builds from them, and the
 * Museum's folder on IPFS.
 */
export function KeptRecord() {
  const count = (value: number) => museumInteger(value);
  const lastChunk = KEPT_P5.chunks - 1;
  return (
    <section aria-labelledby="kept-record" className="tw-mt-20 tw-min-w-0">
      <h2
        id="kept-record"
        className="tw-m-0 tw-mb-8 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {museumText("museum.squiggle.kept.record.heading")}
      </h2>
      <div className="tw-grid tw-min-w-0 tw-gap-x-12 tw-gap-y-10 lg:tw-grid-cols-2">
        <Group
          id="kept-record-script"
          title={museumText("museum.squiggle.kept.record.script")}
        >
          <Row label={museumText("museum.squiggle.kept.record.contract")}>
            <Contract
              name={museumText("museum.squiggle.kept.record.originalContract")}
              address={KEPT_SCRIPT.contract}
            />
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.function")}>
            <Code>{`projectScriptByIndex(${KEPT_SCRIPT.project}, ${KEPT_SCRIPT.index})`}</Code>
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.length")}>
            {museumText("museum.squiggle.kept.record.characters", {
              count: count(KEPT_SCRIPT.characters),
            })}
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.sha256")}>
            <Digest value={KEPT_SCRIPT.sha256} />
          </Row>
        </Group>

        <Group
          id="kept-record-p5"
          title={museumText("museum.squiggle.kept.record.p5")}
        >
          <Row label={museumText("museum.squiggle.kept.record.contract")}>
            <Contract
              name={museumText("museum.squiggle.kept.record.registry")}
              address={KEPT_P5.registry}
            />
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.name")}>
            <Code>{KEPT_P5.name}</Code>
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.function")}>
            <Code>{`getDependencyScript("${KEPT_P5.name}", 0…${lastChunk})`}</Code>
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.storedAs")}>
            {museumText("museum.squiggle.kept.record.chunks", {
              count: count(KEPT_P5.chunks),
            })}
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.unzipped")}>
            {museumText("museum.squiggle.kept.record.bytes", {
              count: count(KEPT_P5.bytes),
            })}
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.sha256Unzipped")}>
            <Digest value={KEPT_P5.sha256} />
          </Row>
        </Group>

        <Group
          id="kept-record-page"
          title={museumText("museum.squiggle.kept.record.page")}
          note={museumText("museum.squiggle.kept.record.pageNote")}
        >
          <Row label={museumText("museum.squiggle.kept.record.contract")}>
            <Contract
              name={museumText("museum.squiggle.kept.record.generator")}
              address={KEPT_PAGE.generator}
            />
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.function")}>
            <Code>{`getTokenHtml(${shortHex(KEPT_PAGE.contract)}, ${KEPT_PAGE.tokenId})`}</Code>
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.length")}>
            {museumText("museum.squiggle.kept.record.bytes", {
              count: count(KEPT_PAGE.bytes),
            })}
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.sha256")}>
            <Digest value={KEPT_PAGE.sha256} />
          </Row>
        </Group>

        <Group
          id="kept-record-folder"
          title={museumText("museum.squiggle.kept.record.folder")}
        >
          <Row label={museumText("museum.squiggle.kept.record.cid")}>
            <a
              href={ipfsGatewayHref(SQUIGGLE_VIEWER.cid)}
              rel="noopener noreferrer"
              className={`${TEXT_LINK} ${MONO_TEXT}`}
            >
              <Halves value={SQUIGGLE_VIEWER.cid} />
            </a>
          </Row>
          <Row label={museumText("museum.squiggle.kept.record.pinnedOn")}>
            {museumText("museum.squiggle.kept.record.node")}
          </Row>
        </Group>
      </div>
      <p className="tw-m-0 tw-mt-10 tw-text-xs tw-leading-5 tw-text-iron-500">
        {museumText("museum.squiggle.kept.record.asOf", {
          date: museumDay(KEPT_READ_ON) ?? KEPT_READ_ON,
        })}
      </p>
    </section>
  );
}
