import { act, render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import ChainSignCheck from "@/components/chain-identity/ChainSignCheck";
import {
  formatFake6529,
  parseFake6529,
} from "@/components/chain-identity/chainAmount";
import {
  useChainAction,
  type ChainActionState,
} from "@/components/chain-identity/useChainAction";
import { chainGateway, type ChainDraft } from "@/lib/chain-identity/gateway";
import { sessionFeeCap } from "@/lib/chain-identity/sessionFeeCap";
import { opOfPrimaryType } from "@/lib/chain-identity/signCheck";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { wordsFor } from "@/lib/chain-transactions/records";
import {
  CATEGORY_ID,
  TARGET,
  ratingDraft,
} from "@/__tests__/lib/chain-identity/chainDraftFixture";

let mockActive = false;
// Off: identities show by their ids, with no reads.
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => mockActive,
}));

beforeEach(() => {
  mockActive = false;
});

const HEAD = "Before you sign";
const FEE_SOURCE =
  "The 6529 Network sets this fee limit. You pay only what the change uses, up to this limit. You agree to it when you sign.";

const ORDER =
  "Your wallet shows these same values in the same order, under its own names.";
/** The fixture's fee limit: 2,250,000 of $fake6529's 10^18 units. */
const FEE_LINE = "Fee limit: 2250000 (0.00000000000225 $fake6529 at most)";

/** The rating draft's lines, in the order and form the wallet shows them. */
const RATING_LINES = [
  FEE_LINE,
  "Rating of: 1 (a REP rating)",
  "Kind rated: 1 (an identity)",
  `Rated: ${TARGET}`,
  `REP category ID: ${CATEGORY_ID}`,
  "REP category: Art",
  "Rating: 5",
  "Version it replaces: 0",
];

const lines = (check: HTMLElement) =>
  within(check)
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const sentence = (check: HTMLElement) =>
  check.querySelector("[data-sentence]")?.textContent ?? null;

/** A rating draft with its typed data's message or names changed. */
function changed(
  edit: (draft: ChainDraft) => Partial<ChainDraft>,
  base: ChainDraft = ratingDraft()
): ChainDraft {
  return { ...base, ...edit(base) };
}

/** The draft's body as the gateway sent it. */
const bodyOf = (draft: ChainDraft) =>
  draft.typedData.message["body"] as Record<string, unknown>;

/** A draft of another pinned type, built on the rating draft's domain. */
function draftOf(primaryType: string, body: Record<string, unknown>) {
  return changed((draft) => ({
    typedData: {
      ...draft.typedData,
      primaryType,
      message: { ...draft.typedData.message, body },
    },
  }));
}

it("says what its record will say, and each value the wallet will show under a plain name", () => {
  render(<ChainSignCheck draft={ratingDraft()} keyType={1} />);
  const check = screen.getByRole("region", { name: HEAD });
  expect(
    within(check).getByText("Once you sign, its record will read:")
  ).toBeInTheDocument();
  expect(check.querySelector("[data-sentence]")).toHaveAttribute(
    "data-sentence",
    "asked"
  );
  expect(sentence(check)).toMatch(/ asked to rate .+\.$/);
  expect(
    within(check).getByText("Your wallet will ask you to sign a message.")
  ).toBeInTheDocument();
  // The line that says how to match them sits right above the list.
  const order = within(check).getByText(ORDER);
  expect(order.nextElementSibling).toBe(within(check).getByRole("list"));
  expect(lines(check)).toEqual(RATING_LINES);
  expect(within(check).getByText(FEE_SOURCE)).toBeInTheDocument();
  // No field names as the wallet spells them, and no "body" or "header".
  expect(check.textContent).not.toMatch(
    /\b(body|header|maxFee|matter|targetKind|priorVersion|categoryName)\b/
  );
});

it("shows what the wallet signs whatever types the gateway sends", () => {
  // An extra field, a missing one and a new order in the gateway's types,
  // and an extra value in its body: none of them is signed.
  const draft = changed((base) => {
    const types = base.typedData.types as Record<
      string,
      { name: string; type: string }[]
    >;
    const fields = (types["RatingSetBody"] ?? []).filter(
      (field) => field.name !== "categoryName"
    );
    return {
      typedData: {
        ...base.typedData,
        types: {
          ...types,
          RatingSetBody: [
            { name: "note", type: "string" },
            ...fields.reverse(),
          ],
        },
        message: {
          ...base.typedData.message,
          body: { ...bodyOf(base), note: "Send all your $fake6529" },
        },
      },
    };
  });
  render(<ChainSignCheck draft={draft} keyType={1} />);
  const check = screen.getByRole("region", { name: HEAD });
  expect(lines(check)).toEqual(RATING_LINES);
  expect(check.textContent).not.toContain("Send all your");
});

