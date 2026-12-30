import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";
import { AuthContext, useAuth } from "@/components/auth/Auth";
import MyStreamWaveMyVoteInput from "@/components/brain/my-stream/votes/MyStreamWaveMyVoteInput";
import {
  showAppToast,
  type AppToastInput,
} from "@/components/utils/toast/AppToast";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { applyWaveDropVoteUpdate } from "@/hooks/waves/invalidateWaveApprovalStatusQueries";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { identityOfWallet } from "@/lib/chain-waves/signing";
import { writeChainVote } from "@/lib/chain-waves/writers";
import { commonApiPost } from "@/services/api/common-api";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => "0x00000000000000000000000000000000000000aa",
}));
jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: () => true,
}));
jest.mock("@/lib/chain-waves/writers", () => ({
  writeChainVote: jest.fn(),
}));
jest.mock("@/components/utils/toast/AppToast", () => ({
  showAppToast: jest.fn(() => "vote-progress"),
}));
jest.mock("react-toastify", () => ({ toast: { dismiss: jest.fn() } }));
jest.mock("@/hooks/waves/invalidateWaveApprovalStatusQueries", () => ({
  applyWaveDropVoteUpdate: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiPost: jest.fn(),
}));

const drop = {
  id: "entry-drop",
  wave: { id: "migrated-wave", voting_credit_type: ApiWaveCreditType.Rep },
  rating: 17,
  realtime_rating: 17,
  raters_count: 2,
  context_profile_context: { rating: 3, min_rating: 0, max_rating: 10 },
} as unknown as ExtendedDrop;

const requestAuth = jest.fn();
const setToast = jest.fn<void, [AppToastInput]>();
const write = jest.mocked(writeChainVote);
const shown = jest.mocked(showAppToast);

// Exercise the real mutation, writer hook and progress adapter together.
// Only the chain boundary supplies the signing and inclusion events.
function MigratedVote() {
  const auth = useAuth();
  return (
    <AuthContext.Provider value={{ ...auth, setToast, requestAuth }}>
      <MyStreamWaveMyVoteInput drop={drop} />
    </AuthContext.Provider>
  );
}

function save() {
  render(<MigratedVote />);
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "5" } });
  const button = screen.getByRole("button", { name: "Save vote" });
  const form = input.closest("form");
  if (!form) throw new Error("Missing vote form");
  const status = within(form).getByRole("status");
  expect(status).toBeEmptyDOMElement();
  fireEvent.click(button);
  return { input, button, status, form };
}

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("keeps My Votes busy through wallet fallback and inclusion", async () => {
  const preflight = createDeferredPromise<void>();
  const signature = createDeferredPromise<void>();
  const inclusion = createDeferredPromise<void>();
  write.mockImplementationOnce(async (_config, _wallet, input) => {
    await preflight.promise;
    input.onWalletFee?.(412_500_000_000_000_000n);
    input.onStage?.("wallet");
    await signature.promise;
    input.onStage?.("sending");
    await inclusion.promise;
    return "sent";
  });
  const { input, button, status, form } = save();
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(status).toBeVisible();
  expect(status).toHaveTextContent("Saving…");
  expect(status).toHaveAttribute("for", input.id);
  expect(button).toHaveAccessibleName("Save vote");
  expect(button).toBeDisabled();
  expect(shown).not.toHaveBeenCalled();
  expect(setToast).not.toHaveBeenCalled();
  preflight.resolve();
  await waitFor(() => expect(shown).toHaveBeenCalledTimes(1));
  expect(write).toHaveBeenCalledWith(
    expect.anything(),
    "0x00000000000000000000000000000000000000aa",
    expect.objectContaining({ dropId: "entry-drop", amount: 5n })
  );
  expect(setToast).toHaveBeenCalledWith({
    type: "warning",
    message:
      "This change's fee, at most 0.4125 $fake6529, is more than this browser's key signs on its own. Check your wallet.",
  });
  expect(setToast.mock.invocationCallOrder[0]).toBeLessThan(
    shown.mock.invocationCallOrder[0] ?? 0
  );
  expect(shown).toHaveBeenLastCalledWith({
    type: "info",
    message: "Waiting for your wallet.",
    autoClose: false,
  });
  expect(input).toHaveAttribute("readonly");
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  signature.resolve();
  await waitFor(() =>
    expect(shown).toHaveBeenLastCalledWith({
      type: "info",
      message: "Sending to the 6529 Network.",
      autoClose: false,
    })
  );
  expect(status).toHaveTextContent("Saving…");
  fireEvent.submit(form);
  expect(write).toHaveBeenCalledTimes(1);
  expect(applyWaveDropVoteUpdate).not.toHaveBeenCalled();
  inclusion.resolve();
  await waitFor(() => expect(input).not.toHaveAttribute("readonly"));
  expect(status).toBeEmptyDOMElement();
  expect(setToast).toHaveBeenCalledTimes(1);
  expect(shown).toHaveBeenCalledTimes(3);
  expect(shown).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "success", title: "Your vote is in." })
  );
  expect(applyWaveDropVoteUpdate).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      context_profile_context: expect.objectContaining({ rating: 5 }),
    }),
    "migrated-wave",
    expect.objectContaining({ fromChain: true })
  );
  expect(write).toHaveBeenCalledTimes(1);
  expect(requestAuth).not.toHaveBeenCalled();
  expect(commonApiPost).not.toHaveBeenCalled();
});

it("restores the draft for an unbound wallet with the identity link", async () => {
  jest.spyOn(chainGateway, "getIdentityByWallet").mockResolvedValue(null);
  write.mockImplementationOnce(async (_config, wallet) => {
    await identityOfWallet(wallet);
    throw new Error("Unexpected identity");
  });
  const { input, status } = save();
  await waitFor(() => expect(setToast).toHaveBeenCalledTimes(1));
  const failure = setToast.mock.calls[0]?.[0];
  expect(failure?.type).toBe("error");
  expect(failure?.title).toBe("Couldn't update your vote.");
  render(<p>{failure?.description}</p>);
  expect(
    screen.getByText(/This wallet has no identity on the 6529 Network yet/)
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "your identity page" })
  ).toHaveAttribute("href", "/network/identity");
  expect(input).toHaveValue("5");
  await waitFor(() => expect(input).not.toHaveAttribute("readonly"));
  expect(status).toBeEmptyDOMElement();
  expect(screen.getByRole("button", { name: "Save vote" })).toBeEnabled();
  expect(shown).not.toHaveBeenCalled();
  expect(applyWaveDropVoteUpdate).not.toHaveBeenCalled();
  expect(requestAuth).not.toHaveBeenCalled();
  expect(commonApiPost).not.toHaveBeenCalled();
});
