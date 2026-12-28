import { render, screen, waitFor } from "@testing-library/react";
import NextGenContractWriteStatus from "@/components/nextGen/NextGenContractWriteStatus";
import { useWaitForTransactionReceipt } from "wagmi";
import * as Helpers from "@/helpers/Helpers";
import { t } from "@/i18n/messages";

jest.mock("wagmi");
jest.mock("@/components/dotLoader/DotLoader", () => () => (
  <span data-testid="loader" />
));

const waitVal: any = { isLoading: false, isSuccess: false, data: undefined };
(useWaitForTransactionReceipt as jest.Mock).mockImplementation(() => waitVal);

jest.spyOn(Helpers, "getTransactionLink").mockImplementation(() => "tx-link");
jest.spyOn(Helpers, "areEqualAddresses").mockImplementation((a, b) => a === b);

describe("NextGenContractWriteStatus", () => {
  afterEach(() => {
    waitVal.isLoading = false;
    waitVal.isSuccess = false;
    waitVal.data = undefined;
  });
  it("shows loading and error", () => {
    render(
      <NextGenContractWriteStatus
        isLoading={true}
        error={{ message: "Transaction failed" }}
      />
    );
    expect(screen.getByText(/Confirm in your wallet/)).toBeInTheDocument();
    expect(screen.getByText("Transaction failed")).toHaveClass("tw-text-error");
  });

  it.each(["shortMessage", "details", "message"])(
    "sanitizes %s before displaying wallet feedback",
    (field) => {
      render(
        <NextGenContractWriteStatus
          isLoading={false}
          error={{ [field]: "password diagnostic placeholder" }}
        />
      );
      expect(
        screen.getByText(t("en-US", "interface.feedback.error.authentication"))
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/diagnostic placeholder/)
      ).not.toBeInTheDocument();
    }
  );

  it("translates receipt states without changing the transaction link", () => {
    const languages = jest.spyOn(globalThis.navigator, "languages", "get");
    try {
      languages.mockReturnValue(["fr-FR"]);
      waitVal.isLoading = true;
      const status = () => (
        <NextGenContractWriteStatus isLoading={false} hash="0x1" error={null} />
      );
      const { rerender } = render(status());
      const submitted = t("fr-FR", "nextgenActions.transaction.submitted");
      expect(submitted).not.toBe("Transaction Submitted");
      expect(screen.getByText(submitted, { exact: false })).toBeInTheDocument();
      expect(
        screen.getByText(t("fr-FR", "nextgenActions.transaction.waiting"), {
          exact: false,
        })
      ).toBeInTheDocument();
      expect(screen.getByRole("link")).toHaveAttribute("href", "tx-link");

      waitVal.isLoading = false;
      waitVal.isSuccess = true;
      rerender(status());
      expect(
        screen.getByText(t("fr-FR", "nextgenActions.transaction.successful"))
      ).toBeInTheDocument();

      waitVal.isSuccess = false;
      rerender(status());
      expect(
        screen.getByText(t("fr-FR", "nextgenActions.transaction.failed"))
      ).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it("renders token list and link", async () => {
    waitVal.data = {
      logs: [
        {
          topics: [
            "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
            "0x0000000000000000000000000000000000000000000000000000000000000000",
            "",
            "0x000000000000000000000000000000000000000000000000000000000000000a",
          ],
        },
      ],
    };
    render(
      <NextGenContractWriteStatus isLoading={false} hash="0x1" error={null} />
    );
    await waitFor(() => screen.getByText("#10"));
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "tx-link");
    expect(screen.getByText(/Token Minted/)).toHaveClass("tw-pt-2");
  });

  it("calls onSuccess when finished", () => {
    const onSuccess = jest.fn();
    waitVal.isSuccess = true;
    render(
      <NextGenContractWriteStatus
        isLoading={false}
        hash="0x1"
        error={null}
        onSuccess={onSuccess}
      />
    );
    expect(onSuccess).toHaveBeenCalled();
  });
});
