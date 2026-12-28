"use client";

import "@/i18n/namespaces/safe-collecting-network";

import DelegationCenterMenu from "@/components/delegation/DelegationCenterMenu";
import {
  getSafeCollectingArticlePath,
  getSafeCollectingSectionPath,
} from "@/components/delegation/safe-collecting-routes";
import { DELEGATION_PAGE_MAIN_CLASS_NAME } from "@/components/delegation/delegation-ui";
import {
  getDelegationAppTitle,
  getDelegationRouteMetadata,
} from "@/components/delegation/delegation-page-metadata";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { DelegationCenterSection } from "@/types/enums";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function DelegationPageClient(props: {
  readonly section: DelegationCenterSection;
  readonly addressQuery: string;
  readonly collectionQuery: string;
  readonly useCaseQuery: number;
  readonly path?: string[] | undefined;
  readonly fromNftDelegation?: boolean | undefined;
}) {
  const section = props.section;
  const locale = useBrowserLocale();
  const metadata = getDelegationRouteMetadata(props.path ?? [section]);
  useSetTitle(
    getDelegationAppTitle(
      section === DelegationCenterSection.CENTER
        ? { ...metadata, title: t(locale, "safeCollecting.pageTitle") }
        : metadata
    )
  );
  const router = useRouter();
  const [queryState, setQueryState] = useState({
    addressQuery: props.addressQuery ?? "",
    collectionQuery: props.collectionQuery ?? "",
    useCaseQuery: props.useCaseQuery,
  });
  const { addressQuery, collectionQuery, useCaseQuery } = queryState;

  function setAddressQuery(address: string) {
    setQueryState((current) => ({ ...current, addressQuery: address }));
  }

  function setCollectionQuery(collection: string) {
    setQueryState((current) => ({ ...current, collectionQuery: collection }));
  }

  function setUseCaseQuery(useCase: number) {
    setQueryState((current) => ({ ...current, useCaseQuery: useCase }));
  }

  function getQueryParams(s: DelegationCenterSection) {
    let queryParams: { [key: string]: string | number } = {};
    if (
      addressQuery &&
      [
        DelegationCenterSection.CHECKER,
        DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
      ].includes(s)
    ) {
      queryParams = { address: addressQuery };
    }
    if (s === DelegationCenterSection.REGISTER_DELEGATION) {
      if (collectionQuery) {
        queryParams = { ...queryParams, collection: collectionQuery };
      }
      if (useCaseQuery) {
        queryParams = { ...queryParams, use_case: useCaseQuery };
      }
    }
    return queryParams;
  }

  const buildUrl = (
    s: DelegationCenterSection,
    params: { [key: string]: string | number }
  ): string => {
    const pathname = getSafeCollectingSectionPath(s);
    const url = new URL(pathname, window.location.origin);
    Object.entries(params).forEach(([k, v]) =>
      url.searchParams.set(k, String(v))
    );
    return url.pathname + url.search;
  };

  const updatePath = (s: DelegationCenterSection) => {
    if (s) {
      if (s === DelegationCenterSection.HTML && props.path) {
        router.push(getSafeCollectingArticlePath(props.path));
      } else {
        const queryParams = getQueryParams(s);
        router.push(buildUrl(s, queryParams));
      }
    }
  };

  const updateQueryParams = (s: DelegationCenterSection) => {
    if (
      s === DelegationCenterSection.CENTER ||
      s === DelegationCenterSection.HTML ||
      (s === DelegationCenterSection.CHECKER &&
        addressQuery === props.addressQuery)
    ) {
      // The hub has no editable query state; preserve forwarded queries and
      // section anchors. On Wallet Checker, the server already rendered this
      // wallet's metadata. Replacing the route during hydration replays it and
      // can leave duplicate head tags.
      // Only a submitted or cleared wallet needs a new server navigation.
      return;
    }
    const queryParams = getQueryParams(s);
    // Syncing query state must not drop an in-page anchor such as
    // #safe-setup, or scroll the page back to the top.
    router.replace(buildUrl(s, queryParams) + window.location.hash, {
      scroll: false,
    });
  };

  useEffect(() => {
    const nextQueryState = {
      addressQuery: props.addressQuery ?? "",
      collectionQuery: props.collectionQuery ?? "",
      useCaseQuery: props.useCaseQuery,
    };
    setQueryState((current) =>
      current.addressQuery === nextQueryState.addressQuery &&
      current.collectionQuery === nextQueryState.collectionQuery &&
      current.useCaseQuery === nextQueryState.useCaseQuery
        ? current
        : nextQueryState
    );
  }, [props.addressQuery, props.collectionQuery, props.useCaseQuery]);

  useEffect(() => {
    updateQueryParams(section);
  }, [addressQuery, collectionQuery, useCaseQuery]);

  return (
    <div className={DELEGATION_PAGE_MAIN_CLASS_NAME}>
      <DelegationCenterMenu
        section={section}
        path={props.path}
        setActiveSection={(s) => updatePath(s)}
        address_query={addressQuery}
        setAddressQuery={setAddressQuery}
        collection_query={collectionQuery}
        setCollectionQuery={setCollectionQuery}
        use_case_query={useCaseQuery}
        setUseCaseQuery={setUseCaseQuery}
        fromNftDelegation={props.fromNftDelegation}
      />
    </div>
  );
}
