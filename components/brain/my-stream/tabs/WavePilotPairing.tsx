import Button from "@/components/utils/button/Button";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-pilot";
import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";
import { useId, useState } from "react";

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
  error,
  mismatch,
}: {
  readonly label: string;
  readonly value: string;
  readonly change?: (value: string) => void;
  readonly message?: boolean;
  readonly error?: string | undefined;
  readonly mismatch?: string | undefined;
}) {
  const id = useId();
  const description = error ? id : mismatch;
  return (
    <div>
      <label className="tw-block tw-text-sm tw-font-medium tw-text-iron-200">
        {label}
        <textarea
          className={input + (message ? "" : " tw-break-all tw-font-mono")}
          aria-invalid={description ? true : undefined}
          aria-describedby={description}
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
      {error && (
        <p id={id} className="tw-m-0 tw-text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

function ShareCode({
  copyLabel,
  label,
  value,
  locale,
}: {
  readonly label: string;
  readonly value: string;
  readonly copyLabel: string;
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
          {copyLabel}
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
  const badPackage = t(locale, "wavePilot.badPackage");
  const firstError =
    !validHex(first.trim(), 32768) && (first || second.trim())
      ? badPackage
      : undefined;
  const duplicate =
    packages.length === 2 && packages[0] === packages[1]
      ? t(locale, "wavePilot.duplicatePackage")
      : undefined;
  const secondError =
    second.trim() && !validHex(second.trim(), 32768) ? badPackage : duplicate;
  const valid = first.trim().length > 0 && !firstError && !secondError;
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
            error={firstError}
          />
          <PilotField
            label={t(locale, "wavePilot.secondPackage")}
            value={second}
            change={setSecond}
            error={secondError}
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
  const valid = validHex(welcome.trim(), 131072);
  return (
    <div className={stack}>
      <p className="tw-m-0">{t(locale, "wavePilot.sharePackage")}</p>
      <ShareCode
        label={t(locale, "wavePilot.package")}
        copyLabel={t(locale, "wavePilot.copyPackage")}
        value={state.package}
        locale={locale}
      />
      <PilotField
        label={t(locale, "wavePilot.welcome")}
        value={welcome}
        change={setWelcome}
        error={
          welcome && !valid ? t(locale, "wavePilot.badWelcome") : undefined
        }
      />
      <Button
        variant="action"
        disabled={!valid}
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
            copyLabel={t(locale, "wavePilot.copyWelcome")}
            value={state.welcome}
            locale={locale}
          />
        </>
      )}
      <ShareCode
        label={t(locale, "wavePilot.fingerprint")}
        copyLabel={t(locale, "wavePilot.copyFingerprint")}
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
  const mismatchId = useId();
  const mismatch = invalid ? mismatchId : undefined;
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
        mismatch={mismatch}
        change={(value) => {
          setInvalid(false);
          setCode(value);
        }}
      />
      <div className="tw-grid tw-gap-3 sm:tw-grid-cols-2">
        <label>
          {t(locale, "wavePilot.role")}
          <select
            aria-invalid={invalid}
            aria-describedby={mismatch}
            className={input}
            value={seat}
            onChange={(e) => {
              setInvalid(false);
              setSeat(e.currentTarget.value);
            }}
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
            aria-invalid={invalid}
            aria-describedby={mismatch}
            className={input}
            value={size}
            onChange={(e) => {
              setInvalid(false);
              setSize(e.currentTarget.value);
            }}
          >
            <option value="">{t(locale, "wavePilot.chooseValue")}</option>
            {[2, 3].map((count) => (
              <option key={count} value={count}>
                {t(locale, "wavePilot.devices", {
                  count: formatInteger(locale, count),
                })}
              </option>
            ))}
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
        <p id={mismatchId} className="tw-m-0 tw-text-rose-300" role="alert">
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

// Match Desktop's LAN-only relay policy. Documentation ranges support
// isolated network tests. The native bridge enforces the same restrictions.
function contactError(cards: string[]) {
  if (cards.length > 5) return "wavePilot.manyCards";
  const endpoints = new Set<string>();
  const pins = new Set<string>();
  for (const card of cards) {
    if (card.length > 4096) return "wavePilot.badCard";
    const parts =
      /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):(\d{1,5})#([a-f0-9]+)$/.exec(card);
    if (!parts) return "wavePilot.badCard";
    const [, host = "", port = "", pin = ""] = parts;
    const octets = host.split(".").map(Number);
    const [first, second = 0] = octets;
    const local =
      first === 127 ||
      first === 10 ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(host);
    if (
      !local ||
      octets.join(".") !== host ||
      octets.some((value) => value > 255) ||
      Number(port) < 1 ||
      Number(port) > 65535 ||
      pin.length % 2 !== 0
    )
      return "wavePilot.badCard";
    const endpoint = host + ":" + Number(port);
    if (endpoints.has(endpoint) || pins.has(pin))
      return "wavePilot.duplicateCard";
    endpoints.add(endpoint);
    pins.add(pin);
  }
  return undefined;
}

const hostingLabels = {
  off: "wavePilot.hostingOff",
  prepared: "wavePilot.hostingPrepared",
  online: "wavePilot.hostingOnline",
  unavailable: "wavePilot.hostingUnavailable",
} as const;

function HostingNotice({ state, locale }: Pick<PilotView, "state" | "locale">) {
  const hosting = state.hosting ?? "off";
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <p className="tw-m-0 tw-font-medium tw-text-iron-100" role="status">
        {t(locale, hostingLabels[hosting])}
      </p>
      {hosting !== "off" && state.phase !== "ready" && (
        <p className="tw-m-0 tw-text-amber-200">
          {t(locale, "wavePilot.hostingDisclosure")}
        </p>
      )}
    </div>
  );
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
  const error = contactError(cards);
  return (
    <>
      <HostingNotice state={state} locale={locale} />
      <details className="tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-px-3">
        <summary className="tw-cursor-pointer tw-py-3 tw-font-medium tw-text-iron-100">
          {t(locale, "wavePilot.contacts")}
        </summary>
        <div className={stack + " tw-pb-3"}>
          <ShareCode
            label={t(locale, "wavePilot.pin")}
            copyLabel={t(locale, "wavePilot.copyPin")}
            value={state.pin}
            locale={locale}
          />
          <p className="tw-m-0">{t(locale, "wavePilot.operator")}</p>
          <PilotField
            label={t(locale, "wavePilot.cards")}
            value={text}
            change={onChange}
            error={error && t(locale, error)}
          />
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            <Button
              variant="secondary"
              disabled={!!error || edits === null}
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
    </>
  );
}
