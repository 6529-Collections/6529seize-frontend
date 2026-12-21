import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import Image from "next/image";

export default function NothingHereYetSummer() {
  const locale = useBrowserLocale();

  return (
    <>
      <Image
        unoptimized
        priority
        loading="eager"
        width="0"
        height="100"
        style={{ height: "auto", width: "100px" }}
        src="/SummerGlasses.svg"
        alt="SummerGlasses"
      />{" "}
      <b>{t(locale, "interface.nothingHereYet")}</b>
    </>
  );
}
