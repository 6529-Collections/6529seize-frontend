"use client";
import { z } from "zod";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDate } from "@/i18n/format";
import { TEXT_LINK, FOCUS_RING } from "@/components/museum/catalogue/styles";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { heading, label, line, repo } from "./Introduction";

const changes = z
  .array(
    z.object({
      sha: z.string().regex(/^[a-f0-9]{40}$/),
      date: z.iso.datetime(),
      title: z.string(),
    })
  )
  .min(1)
  .max(5);

async function readChanges({
  signal,
}: {
  signal: AbortSignal;
}): Promise<z.infer<typeof changes>> {
  const response = await fetch(museumRoutes.alexandria + "/updates.json", {
    signal,
  });
  if (!response.ok) throw new Error("Updates unavailable");
  return changes.parse(await response.json());
}

export function Journal() {
  const locale = useBrowserLocale();
  const [paused, setPaused] = useState(false);
  const { data, isError, isPending } = useQuery({
    queryKey: ["museum", "alexandria", "history"],
    queryFn: readChanges,
    refetchInterval: paused ? false : 120000,
    refetchOnWindowFocus: !paused,
    enabled: !paused,
    retry: false,
    staleTime: 60000,
  });
  let status = label("frequency");
  if (paused) status = label("paused");
  else if (isError) status = label("offline");
  else if (isPending) status = label("checking");
  return (
    <section
      id="journal"
      aria-labelledby="alexandria-log"
      className={line + " tw-scroll-mt-24 tw-space-y-4 tw-pt-8"}
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <h2 className={heading} id="alexandria-log">
          {label("journal")}
        </h2>
        <button
          type="button"
          className={
            FOCUS_RING +
            " tw-min-h-11 tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-black tw-px-4 tw-text-sm tw-text-iron-100 hover:tw-bg-iron-900"
          }
          onClick={() => setPaused((v) => !v)}
        >
          {paused ? label("resume") : label("pause")}
        </button>
      </div>
      <p role="status" className="tw-text-sm tw-leading-6 tw-text-iron-300">
        {status}
      </p>
      <ol className="tw-m-0 tw-list-none tw-p-0">
        {data?.map(({ title, date, sha }) => (
          <li
            key={sha}
            className={
              line +
              " tw-grid tw-items-baseline tw-gap-2 tw-py-4 md:tw-grid-cols-[14rem_1fr]"
            }
          >
            <time
              dateTime={date}
              className="tw-text-sm tw-tabular-nums tw-text-[#efc77e]"
            >
              {formatUtcDate(locale, date, {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
              })}{" "}
              UTC
            </time>
            <a
              className={TEXT_LINK + " tw-min-w-0 tw-break-words tw-leading-6"}
              href={repo + "/commit/" + sha}
            >
              {title}
            </a>
          </li>
        ))}
      </ol>
      <a className={TEXT_LINK} href={repo + "/commits/main/"}>
        {label("updates")}
      </a>
    </section>
  );
}
