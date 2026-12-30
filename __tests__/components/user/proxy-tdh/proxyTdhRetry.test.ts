import { QueryClient, type DefaultOptions } from "@tanstack/react-query";
import { shouldRetryQuery } from "@/components/react-query-wrapper/utils/query-utils";
import { proxyTdhRetry } from "@/components/user/proxy-tdh/proxyTdhRetry";
import { PtdhAnswerError, PtdhTooManyError } from "@/lib/chain-ptdh/gateway";

type Retry = NonNullable<DefaultOptions["queries"]>["retry"];

// A client that sets no retry leaves the key out.
const ruleWith = (retry: Retry) =>
  proxyTdhRetry(
    new QueryClient({
      defaultOptions: { queries: retry === undefined ? {} : { retry } },
    })
  );

const NO_ANSWER = new PtdhAnswerError("The 6529 Network sent no answer.");

describe("proxyTdhRetry", () => {
  it.each([[shouldRetryQuery], [true], [5], [undefined]])(
    "never retries a list too long to read, with a client retry of %p",
    (retry) => {
      expect(ruleWith(retry)(0, new PtdhTooManyError())).toBe(false);
    }
  );

  it("retries any other failure as the app's client rule does", () => {
    const rule = ruleWith(shouldRetryQuery);
    for (const count of [0, 1, 2, 3]) {
      expect(rule(count, NO_ANSWER)).toBe(shouldRetryQuery(count, NO_ANSWER));
    }
    expect(rule(0, NO_ANSWER)).toBe(true);
    expect(rule(3, NO_ANSWER)).toBe(false);
  });

  it.each([
    [false, 0, false],
    [true, 9, true],
    [2, 1, true],
    [2, 2, false],
    [undefined, 2, true],
    [undefined, 3, false],
  ] as const)(
    "reads a client retry of %p at failure %p as %p",
    (retry, count, retries) => {
      expect(ruleWith(retry)(count, NO_ANSWER)).toBe(retries);
    }
  );
});
