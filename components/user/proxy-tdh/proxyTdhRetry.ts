import type { QueryClient } from "@tanstack/react-query";
import { PtdhTooManyError } from "@/lib/chain-ptdh/gateway";

/**
 * The Proxy TDH tab's retry rule: the query client's own, except that a list
 * too long to read is never read again. It stays too long, and each retry
 * would read all of its pages again behind "Reading…" before the tab says so.
 *
 * The client's rule is read as TanStack Query reads it: a function as is, a
 * number as a count of retries, true as always, and, when it sets none,
 * TanStack's browser default of 3. This tab reads only in the browser.
 */
export function proxyTdhRetry(client: QueryClient) {
  const retry = client.getDefaultOptions().queries?.retry;
  return (failureCount: number, error: Error): boolean => {
    if (error instanceof PtdhTooManyError) {
      return false;
    }
    if (typeof retry === "function") {
      return retry(failureCount, error);
    }
    if (typeof retry === "number") {
      return failureCount < retry;
    }
    return retry ?? failureCount < 3;
  };
}
