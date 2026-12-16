import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-pilot";
import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";
import { useState } from "react";

export type PilotView = {
  readonly locale: SupportedLocale;
  readonly state: WavePilotResponse;
  readonly run: (command: WavePilotRequest) => Promise<boolean>;
};

const input =
  "tw-mt-1 tw-block tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
const stack = "tw-flex tw-flex-col tw-gap-3";
export const roles = [
  "wavePilot.owner",
  "wavePilot.guest1",
  "wavePilot.guest2",
] as const;

export function PilotField({
  label,
  value,
  change,
  message = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly change?: (value: string) => void;
  readonly message?: boolean;
}) {
  return (
    <label className="tw-block tw-text-sm tw-font-medium tw-text-iron-200">
      {label}
      <textarea
        className={input + (message ? "" : " tw-break-all tw-font-mono")}
        rows={message ? 3 : 2}
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="none"
        readOnly={!change}
        value={value}
        onChange={(e) => change?.(e.currentTarget.value)}
      />
    </label>
  );
}

function ShareCode({
  label,
  value,
  locale,
}: {
  readonly label: string;
  readonly value: string;
  readonly locale: SupportedLocale;
}) {
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }
  return (
    <div>
      <PilotField label={label} value={value} />
      <div className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <Button size="sm" variant="secondary" onClick={() => void copy()}>
          {t(locale, "wavePilot.copy", { label })}
        </Button>
        <span role="status">
          {result &&
            t(
              locale,
              result === "manual" ? "wavePilot.manualCopy" : "wavePilot.copied"
            )}
        </span>
      </div>
    </div>
  );
}

function validHex(value: string, limit: number) {
  return (
    value.length <= limit &&
    value.length % 2 === 0 &&
    /^[a-fA-F0-9]+$/.test(value)
  );
}

function Invite({ locale, run }: PilotView) {
  const [founder, setFounder] = useState(false);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const packages = [first.trim(), second.trim()]
    .filter((item, index) => index === 0 || item !== "")
    .map((item) => item.toLowerCase());
  const valid =
    packages.every((item) => validHex(item, 32768)) &&
    new Set(packages).size === packages.length;
  return (
    <div className={stack}>
      <p className="tw-m-0">{t(locale, "wavePilot.choose")}</p>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button
          variant="secondary"
          aria-expanded={founder}
          onClick={() => setFounder(!founder)}
        >
          {t(locale, "wavePilot.founder")}
        </Button>
        <Button variant="secondary" onClick={() => void run({ op: "package" })}>
          {t(locale, "wavePilot.guest")}
        </Button>
      </div>
      {founder && (
        <>
          <PilotField
            label={t(locale, "wavePilot.firstPackage")}
            value={first}
            change={setFirst}
          />
          <PilotField
            label={t(locale, "wavePilot.secondPackage")}
            value={second}
            change={setSecond}
          />
          <Button
            variant="action"
            disabled={!valid}
            onClick={() => void run({ op: "found", packages })}
          >
            {t(locale, "wavePilot.create")}
          </Button>
        </>
      )}
    </div>
  );
}

function Join({ locale, state, run }: PilotView) {
  const [welcome, setWelcome] = useState("");
  return (
    <div className={stack}>
      <p className="tw-m-0">{t(locale, "wavePilot.sharePackage")}</p>
      <ShareCode
        label={t(locale, "wavePilot.package")}
        value={state.package}
        locale={locale}
      />
      <PilotField
        label={t(locale, "wavePilot.welcome")}
        value={welcome}
        change={setWelcome}
      />
      <Button
        variant="action"
        disabled={!validHex(welcome.trim(), 131072)}
        onClick={() => void run({ op: "join", welcome: welcome.trim() })}
      >
        {t(locale, "wavePilot.join")}
      </Button>
    </div>
  );
}

export function PairingCodes({ locale, state }: PilotView) {
  return (
    <div className={stack}>
      {state.welcome && (
        <>
          <p className="tw-m-0">{t(locale, "wavePilot.shareWelcome")}</p>
          <ShareCode
            label={t(locale, "wavePilot.welcome")}
            value={state.welcome}
            locale={locale}
          />
        </>
      )}
      <ShareCode
        label={t(locale, "wavePilot.fingerprint")}
        value={state.fingerprint}
        locale={locale}
      />
    </div>
  );
}

