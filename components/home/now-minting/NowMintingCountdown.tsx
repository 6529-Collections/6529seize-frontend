import {
  type MintCountdownState,
  useMintCountdownState,
} from "@/hooks/useMintCountdownState";
import NowMintingCountdownActive from "./NowMintingCountdownActive";
import NowMintingCountdownLoading from "./NowMintingCountdownLoading";
import NowMintingCountdownStatus from "./NowMintingCountdownStatus";

interface NowMintingCountdownProps {
  readonly variant?: "default" | "home";
  readonly nftId: number;
  readonly contract: string;
  readonly chainId: number;
  readonly hideMintBtn?: boolean;
  readonly mintInBrowser?: boolean;
  readonly hideNextDrop?: boolean;
  readonly fullWidth?: boolean;
}

export default function NowMintingCountdown({
  variant = "default",
  nftId,
  contract,
  chainId,
  hideMintBtn,
  mintInBrowser = false,
  hideNextDrop,
  fullWidth,
}: NowMintingCountdownProps) {
  const canMintInBrowser = variant === "home" && mintInBrowser;
  const state = useMintCountdownState(nftId, {
    contract,
    chainId,
    hideMintBtn,
    canMintInBrowser,
  });

  return (
    <div
      className={`tw-group tw-relative tw-mt-auto ${fullWidth ? "tw-w-full" : ""}`}
    >
      <NowMintingCountdownContent
        state={state}
        mintInBrowser={canMintInBrowser}
        variant={variant}
        {...(hideNextDrop !== undefined && { hideNextDrop })}
      />
    </div>
  );
}

function NowMintingCountdownContent({
  state,
  mintInBrowser,
  variant,
  hideNextDrop,
}: {
  readonly state: MintCountdownState;
  readonly mintInBrowser: boolean;
  readonly variant: "default" | "home";
  readonly hideNextDrop?: boolean;
}) {
  switch (state.type) {
    case "loading":
      return variant === "home" ? (
        <div aria-hidden="true" className="tw-h-[182px] md:tw-h-[190px]" />
      ) : (
        <NowMintingCountdownLoading />
      );
    case "error":
    case "sold_out":
    case "finalized":
      return (
        <NowMintingCountdownStatus
          type={state.type}
          {...(hideNextDrop !== undefined && { hideNextDrop })}
        />
      );
    case "countdown":
      return (
        <NowMintingCountdownActive
          countdown={state.countdown}
          mintInBrowser={mintInBrowser}
          variant={variant}
        />
      );
  }
}
