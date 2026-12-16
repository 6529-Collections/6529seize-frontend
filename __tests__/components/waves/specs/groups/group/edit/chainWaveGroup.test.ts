import {
  chainGroupDetails,
  chainGroupRefOf,
  chainRolesOf,
} from "@/components/waves/specs/groups/group/edit/chainWaveGroup";
import { WaveGroupType } from "@/components/waves/specs/groups/group/WaveGroup.types";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";

const someGroup = { id: "g" };
const waveWith = (view: object | null, chat: object | null) =>
  ({
    visibility: { scope: { group: view } },
    chat: { scope: { group: chat } },
  }) as never;

describe("chainRolesOf", () => {
  it("sets the post group with the read group while both are open to everyone, as 6529.io does", () => {
    expect(chainRolesOf(waveWith(null, null), WaveGroupType.VIEW)).toEqual([
      "read",
      "post",
    ]);
    expect(chainRolesOf(waveWith(null, someGroup), WaveGroupType.VIEW)).toEqual(
      ["read"]
    );
    expect(chainRolesOf(waveWith(someGroup, null), WaveGroupType.VIEW)).toEqual(
      ["read"]
    );
  });

  it("maps chat to the post group and admins to the admin group", () => {
    expect(chainRolesOf(waveWith(null, null), WaveGroupType.CHAT)).toEqual([
      "post",
    ]);
    expect(chainRolesOf(waveWith(null, null), WaveGroupType.ADMIN)).toEqual([
      "admin",
    ]);
  });

  it("leaves the drop and vote groups to their decision", () => {
    expect(chainRolesOf(waveWith(null, null), WaveGroupType.DROP)).toBeNull();
    expect(chainRolesOf(waveWith(null, null), WaveGroupType.VOTE)).toBeNull();
  });
});

describe("chainGroupRefOf", () => {
  const group = (over: Partial<ApiGroupDetails>) =>
    ({
      id: "garden-4sQ1h7vXyB3mN8pK2rT5wZ",
      chain_id: null,
      stays_on_site: false,
      ...over,
    }) as ApiGroupDetails;

  it("takes the chain id 6529.io knows, else 6529.io's id", () => {
    expect(chainGroupRefOf(group({ chain_id: "0xabc" }))).toBe("0xabc");
    expect(chainGroupRefOf(group({}))).toBe("garden-4sQ1h7vXyB3mN8pK2rT5wZ");
  });

  it("gives none for a group that stays on 6529.io", () => {
    expect(chainGroupRefOf(group({ stays_on_site: true }))).toBeNull();
  });
});

describe("chainGroupDetails", () => {
  it("lists a group the chain just made under its chain id", () => {
    const payload = {
      name: " Garden people ",
      group: {
        tdh: { min: 1, max: null, inclusion_strategy: "TDH" },
        rep: {
          min: null,
          max: null,
          category: null,
          user_identity: null,
          direction: null,
        },
        cic: { min: null, max: null, user_identity: null, direction: null },
        level: { min: null, max: null },
        owns_nfts: [],
        identity_addresses: ["0x00000000000000000000000000000000000000a1"],
        excluded_identity_addresses: null,
      },
    } as unknown as ApiCreateGroup;
    const details = chainGroupDetails(
      {
        groupId: `0x${"9a".repeat(32)}`,
        txId: `0x${"77".repeat(32)}`,
        docCid: `0x${"01".repeat(36)}`,
      },
      payload
    );
    expect(details).toMatchObject({
      id: `0x${"9a".repeat(32)}`,
      chain_id: `0x${"9a".repeat(32)}`,
      stays_on_site: false,
      name: "Garden people",
      is_private: false,
      group: {
        identity_group_identities_count: 1,
        excluded_identity_group_identities_count: 0,
      },
    });
  });
});
