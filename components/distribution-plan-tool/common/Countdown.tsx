"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatNumber, formatList } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import { useEffect, useState } from "react";

interface CountdownProps {
  timestamp: number;
}

export default function Countdown({ timestamp }: CountdownProps) {
  const locale = useBrowserLocale();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const intervalId = setInterval(() => {
      const difference = timestamp - new Date().getTime();
      setRemaining(difference);
      if (difference <= 0) clearInterval(intervalId);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [timestamp]);

  if (remaining === null) return <div />;
  if (remaining <= 0) {
    return <div>{t(locale, "distributionPlanActions.countdownFinished")}</div>;
  }

  const seconds = Math.floor(remaining / 1000);
  const units = [
    { unit: "day", value: Math.floor(seconds / 86400) },
    { unit: "hour", value: Math.floor(seconds / 3600) % 24 },
    { unit: "minute", value: Math.floor(seconds / 60) % 60 },
    { unit: "second", value: seconds % 60 },
  ];
  const parts = units
    .slice(units.findIndex(({ value, unit }) => value > 0 || unit === "second"))
    .map(({ value, unit }) =>
      formatNumber(locale, value, { style: "unit", unit, unitDisplay: "long" })
    );

  return (
    <div>{formatList(locale, parts, { style: "long", type: "unit" })}</div>
  );
}
