import {
  tokenCountForm,
  tokenInputError,
} from "@/components/nft-picker/utils/tokenMessages";
import {
  formatCanonical,
  formatFloor,
} from "@/components/nft-picker/utils/formatting";
import { loadLocaleMessages, t } from "@/i18n/messages";

it("selects Russian count forms even past the safe integer range", () => {
  expect(tokenCountForm("ru-RU", 11)).toBe("many");
  expect(tokenCountForm("ru-RU", 21)).toBe("one");
  expect(tokenCountForm("ru-RU", BigInt("100000000000000022"))).toBe("few");
  expect(tokenCountForm("ja-JP", 1)).toBe("other");
});

it("localizes display values without changing token expressions", async () => {
  await loadLocaleMessages("de-DE");
  expect(formatFloor(0.125, "de-DE")).toBe("0,125");
  expect(formatCanonical([{ start: BigInt(1000), end: BigInt(1002) }])).toBe(
    "1000-1002"
  );
  expect(tokenInputError("de-DE", "Invalid token format")).toBe(
    t("de-DE", "tokenPicker.input.format")
  );
  expect(tokenInputError("de-DE", "Custom picker limit")).toBe(
    "Custom picker limit"
  );
});
