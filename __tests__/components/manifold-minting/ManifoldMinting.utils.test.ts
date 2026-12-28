import { Time } from "@/helpers/time";
import { getDateTimeString } from "@/components/manifold-minting/ManifoldMinting.utils";
import { getDropButtonLabel } from "@/components/manifold-minting/ManifoldMintingDisplay";

const instant = new Date("2024-03-18T00:25:00.000Z");
const time = Time.millis(instant.getTime());

it("keeps UTC phase times and drop dates in the selected language at midnight", () => {
  expect(getDateTimeString(time, false, "en-US")).toBe("2024-03-18 00:25");
  expect(getDateTimeString(time, false, "de-DE")).toBe("18.03.2024, 00:25");
  expect(getDropButtonLabel("de-DE", time, false)).toBe(
    "DROP 18.03.2024 UM 00:25"
  );
});
it("respects the local timezone option for translated phase schedules", () => {
  expect(getDateTimeString(time, true, "fr-FR")).toBe(
    new Intl.DateTimeFormat("fr-FR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(instant)
  );
});
