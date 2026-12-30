import { render, screen } from "@testing-library/react";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";
import type { ChainActionState } from "@/components/chain-identity/useChainAction";
import type { ChainDraftPayer } from "@/lib/chain-identity/feePayer";
import { ratingDraft } from "@/__tests__/lib/chain-identity/chainDraftFixture";

const IDENTITY_LINE =
  "Fee: at most 0.000001 $fake6529, from your identity's balance.";
const WALLET_LINE =
  "Fee: at most 0.000001 $fake6529, from this wallet's balance.";
const UNNAMED_LINE = "Fee: at most 0.000001 $fake6529.";
const JOIN_LINE =
  "Fee: at most 0.000001 $fake6529, from that identity's balance.";
const OTHER_WALLET = "0x00000000000000000000000000000000000000bb";

const IDENTITY_PAYS: ChainDraftPayer = {
  kind: "identity",
  account: `0x${"0a".repeat(32)}`,
  signs: false,
};
// The signing wallet pays.
const WALLET_PAYS: ChainDraftPayer = {
  kind: "wallet",
  account: OTHER_WALLET,
  signs: true,
};
// Another wallet pays: the identity's first wallet, for this browser's key.
const OTHER_PAYS: ChainDraftPayer = { ...WALLET_PAYS, signs: false };

const confirm = (
  payer: "identity" | "wallet",
  draftPayer: ChainDraftPayer | null,
  keyType: 1 | 2 = 1
): ChainActionState => ({
  kind: "confirm",
  maxFee: 1_000_000_000_000n,
  payer,
  draftPayer,
  keyType,
  draft: ratingDraft({ keyType }),
});

function show(
  ruleVersion: number | null,
  state: ChainActionState,
  feeText?: (amount: string) => string
) {
  render(
    <ChainRuleVersionContext value={ruleVersion}>
      <ChainActionStatus
        state={state}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        feeText={feeText}
      />
    </ChainRuleVersionContext>
  );
}

const joinText = (amount: string) =>
  `Fee: at most ${amount} $fake6529, from that identity's balance.`;

describe("before the switch (rule version 6)", () => {
  it("says the identity pays a change signed for it", () => {
    show(6, confirm("identity", null));
    expect(screen.getByText(IDENTITY_LINE)).toBeInTheDocument();
  });

  it("keeps today's identity line even if a draft names a wallet", () => {
    show(6, confirm("identity", WALLET_PAYS));
    expect(screen.getByText(IDENTITY_LINE)).toBeInTheDocument();
  });

  it("says the wallet pays a change with no identity behind it", () => {
    show(6, confirm("wallet", null));
    expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
  });

  it("uses the join line while the joined identity pays", () => {
    show(6, confirm("identity", null), joinText);
    expect(screen.getByText(JOIN_LINE)).toBeInTheDocument();
  });
});

describe("from the switch (rule version 7)", () => {
  it("names the identity when the draft says it pays", () => {
    show(7, confirm("identity", IDENTITY_PAYS));
    expect(screen.getByText(IDENTITY_LINE)).toBeInTheDocument();
  });

  it("names this wallet when the draft says the signing wallet pays", () => {
    show(7, confirm("identity", WALLET_PAYS));
    expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
  });

  it("names the paying wallet for this browser's key", () => {
    show(7, confirm("identity", OTHER_PAYS, 2));
    expect(
      screen.getByText(
        "Fee: at most 0.000001 $fake6529, from wallet 0x000000…0000bb."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(WALLET_LINE)).not.toBeInTheDocument();
  });

  it("names a paying wallet that isn't the one signing", () => {
    show(7, confirm("identity", OTHER_PAYS, 1));
    expect(
      screen.getByText(
        "Fee: at most 0.000001 $fake6529, from wallet 0x000000…0000bb."
      )
    ).toBeInTheDocument();
  });

  it("drops the join line when the draft says the wallet pays", () => {
    show(7, confirm("identity", WALLET_PAYS), joinText);
    expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
    expect(screen.queryByText(JOIN_LINE)).not.toBeInTheDocument();
  });

  it("keeps the join line when the draft says the identity pays", () => {
    show(7, confirm("identity", IDENTITY_PAYS), joinText);
    expect(screen.getByText(JOIN_LINE)).toBeInTheDocument();
  });

  it("names no payer when the draft doesn't say", () => {
    show(7, confirm("identity", null), joinText);
    expect(screen.getByText(UNNAMED_LINE)).toBeInTheDocument();
    expect(screen.queryByText(JOIN_LINE)).not.toBeInTheDocument();
  });

  it("still says the wallet pays a change with no identity behind it", () => {
    show(7, confirm("wallet", null));
    expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
  });
});

describe("while the rule version is unknown", () => {
  it("names no payer for a change signed for an identity", () => {
    show(null, confirm("identity", IDENTITY_PAYS));
    expect(screen.getByText(UNNAMED_LINE)).toBeInTheDocument();
  });

  it("names no payer even when the draft names a wallet", () => {
    show(null, confirm("identity", WALLET_PAYS));
    expect(screen.getByText(UNNAMED_LINE)).toBeInTheDocument();
  });

  it("says the wallet pays a change with no identity behind it", () => {
    show(null, confirm("wallet", null));
    expect(screen.getByText(WALLET_LINE)).toBeInTheDocument();
  });
});
