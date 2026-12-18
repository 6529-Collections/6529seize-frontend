import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SigningDeviceNotices } from "@/components/preferences/devices-security/SigningDeviceNotices";
import type { ApiDeviceSecurityNotice } from "@/generated/models/ApiDeviceSecurityNotice";
import { acknowledgeDeviceGrant } from "@/services/api/device-grants-api";

let mockNotices: ApiDeviceSecurityNotice[] | null | undefined = [];
const mockRemoveNotice = jest.fn(async () => undefined);
let mockLocalKeys: readonly string[] = [];
let mockLocalGrantIds: readonly string[] | undefined;
let mockE2ee: { status: string; localDeviceKey: string | null } = {
  status: "idle",
  localDeviceKey: null,
};

jest.mock("@/hooks/device-signing/useSignedMessagesAccount", () => ({
  useSignedMessagesAccount: () => "0xwallet",
}));
jest.mock("@/hooks/device-signing/useDeviceSecurityNotices", () => ({
  ...jest.requireActual("@/hooks/device-signing/useDeviceSecurityNotices"),
  useDeviceSecurityNotices: () => ({
    notices: mockNotices,
    removeNotice: mockRemoveNotice,
  }),
}));
jest.mock("@/hooks/device-signing/useLocalDeviceKeys", () => ({
  useLocalDeviceKeys: () => ({
    loaded: true,
    failed: false,
    publicKeys: mockLocalKeys,
    grant: null,
  }),
}));
jest.mock("@/components/device-signing/signedMessagesNoticeStorage", () => ({
  useSignedMessagesNoticeState: () => ({ localGrantIds: mockLocalGrantIds }),
}));
jest.mock("@/hooks/e2ee/useE2ee", () => ({
  useE2ee: () => mockE2ee,
}));
jest.mock("@/services/api/device-grants-api", () => ({
  acknowledgeDeviceGrant: jest.fn(async () => undefined),
  acknowledgeEncryptedDmDevice: jest.fn(async () => undefined),
  revokeDeviceGrant: jest.fn(async () => undefined),
}));

const notice = (
  patch: Partial<ApiDeviceSecurityNotice>
): ApiDeviceSecurityNotice => ({
  device_label: "Work laptop",
  signing_grant_id: "grant-1",
  signing_device_key: "0xsigner",
  encrypted_dm_device_key: null,
  ...patch,
});

describe("SigningDeviceNotices", () => {
  beforeEach(() => {
    mockNotices = [];
    mockLocalKeys = [];
    mockLocalGrantIds = undefined;
    mockE2ee = { status: "idle", localDeviceKey: null };
    jest.clearAllMocks();
  });

  it("offers This was me for a new signed-posts-only device, as the composer does", async () => {
    mockNotices = [notice({})];
    render(<SigningDeviceNotices />);
    expect(
      screen.getByText("Work laptop was authorized to sign posts as you.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Revoke/u })
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "This was me · Work laptop" })
    );
    await waitFor(() =>
      expect(acknowledgeDeviceGrant).toHaveBeenCalledWith("grant-1")
    );
    expect(mockRemoveNotice).toHaveBeenCalledWith(mockNotices[0]);
  });

  it("never announces this browser's own signing key or grant", () => {
    mockNotices = [
      notice({ signing_grant_id: "own-key", signing_device_key: "0xOWN" }),
      notice({ signing_grant_id: "own-grant", signing_device_key: "0xother" }),
    ];
    mockLocalKeys = ["0xown"];
    mockLocalGrantIds = ["own-grant"];
    const { container } = render(<SigningDeviceNotices />);
    expect(container).toBeEmptyDOMElement();
  });

  it("skips this browser's own old grant after it lost the key, and still alerts a new device", () => {
    mockNotices = [
      notice({ signing_grant_id: "own-grant", signing_device_key: "0xlost" }),
      notice({
        device_label: "New phone",
        signing_grant_id: "grant-2",
        signing_device_key: "0xphone",
      }),
    ];
    mockLocalKeys = [];
    mockLocalGrantIds = ["own-grant"];
    render(<SigningDeviceNotices />);
    expect(
      screen.queryByText("Work laptop was authorized to sign posts as you.")
    ).toBeNull();
    expect(
      screen.getByText("New phone was authorized to sign posts as you.")
    ).toBeInTheDocument();
  });

  it("leaves a device that can also read encrypted DMs to the encrypted alert while it shows", () => {
    mockNotices = [notice({ encrypted_dm_device_key: "0xdm" })];
    mockE2ee = { status: "ready", localDeviceKey: "0xmine" };
    const { container } = render(<SigningDeviceNotices />);
    expect(container).toBeEmptyDOMElement();
  });

  it("announces that device itself while encrypted messages don't run here", () => {
    mockNotices = [notice({ encrypted_dm_device_key: "0xdm" })];
    render(<SigningDeviceNotices />);
    expect(
      screen.getByText(
        "Work laptop was authorized to read your encrypted DMs and sign posts as you."
      )
    ).toBeInTheDocument();
  });

  it("shows nothing for an encrypted-DMs-only notice or before notices load", () => {
    mockNotices = [
      notice({ signing_grant_id: null, encrypted_dm_device_key: "0xdm" }),
    ];
    const { container, rerender } = render(<SigningDeviceNotices />);
    expect(container).toBeEmptyDOMElement();
    mockNotices = undefined;
    rerender(<SigningDeviceNotices />);
    expect(container).toBeEmptyDOMElement();
  });
});
