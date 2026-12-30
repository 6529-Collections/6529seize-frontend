import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { DELEGATION_ABI } from "@/abis/abis";
import { DelegationSubmitGroups } from "@/components/delegation/DelegationFormParts";
import { DELEGATION_CONTRACT } from "@/constants/constants";

import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";

jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: jest.fn(() => false),
}));

jest.mock("wagmi", () => ({
  useWriteContract: jest.fn(),
  useWaitForTransactionReceipt: jest.fn(),
}));

const mockWriteContract = jest.fn();
const mockUseWriteContract = useWriteContract as jest.Mock;
const mockUseWaitForTransactionReceipt =
  useWaitForTransactionReceipt as jest.Mock;

describe("DelegationSubmitGroups", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseWriteContract.mockReturnValue({
      writeContract: mockWriteContract,
      data: undefined,
      error: undefined,
    });
    mockUseWaitForTransactionReceipt.mockReturnValue({
      isLoading: false,
      isSuccess: false,
      isError: false,
      error: undefined,
    });
  });

  it("displays errors when validation fails", () => {
    Object.defineProperty(global, "scrollBy", {
      value: jest.fn(),
      writable: true,
    });
    const validate = jest.fn().mockReturnValue(["err"]);
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={{}}
        showCancel={false}
        gasError={undefined}
        validate={validate}
        onHide={jest.fn()}
        onSetToast={jest.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(mockWriteContract).not.toHaveBeenCalled();
    expect(screen.getByText("err")).toBeInTheDocument();
  });

  it("validates against the time of the submit click", () => {
    Object.defineProperty(globalThis, "scrollBy", {
      value: jest.fn(),
      writable: true,
    });
    const submittedAtMs = Date.parse("2026-10-14T19:00:00Z");
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(submittedAtMs);
    const validate = jest.fn().mockReturnValue(["too soon"]);
    try {
      render(
        <DelegationSubmitGroups
          title="T"
          writeParams={{
            address: DELEGATION_CONTRACT.contract,
            abi: DELEGATION_ABI,
            chainId: DELEGATION_CONTRACT.chain_id,
            functionName: "registerDelegationAddress",
            args: [],
          }}
          showCancel={false}
          gasError={undefined}
          validate={validate}
          onHide={jest.fn()}
          onSetToast={jest.fn()}
        />
      );
      expect(validate).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    } finally {
      nowSpy.mockRestore();
    }
    expect(validate).toHaveBeenCalledWith(submittedAtMs);
    expect(mockWriteContract).not.toHaveBeenCalled();
    expect(screen.getByText("too soon")).toBeInTheDocument();
  });

  it("clears validation errors before a valid resubmission", () => {
    Object.defineProperty(globalThis, "scrollBy", {
      value: jest.fn(),
      writable: true,
    });
    const validate = jest
      .fn()
      .mockReturnValueOnce(["Missing or invalid New Address"])
      .mockReturnValue([]);

    render(
      <DelegationSubmitGroups
        title="Updating Delegation"
        writeParams={{ functionName: "updateDelegationAddress" }}
        showCancel={false}
        gasError={undefined}
        validate={validate}
        onHide={jest.fn()}
        onSetToast={jest.fn()}
      />
    );

    const submitButton = screen.getByRole("button", { name: "Submit" });
    fireEvent.click(submitButton);
    expect(
      screen.getByText("Missing or invalid New Address")
    ).toBeInTheDocument();

    fireEvent.click(submitButton);

    expect(
      screen.queryByText("Missing or invalid New Address")
    ).not.toBeInTheDocument();
    expect(mockWriteContract).toHaveBeenCalledWith({
      functionName: "updateDelegationAddress",
    });
  });

  it("calls writeContract on valid submit", () => {
    const onSetToast = jest.fn();
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={{ foo: "bar", functionName: "registerDelegationAddress" }}
        showCancel={true}
        gasError={undefined}
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={onSetToast}
      />
    );
    expect(screen.getByText("Cancel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(mockWriteContract).toHaveBeenCalledWith({
      foo: "bar",
      functionName: "registerDelegationAddress",
    });
    expect(onSetToast).toHaveBeenCalledWith({
      status: "confirm_wallet",
      title: "T",
    });
  });

  it("passes form-specific settlement handling as Wagmi mutation options", () => {
    const onWriteSettled = jest.fn();
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={{ functionName: "registerDelegationAddress" }}
        showCancel={false}
        gasError={undefined}
        onWriteSettled={onWriteSettled}
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={jest.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(mockWriteContract).toHaveBeenCalledWith(
      { functionName: "registerDelegationAddress" },
      { onSettled: onWriteSettled }
    );
  });

  it("allows retrying after a previous gas error", () => {
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={{ functionName: "registerDelegationAddress" }}
        showCancel={false}
        gasError="CANNOT ESTIMATE GAS"
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={jest.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(mockWriteContract).toHaveBeenCalledWith({
      functionName: "registerDelegationAddress",
    });
  });

  it("does not submit while writeParams lack a functionName", () => {
    const onSetToast = jest.fn();
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={{ foo: "bar", functionName: undefined }}
        showCancel={false}
        gasError={undefined}
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={onSetToast}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(mockWriteContract).not.toHaveBeenCalled();
    expect(onSetToast).not.toHaveBeenCalled();
  });

  it.each([
    ["submitted", true, false],
    ["success", false, true],
  ] as const)(
    "maps a confirmed transaction to the shared %s modal state",
    (status, isLoading, isSuccess) => {
      const onSetToast = jest.fn();
      mockUseWriteContract.mockReturnValue({
        writeContract: mockWriteContract,
        data: "0xabc",
        error: undefined,
      });
      mockUseWaitForTransactionReceipt.mockReturnValue({
        isLoading,
        isSuccess,
        isError: false,
        error: undefined,
      });

      render(
        <DelegationSubmitGroups
          title="Register Delegation"
          writeParams={{ foo: "bar" }}
          showCancel={false}
          gasError={undefined}
          validate={() => []}
          onHide={jest.fn()}
          onSetToast={onSetToast}
        />
      );

      expect(onSetToast).toHaveBeenCalledWith({
        status,
        title: "Register Delegation",
        transactionHash: "0xabc",
      });
    }
  );

  it("does not replay a successful receipt when the translated title changes", () => {
    const onSetToast = jest.fn();
    mockUseWriteContract.mockReturnValue({
      data: "0xabc",
      writeContract: mockWriteContract,
    });
    mockUseWaitForTransactionReceipt.mockReturnValue({ isSuccess: true });
    const props = {
      writeParams: {
        address: DELEGATION_CONTRACT.contract,
        abi: DELEGATION_ABI,
        chainId: DELEGATION_CONTRACT.chain_id,
        functionName: "registerDelegationAddress",
        args: [],
      },
      showCancel: false,
      validate: () => [],
      onHide: jest.fn(),
      onSetToast,
    };
    const { rerender } = render(
      <DelegationSubmitGroups {...props} title="Register Delegation" />
    );
    expect(onSetToast).toHaveBeenCalledTimes(1);
    rerender(
      <DelegationSubmitGroups {...props} title="Enregistrer la délégation" />
    );
    expect(onSetToast).toHaveBeenCalledTimes(1);
    expect(mockWriteContract).not.toHaveBeenCalled();
  });

  it("uses the latest listener only for new wallet and receipt events", () => {
    const first = jest.fn();
    const next = jest.fn();
    const writeError = new Error("Request rejected Request Arguments");
    mockUseWriteContract.mockReturnValue({
      writeContract: mockWriteContract,
      error: writeError,
    });
    const props = {
      writeParams: {
        address: DELEGATION_CONTRACT.contract,
        abi: DELEGATION_ABI,
        chainId: DELEGATION_CONTRACT.chain_id,
        functionName: "registerDelegationAddress",
        args: [],
      },
      showCancel: false,
      validate: () => [],
      onHide: jest.fn(),
    };
    const { rerender } = render(
      <DelegationSubmitGroups {...props} title="Register" onSetToast={first} />
    );
    expect(first).toHaveBeenCalledWith({
      status: "error",
      title: "Register",
      message: "Request rejected",
    });
    const updated = () => (
      <DelegationSubmitGroups {...props} title="Inscrire" onSetToast={next} />
    );
    rerender(updated());
    expect(next).not.toHaveBeenCalled();

    mockUseWriteContract.mockReturnValue({
      writeContract: mockWriteContract,
      data: "0xabc",
    });
    mockUseWaitForTransactionReceipt.mockReturnValue({ isLoading: true });
    rerender(updated());
    expect(next).toHaveBeenCalledWith({
      status: "submitted",
      title: "Inscrire",
      transactionHash: "0xabc",
    });
    expect(first).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(mockWriteContract).not.toHaveBeenCalled();
  });

  it("shows receipt errors instead of success toast", () => {
    const onSetToast = jest.fn();
    mockUseWriteContract.mockReturnValue({
      writeContract: mockWriteContract,
      data: "0xabc",
      error: undefined,
    });
    mockUseWaitForTransactionReceipt.mockReturnValue({
      isLoading: false,
      isSuccess: false,
      isError: true,
      error: new Error("receipt failed Request Arguments"),
    });

    render(
      <DelegationSubmitGroups
        title="Register Delegation"
        writeParams={{ foo: "bar" }}
        showCancel={false}
        gasError={undefined}
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={onSetToast}
      />
    );

    expect(onSetToast).toHaveBeenCalledWith({
      status: "error",
      title: "Register Delegation Failed",
      message: "receipt failed",
      transactionHash: "0xabc",
    });
    expect(onSetToast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        status: "success",
        title: "Register Delegation",
      })
    );
  });

  it("offers the website instead of submitting with 6529 Desktop browser forwarding", () => {
    jest.mocked(useIsDesktopBrowserWallet).mockReturnValue(true);
    render(
      <DelegationSubmitGroups
        title="T"
        writeParams={
          {
            functionName: "registerDelegationAddress",
          } as React.ComponentProps<
            typeof DelegationSubmitGroups
          >["writeParams"]
        }
        showCancel={true}
        gasError={undefined}
        validate={() => []}
        onHide={jest.fn()}
        onSetToast={jest.fn()}
      />
    );
    expect(
      screen.queryByRole("button", { name: "Submit" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue in your browser" })
    ).toBeInTheDocument();
    expect(mockWriteContract).not.toHaveBeenCalled();
  });
});