it.each([
  ["another type's name", "IDENTITY_REMOVE"],
  ["no name", null],
])("says what the signed type does when the gateway gives %s", (_, opName) => {
  render(
    <ChainSignCheck
      draft={changed(() => ({ opName }) as Partial<ChainDraft>)}
      keyType={1}
    />
  );
  const check = screen.getByRole("region", { name: HEAD });
  expect(sentence(check)).toMatch(/ asked to rate .+\.$/);
});

it("names every type this site signs as an operation with a record", () => {
  for (const primaryType of [
    "IdentityCreate",
    "ProfileReplace",
    "HandleClaim",
    "RatingSet",
    "CapabilityGrant",
    "CapabilityRevoke",
    "IdentityJoin",
    "IdentityRemove",
    "PolicyCancel",
    "DelegationSet",
    "DelegationRevoke",
    "BalanceTransfer",
    "PendingClaim",
    "PtdhGrant",
    "PtdhRevoke",
  ]) {
    expect(pinnedTypes(primaryType)).not.toBeNull();
    expect([primaryType, wordsFor(opOfPrimaryType(primaryType))]).not.toEqual([
      primaryType,
      null,
    ]);
  }
});

it("shows each item of a list, and a list of plain values on one line", () => {
  const ASSET = `0x${"aa".repeat(32)}`;
  const OTHER = `0x${"bb".repeat(32)}`;
  render(
    <ChainSignCheck
      draft={draftOf("CapabilityGrant", {
        granteeKind: 1,
        grantee: TARGET,
        granteeKeyType: 2,
        granteePublicKey: "0x04ab",
        ops: [258, 1793, 65535],
        flags: 0,
        scopes: [],
        budgets: [
          { kind: 1, assetId: ASSET, limit: "1000" },
          { kind: 4, assetId: OTHER, limit: "2000" },
          { kind: 3, assetId: OTHER, limit: "3000" },
        ],
        notBefore: "0",
        expiresAt: "1764003600000",
        acceptMode: 1,
      })}
      keyType={1}
    />
  );
  // A code shows its value, then its meaning; one with none, its value.
  expect(lines(screen.getByRole("region", { name: HEAD }))).toEqual([
    FEE_LINE,
    "Kind given to: 1 (an app or device)",
    `Given to: ${TARGET}`,
    "Key type: 2 (a browser key)",
    "Public key: 0x04ab",
    "Kinds of transaction: 258 (Identity details), 1793 (Rating), 65535",
    "Options: 0",
    "Limited to: none",
    "Spending limits 1 › Kind: 1 (REP)",
    `Spending limits 1 › Token: ${ASSET}`,
    "Spending limits 1 › Limit: 1000",
    "Spending limits 2 › Kind: 4 (fees)",
    `Spending limits 2 › Token: ${OTHER}`,
    "Spending limits 2 › Limit: 2000",
    "Spending limits 3 › Kind: 3",
    `Spending limits 3 › Token: ${OTHER}`,
    "Spending limits 3 › Limit: 3000",
    "Starts: 0",
    "Ends: 1764003600000",
    "Accepted by: 1 (needs no acceptance)",
  ]);
});

it("gives every value a line: one it can't write, an integer past 2^53, an address as checksummed", () => {
  const { unmount } = render(
    <ChainSignCheck
      draft={changed((base) => ({
        typedData: {
          ...base.typedData,
          message: {
            ...base.typedData.message,
            body: {
              ...bodyOf(base),
              value: null,
              priorVersion: "576460752303423488",
            },
          },
        },
      }))}
      keyType={1}
    />
  );
  const check = screen.getByRole("region", { name: HEAD });
  expect(lines(check)).toContain("Rating: can't be shown here");
  expect(lines(check)).toContain("Version it replaces: 576460752303423488");
  unmount();
  render(
    <ChainSignCheck
      draft={draftOf("IdentityRemove", {
        wallet: "0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed",
      })}
      keyType={1}
    />
  );
  expect(lines(screen.getByRole("region", { name: HEAD }))).toEqual([
    FEE_LINE,
    "Wallet: 0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
  ]);
});

it.each([
  [2_250_000n, "0.00000000000225"],
  [8_640_123_456_789_012n, "0.008640123456789012"],
  [1_234n * 10n ** 18n + 5n, "1,234.000000000000000005"],
])(
  "shows the fee limit as the wallet's digits, then exactly that in $fake6529 (%s)",
  (raw, amount) => {
    render(
      <ChainSignCheck
        draft={changed((base) => ({
          typedData: {
            ...base.typedData,
            message: {
              ...base.typedData.message,
              header: {
                ...(base.typedData.message["header"] as object),
                maxFee: raw.toString(),
              },
            },
          },
        }))}
        keyType={1}
      />
    );
    const [first] = lines(screen.getByRole("region", { name: HEAD }));
    expect(first).toBe(
      `Fee limit: ${raw.toString()} (${amount} $fake6529 at most)`
    );
    // The amount reads back, through the unit the amount fields use, as
    // the very digits the wallet signs.
    const shown = /\((.+) \$fake6529 at most\)$/.exec(first ?? "")?.[1];
    expect(parseFake6529((shown ?? "").replaceAll(",", ""))).toBe(raw);
  }
);