function Confirm(props: PilotView) {
  const { locale, state, run } = props;
  const [seat, setSeat] = useState("");
  const [size, setSize] = useState("");
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState(false);
  const [invalid, setInvalid] = useState(false);
  function confirm() {
    const fingerprint = code.trim().toLowerCase();
    const index = Number(seat),
      count = Number(size);
    if (
      !checked ||
      seat === "" ||
      !/^0x[a-f0-9]{64}$/.test(fingerprint) ||
      fingerprint !== state.fingerprint ||
      index !== state.index ||
      count !== state.count
    ) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void run({ op: "confirm", fingerprint, index, count });
  }
  return (
    <div className={stack}>
      <PairingCodes {...props} />
      <p className="tw-m-0">{t(locale, "wavePilot.verify")}</p>
      <PilotField
        label={t(locale, "wavePilot.match")}
        value={code}
        change={setCode}
      />
      <div className="tw-grid tw-gap-3 sm:tw-grid-cols-2">
        <label>
          {t(locale, "wavePilot.role")}
          <select
            className={input}
            value={seat}
            onChange={(e) => setSeat(e.currentTarget.value)}
          >
            <option value="">{t(locale, "wavePilot.chooseValue")}</option>
            {roles.map((role, index) => (
              <option key={role} value={index}>
                {t(locale, role)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t(locale, "wavePilot.size")}
          <select
            className={input}
            value={size}
            onChange={(e) => setSize(e.currentTarget.value)}
          >
            <option value="">{t(locale, "wavePilot.chooseValue")}</option>
            <option value="2">{t(locale, "wavePilot.two")}</option>
            <option value="3">{t(locale, "wavePilot.three")}</option>
          </select>
        </label>
      </div>
      <label className="tw-flex tw-items-center tw-gap-2 tw-py-1">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.currentTarget.checked)}
        />
        {t(locale, "wavePilot.confirmed")}
      </label>
      {invalid && (
        <p className="tw-m-0 tw-text-rose-300" role="alert">
          {t(locale, "wavePilot.mismatch")}
        </p>
      )}
      <Button
        variant="action"
        disabled={!checked || !seat || !size || !code.trim()}
        onClick={confirm}
      >
        {t(locale, "wavePilot.confirm")}
      </Button>
    </div>
  );
}

export function PilotPairing(props: PilotView) {
  switch (props.state.phase) {
    case "new":
      return <Invite {...props} />;
    case "joining":
      return <Join {...props} />;
    case "verify":
      return <Confirm {...props} />;
    case "ready":
      return null;
  }
}

export function PilotContacts({
  locale,
  state,
  run,
  edits,
  onChange,
}: PilotView & {
  readonly edits: string | null;
  readonly onChange: (text: string | null) => void;
}) {
  const text = edits ?? state.contacts.join("\n");
  const cards = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const valid =
    cards.length <= 5 &&
    new Set(cards).size === cards.length &&
    cards.every(
      (card) => card.length <= 4096 && /^[^\s#]+:\d{1,5}#[a-f0-9]+$/.test(card)
    );
  return (
    <details className="tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-px-3">
      <summary className="tw-cursor-pointer tw-py-3 tw-font-medium tw-text-iron-100">
        {t(locale, "wavePilot.contacts")}
      </summary>
      <div className={stack + " tw-pb-3"}>
        <ShareCode
          label={t(locale, "wavePilot.pin")}
          value={state.pin}
          locale={locale}
        />
        <p className="tw-m-0">{t(locale, "wavePilot.operator")}</p>
        <PilotField
          label={t(locale, "wavePilot.cards")}
          value={text}
          change={onChange}
        />
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Button
            variant="secondary"
            disabled={!valid || edits === null}
            onClick={() => void run({ op: "relays", contacts: cards })}
          >
            {t(locale, "wavePilot.save")}
          </Button>
          <Button
            variant="ghost"
            disabled={edits === null}
            onClick={() => onChange(null)}
          >
            {t(locale, "wavePilot.discard")}
          </Button>
        </div>
      </div>
    </details>
  );
}
