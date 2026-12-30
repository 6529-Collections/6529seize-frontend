import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";

import DoScreen from "@/components/transactions/do/DoScreen";
import type { MessageKey } from "@/i18n/messages";
import type {
  DoEntry,
  DoField,
  DoJson,
  DoPickItem,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import {
  DELEGATION_TEST_ENTRY,
  DO_COLLECTION,
  DO_OTHER_WALLET,
  DO_TOKEN,
} from "@/tests/support/doScreenEntries";

/**
 * What the /transactions/do screen's tests share: an entry whose body the
 * screen fills at once, pick items named on the screen, and the screen
 * with a query client of its own. Each test file mocks what the screen
 * reads (the wallet, the fee, the network) before it imports this.
 */

export const fixed = (value: DoJson): DoField => ({
  kind: "fixed",
  value: () => value,
});

/** Every field of the body set by the screen: the form is filled at once. */
export const ALL_FIXED: Readonly<Record<string, DoField>> = {
  collection: fixed(DO_COLLECTION),
  delegate: fixed(DO_OTHER_WALLET),
  useCase: fixed(1),
  allTokens: fixed(0),
  tokenId: fixed(DO_TOKEN),
  expiry: fixed("1798761600"),
};

export const ONLY: DoSay = {
  words: "transactions.doScreen.field" as MessageKey,
};

export const entryWith = (more: Partial<DoEntry>): DoEntry => ({
  ...DELEGATION_TEST_ENTRY,
  fields: ALL_FIXED,
  ...more,
});

/** A pick item named "Chosen: <key>" on the screen. */
export const named = (key: string, value: DoJson): DoPickItem => ({
  key,
  value,
  say: {
    words: "transactions.doScreen.document.file" as MessageKey,
    values: { name: key },
  },
});

export function renderScreen(entry: DoEntry) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DoScreen entry={entry} />
    </QueryClientProvider>
  );
}