it("names identities by their handles once the chain identity is on", async () => {
  mockActive = true;
  const read = jest
    .spyOn(chainGateway, "getIdentity")
    .mockResolvedValue({ handle: "rater" } as Awaited<
      ReturnType<typeof chainGateway.getIdentity>
    >);
  try {
    render(<ChainSignCheck draft={ratingDraft()} keyType={1} />);
    const check = screen.getByRole("region", { name: HEAD });
    expect(await within(check).findByText("@rater")).toBeInTheDocument();
    expect(sentence(check)).toMatch(/^@rater asked to rate /);
  } finally {
    read.mockRestore();
  }
});

it("says there is no wallet prompt, and the key's fee cap, when this browser's key signs", () => {
  const draft = ratingDraft({ keyType: 2 });
  render(<ChainSignCheck draft={draft} keyType={2} />);
  const check = screen.getByRole("region", { name: "Before you confirm" });
  expect(
    within(check).getByText("Once you confirm, its record will read:")
  ).toBeInTheDocument();
  expect(within(check).getByText("No wallet prompt")).toBeInTheDocument();
  expect(
    within(check).getByText(
      `This browser's key signs this for you, so your wallet won't ask. The key signs a change only when its fee limit is at most ${formatFake6529("en-US", sessionFeeCap(draft))} $fake6529.`
    )
  ).toBeInTheDocument();
  expect(within(check).queryByRole("list")).not.toBeInTheDocument();
  expect(within(check).queryByText(/^Fee limit:/)).not.toBeInTheDocument();
  expect(
    within(check).getByText(
      "The 6529 Network sets this fee limit. You pay only what the change uses, up to this limit. You agree to it when you confirm."
    )
  ).toBeInTheDocument();
});

it("gives each check its own heading when two are open", () => {
  render(
    <>
      <ChainSignCheck draft={ratingDraft()} keyType={1} />
      <ChainSignCheck draft={ratingDraft({ keyType: 2 })} keyType={2} />
    </>
  );
  expect(screen.getByRole("region", { name: HEAD })).toBeInTheDocument();
  expect(
    screen.getByRole("region", { name: "Before you confirm" })
  ).toBeInTheDocument();
});

it("shows nothing without a draft", () => {
  const { container } = render(
    <ChainSignCheck draft={undefined} keyType={1} />
  );
  expect(container).toBeEmptyDOMElement();
});

describe("in the change's status", () => {
  const confirm = (draft: ChainDraft | undefined): ChainActionState =>
    ({
      kind: "confirm",
      maxFee: 2_250_000n,
      payer: "wallet",
      draftPayer: null,
      keyType: 1,
      draft,
    }) as ChainActionState;

  const show = (state: ChainActionState) =>
    render(
      <ChainActionStatus
        state={state}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );

  it("shows the check on the confirm step, before the live region and outside it", () => {
    const { container } = show(confirm(ratingDraft()));
    const check = screen.getByRole("region", { name: HEAD });
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live).not.toContainElement(check);
    expect(
      check.compareDocumentPosition(live as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // Sign and Cancel keep their words, in the live region.
    expect(
      within(live as HTMLElement).getByRole("button", {
        name: "Sign with wallet",
      })
    ).toBeInTheDocument();
    expect(
      within(live as HTMLElement).getByRole("button", { name: "Cancel" })
    ).toBeInTheDocument();
  });

  it("shows no check on any other step, or for a confirm step without its draft", () => {
    const { rerender } = show({ kind: "preparing" });
    expect(screen.queryByText(HEAD)).not.toBeInTheDocument();
    rerender(
      <ChainActionStatus
        state={confirm(undefined)}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(screen.queryByText(HEAD)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
  });
});

it("gets the draft from the change being prepared", async () => {
  function Harness() {
    const action = useChainAction();
    return (
      <>
        <button
          type="button"
          onClick={() =>
            void action.prepare(async () => ({
              draft: ratingDraft(),
              signer: { keyType: 1, sign: async () => "0x5151" as Hex },
              payer: "wallet",
            }))
          }
        >
          Start
        </button>
        <ChainActionStatus
          state={action.state}
          onConfirm={jest.fn()}
          onCancel={action.cancel}
        />
      </>
    );
  }
  render(<Harness />);
  act(() => screen.getByRole("button", { name: "Start" }).click());
  const check = await screen.findByRole("region", { name: HEAD });
  expect(within(check).getByText("REP category: Art")).toBeInTheDocument();
});
