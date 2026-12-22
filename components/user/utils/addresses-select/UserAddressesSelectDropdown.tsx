"use client";
import "@/i18n/namespaces/controls-feedback";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-display";

import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonDropdown from "@/components/utils/select/dropdown/CommonDropdown";
import type { ApiWallet } from "@/generated/models/ApiWallet";
import { formatAddress } from "@/helpers/Helpers";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { RefObject } from "react";
import { useEffect, useMemo, useState } from "react";
import UserAddressesSelectDropdownItem from "./UserAddressesSelectDropdownItem";

type SelectedType = string | null;

export default function UserAddressesSelectDropdown({
  wallets,
  variant = "default",
  containerRef,
  onActiveAddress,
  onAddressChange: onAddressChangeCallback,
}: {
  readonly wallets: ApiWallet[];
  readonly variant?: "default" | "filter";
  readonly containerRef?: RefObject<HTMLDivElement | null> | undefined;
  readonly onActiveAddress: (address: SelectedType) => void;
  readonly onAddressChange?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();

  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const items: CommonSelectItem<SelectedType, ApiWallet | null>[] = useMemo(
    () => [
      {
        label: t(locale, "controlsFeedback.profile.addresses"),
        value: null,
        key: "all",
        childrenProps: null,
      },
      ...wallets.map((wallet) => ({
        label: formatAddress(wallet.display ?? wallet.wallet),
        value: wallet.wallet.toLowerCase(),
        key: wallet.wallet.toLowerCase(),
        childrenProps: wallet,
      })),
    ],
    [wallets, locale]
  );

  const getAddressFromQuery = (): string | null => {
    const addressParam = searchParams?.get("address");
    return addressParam ? addressParam.toLowerCase() : null;
  };

  const [activeAddress, setActiveAddress] = useState<string | null>(
    getAddressFromQuery()
  );

  useEffect(() => {
    const next = searchParams?.get("address");
    setActiveAddress(next ? next.toLowerCase() : null);
  }, [searchParams]);

  useEffect(() => {
    onActiveAddress(activeAddress);
  }, [activeAddress, onActiveAddress]);

  const onAddressChange = (address: string | null) => {
    onAddressChangeCallback?.();
    // Robust clone of current params (works in tests/mocks)
    const params = new URLSearchParams(
      searchParams?.entries ? Array.from(searchParams.entries()) : []
    );

    if (!address || address === activeAddress) {
      setActiveAddress(null);
      params.delete("address");
      const newUrl =
        pathname + (params.toString() ? `?${params.toString()}` : "");
      router.push(newUrl, { scroll: false });
      return;
    }

    const lower = address.toLowerCase();
    setActiveAddress(lower);
    params.set("address", lower);
    const newUrl =
      pathname + (params.toString() ? `?${params.toString()}` : "");
    router.push(newUrl, { scroll: false });
  };

  const activeItem: SelectedType = useMemo(
    () => items.find((item) => item.value === activeAddress)?.value ?? null,
    [items, activeAddress]
  );

  return (
    <CommonDropdown
      items={items}
      filterLabel={t(locale, "profileDisplay.accountAddress")}
      activeItem={activeItem}
      containerRef={containerRef}
      setSelected={onAddressChange}
      size="sm"
      variant="compact"
      presentation={variant === "filter" ? "filter" : undefined}
      renderItemChildren={(item) =>
        item.childrenProps ? (
          <UserAddressesSelectDropdownItem wallet={item.childrenProps} />
        ) : (
          <></>
        )
      }
    />
  );
}
