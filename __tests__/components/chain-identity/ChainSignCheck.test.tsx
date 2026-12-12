import { act, render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import ChainSignCheck from "@/components/chain-identity/ChainSignCheck";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import {
  useChainAction,
  type ChainActionState,
} from "@/components/chain-identity/useChainAction";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { sessionFeeCap } from "@/lib/chain-identity/sessionFeeCap";
import {
  CATEGORY_ID,
  TARGET,
  ratingDraft,
} from "@/__tests__/lib/chain-identity/chainDraftFixture";

// Names identities without reading their handles.
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => false,
}));

const HEAD = "Before you sign";
const FEE_SOURCE =
  "The 6529 Network gives the fee limit for this change. You agree to it when you sign.";

/** A rating draft whose body also carries a list of `items` items. */
function withList(items: readonly string[]): ChainDraft {
  const draft = ratingDraft();
  const types = draft.typedData.types as Record<
    string,
    readonly { readonly name: string; readonly type: string }[]
  >;
  return {
    ...draft,
    typedData: {
      ...draft.typedData,
      types: {
        ...types,
        RatingSetBody: [
          ...(types["RatingSetBody"] ?? []),
          { name: "tags", type: "string[]" },
        ],
      },
      message: {
        ...draft.typedData.message,
        body: {
          ...(draft.typedData.message["body"] as Record<string, unknown>),
          tags: items,
        },
      },
    },
  };
}

it("says what the change does in its record's words, and each line the wallet will show", () => {
  render(<ChainSignCheck draft={ratingDraft()} keyType={1} />);
  const check = screen.getByRole("region", { name: HEAD });
  // The record's own sentence for a rating, before it is sent.
  const sentence = check.querySelector("[data-sentence]");
  expect(sentence).toHaveAttribute("data-sentence", "asked");
  expect(sentence?.textContent).toMatch(/ asked to rate .+\.$/);
  expect(
    within(check).getByText(
      "Your wallet will ask you to sign a message. Under “body” it shows:"
    )
  ).toBeInTheDocument();
  expect(
    within(check)
      .getAllByRole("listitem")
      .map((item) => item.textContent)
  ).toEqual([
    "matter: 1",
    "targetKind: 1",
    `target: ${TARGET}`,
    `category: ${CATEGORY_ID}`,
    "categoryName: Art",
    "value: 5",
    "priorVersion: 0",
  ]);
  expect(
    within(check).getByText(
      "Under “header”, maxFee reads 2250000: the fee limit, in the smallest units of $fake6529."
    )
  ).toBeInTheDocument();
  expect(within(check).getByText(FEE_SOURCE)).toBeInTheDocument();
  expect(within(check).queryByText("No wallet prompt")).not.toBeInTheDocument();
});

it("says there is no wallet prompt, and the key's fee cap, when this browser's key signs", () => {
  const draft = ratingDraft({ keyType: 2 });
  render(<ChainSignCheck draft={draft} keyType={2} />);
  const check = screen.getByRole("region", { name: HEAD });
  expect(within(check).getByText("No wallet prompt")).toBeInTheDocument();
  expect(
    within(check).getByText(
      `This browser's key signs this for you, so your wallet won't ask. The key signs a change only when its fee limit is at most ${formatFake6529("en-US", sessionFeeCap(draft))} $fake6529.`
    )
  ).toBeInTheDocument();
  expect(within(check).queryByRole("list")).not.toBeInTheDocument();
  expect(within(check).queryByText(/maxFee/)).not.toBeInTheDocument();
  expect(within(check).getByText(FEE_SOURCE)).toBeInTheDocument();
});

it.each([
  [[], "tags: an empty list"],
  [["a"], "tags: a list of 1 item"],
  [["a", "b"], "tags: a list of 2 items"],
])("shows a list the wallet will show by its count (%j)", (items, line) => {
  render(<ChainSignCheck draft={withList(items)} keyType={1} />);
  expect(screen.getAllByRole("listitem").at(-1)?.textContent).toBe(line);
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
  expect(within(check).getByText("categoryName: Art")).toBeInTheDocument();
});
