"use client";

import { useState, useRef, useEffect } from "react";
import { sha256 } from "js-sha256";
import { museumInteger } from "@/components/museum/catalogue/museumText";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { label, line, trials } from "./Introduction";

const field =
  FOCUS_RING +
  " tw-block tw-w-full tw-rounded-md tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-950 tw-px-3 tw-py-3 tw-text-base tw-text-iron-50";
const buttonBase =
  FOCUS_RING +
  " tw-min-h-11 tw-rounded-md tw-border tw-border-solid tw-px-4 tw-py-2 tw-text-sm tw-font-medium disabled:tw-opacity-50";
const button =
  buttonBase +
  " tw-border-iron-600 tw-bg-black tw-text-iron-100 hover:tw-bg-iron-800";
const controls = "tw-flex tw-flex-wrap tw-items-center tw-gap-3";
const sums = {
  "census.tsv":
    "a5f5348621470c5f106a22d1f77c0fe407f6d6a05fb5971958334a1a83721ed4",
  "trials.txt":
    "7e0b3cdebe81f7a82da5cddddfc92e18714d7b5d5b46671dd4ca84dec2d348da",
};

async function load(name: keyof typeof sums, signal: AbortSignal) {
  const response = await fetch("/alexandria/" + name, { signal });
  if (!response.ok) throw new Error("Missing index");
  const text = (await response.text()).replaceAll("\r\n", "\n");
  if (sha256(text) !== sums[name]) throw new Error("Unexpected index");
  return text.trimEnd().split("\n");
}

async function fingerprint(
  file: File,
  signal: AbortSignal,
  onProgress: (n: number) => void
) {
  const hash = sha256.create();
  const chunk = 2 ** 20;
  for (let pos = 0; pos < file.size; pos += chunk) {
    signal.throwIfAborted();
    const bytes = await file.slice(pos, pos + chunk).arrayBuffer();
    signal.throwIfAborted();
    hash.update(bytes);
    onProgress(Math.floor((100 * (pos + bytes.byteLength)) / file.size));
  }
  return hash.hex();
}

export function Verify() {
  const [value, setValue] = useState("");
  const [state, setState] = useState<
    "idle" | "invalid" | "failed" | "busy" | "miss" | "found"
  >("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [hits, setHits] = useState<number[]>([]);
  const request = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  function reset(next: string) {
    request.current?.abort();
    setValue(next);
    setState("idle");
    setProgress(null);
  }
  async function check(file?: File) {
    const typed = value.trim().toLowerCase();
    reset(file ? "" : typed);
    if (!file && !/^[0-9a-f]{64}$/u.test(typed)) {
      setState("invalid");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setState("busy");
    try {
      const rows = await load("trials.txt", signal);
      const digest = file
        ? await fingerprint(file, signal, setProgress)
        : typed;
      signal.throwIfAborted();
      setValue(digest);
      const matches = trials.flatMap((_, i) =>
        rows.includes(digest + String(i)) ? [i] : []
      );
      setHits(matches);
      setState(matches.length ? "found" : "miss");
    } catch {
      if (!signal.aborted) setState("failed");
    }
  }
  return (
    <form
      className="tw-max-w-3xl tw-space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void check();
      }}
    >
      <label className="tw-block tw-space-y-2">
        <span>{label("digest")}</span>
        <input
          className={field + " tw-font-mono"}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => reset(e.target.value)}
          aria-invalid={state === "invalid"}
        />
      </label>
      <div className={controls}>
        <button
          disabled={state === "busy"}
          className={
            buttonBase +
            " tw-border-iron-100 tw-bg-iron-100 tw-text-black hover:tw-bg-white"
          }
          type="submit"
        >
          {label("check")}
        </button>
        <button
          type="button"
          className={button}
          onClick={() => picker.current?.click()}
        >
          {label("file")}
        </button>
        <input
          type="file"
          hidden
          ref={picker}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void check(file);
          }}
        />
        <button
          className={button}
          type="button"
          onClick={() =>
            reset(
              "00765d9c5b6232f0220d1ebd3c800fe93c8637dcf7c80766a14f6c65be42c234"
            )
          }
        >
          {label("example")}
        </button>
        {state === "busy" && (
          <button type="button" className={button} onClick={() => reset("")}>
            {label("cancel")}
          </button>
        )}
      </div>
      <div role="status" className="tw-text-iron-100">
        {state === "busy" && progress !== null
          ? label("hashing", { percent: progress })
          : null}
        {state === "found"
          ? label("found", {
              lists: trials.map((trial, i) =>
                hits.includes(i) ? (
                  <span className="tw-mr-1" key={trial.key}>
                    {label(trial.key)}
                  </span>
                ) : null
              ),
            })
          : null}
        {state !== "found" &&
        state !== "idle" &&
        !(state === "busy" && progress !== null)
          ? label(state)
          : null}
      </div>
    </form>
  );
}

const pageSize = 6;
export function Census() {
  const [rows, setRows] = useState<string[] | null>(null);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    void load("census.tsv", c.signal)
      .then((data) => {
        if (!c.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!c.signal.aborted) setRows([]);
      });
    return () => c.abort();
  }, [retry]);
  if (!rows) return <p role="status">{label("loading")}</p>;
  if (!rows.length)
    return (
      <div role="alert" className={controls}>
        {label("unavailable")}
        <button
          className={button}
          type="button"
          onClick={() => {
            setRows(null);
            setRetry((value) => value + 1);
          }}
        >
          {label("retry")}
        </button>
      </div>
    );
  const needle = query.trim().toLowerCase();
  const matches = rows.filter((row) =>
    /^\d+$/u.test(needle)
      ? row.startsWith(needle + "\t")
      : row.toLowerCase().includes(needle)
  );
  const total = Math.ceil(matches.length / pageSize);
  return (
    <div className="tw-space-y-4">
      <label className="tw-block tw-max-w-2xl tw-space-y-2">
        <span>{label("search")}</span>
        <input
          type="search"
          className={field}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <div
        role="status"
        className="tw-text-sm tw-tabular-nums tw-text-iron-300"
      >
        {total
          ? label("results", { count: museumInteger(matches.length) })
          : label("none")}
        {total > 1 ? (
          <>
            {" "}
            ·{" "}
            {label("page", {
              current: museumInteger(page + 1),
              total: museumInteger(total),
            })}
          </>
        ) : null}
      </div>
      <ol className="tw-m-0 tw-list-none tw-p-0" start={page * pageSize + 1}>
        {matches.slice(page * pageSize, (page + 1) * pageSize).map((row) => {
          const [id, name, owner] = row.split("\t");
          return (
            <li
              key={id}
              className={
                line +
                " tw-grid tw-grid-cols-[3rem_1fr] tw-gap-x-3 tw-gap-y-1 tw-py-4 md:tw-grid-cols-[4rem_1fr_1fr]"
              }
            >
              <span className="tw-row-span-2 tw-text-sm tw-tabular-nums tw-text-iron-400">
                #{id}
              </span>
              <bdi className="tw-font-medium">{name}</bdi>
              <bdi className="tw-text-iron-300">{owner}</bdi>
            </li>
          );
        })}
      </ol>
      {total > 1 && (
        <div className={controls}>
          <button
            type="button"
            disabled={!page}
            className={button}
            onClick={() => setPage((value) => value - 1)}
          >
            {label("prev")}
          </button>
          <button
            type="button"
            disabled={page + 1 === total}
            className={button}
            onClick={() => setPage((value) => value + 1)}
          >
            {label("next")}
          </button>
        </div>
      )}
    </div>
  );
}
