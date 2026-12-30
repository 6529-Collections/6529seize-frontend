import { fireEvent, render, screen } from "@testing-library/react";
import GroupCreateNftsSelected from "@/components/groups/page/create/config/nfts/GroupCreateNftsSelected";
import { ApiGroupNftOwnershipMatchMode } from "@/generated/models/ApiGroupNftOwnershipMatchMode";
import { ApiGroupOwnsNftNameEnum } from "@/generated/models/ApiGroupOwnsNft";
import { loadLocaleMessages, t } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "de-DE",
}));

jest.mock(
  "@/components/groups/page/create/config/nfts/GroupCreateNftsSelectedItem",
  () => () => null
);

it("localizes NFT requirements and sends the unchanged API match mode", async () => {
  const locale = "de-DE";
  await loadLocaleMessages(locale);
  const name = ApiGroupOwnsNftNameEnum.Memes;
  const onMatchModeChange = jest.fn();
  render(
    <GroupCreateNftsSelected
      selected={[{ name, tokens: ["6529"] }]}
      onRemove={jest.fn()}
      onMatchModeChange={onMatchModeChange}
    />
  );

  const collection = t(locale, "groups.nftOwnership.collection.memes");
  const requirement = t(locale, "groups.nftOwnership.requirementLabel", {
    collection,
  });
  expect(requirement).not.toBe(
    t("en-US", "groups.nftOwnership.requirementLabel", { collection })
  );
  expect(screen.getByText(requirement)).toBeInTheDocument();
  expect(
    screen.getByRole("group", {
      name: t(locale, "groups.nftOwnership.tokenRequirementLabel", {
        collection,
      }),
    })
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: t(locale, "groups.nftOwnership.matchMode.any"),
    })
  );
  expect(onMatchModeChange).toHaveBeenCalledWith({
    name,
    matchMode: ApiGroupNftOwnershipMatchMode.AnyToken,
  });
});
