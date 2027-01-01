"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-display";

import "@/i18n/namespaces/safe-collecting-network";
import { isWalletConnectionResolving } from "@/components/auth/authResolution";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import NftDelegationMoveNotice from "@/components/identity-move/NftDelegationMoveNotice";
import NftDelegationContractToolsNote from "@/components/identity-move/NftDelegationContractToolsNote";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import dynamic from "next/dynamic";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { DELEGATION_CONTRACT } from "@/constants/constants";
import { areEqualAddresses } from "@/helpers/Helpers";
import "@/i18n/namespaces/delegation-forms";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import { DelegationCenterSection } from "@/types/enums";
import {
  faArrowLeft,
  faArrowUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useEnsName } from "wagmi";
import { sepolia } from "wagmi/chains";
import CollectionDelegationComponent from "./CollectionDelegation";
import ConsolidationBuilder from "./consolidation-builder/ConsolidationBuilder";
import { DelegationToast, useDelegationToast } from "./DelegationToast";
import NewAssignPrimaryAddress from "./NewAssignPrimaryAddress";
import NewConsolidationComponent from "./NewConsolidation";
import NewDelegationComponent from "./NewDelegation";
import NewSubDelegationComponent from "./NewSubDelegation";
import {
  AIRDROPS_USE_CASE,
  ANY_COLLECTION,
  GRADIENTS_COLLECTION,
  MEMES_COLLECTION,
  MEME_LAB_COLLECTION,
} from "./delegation-constants";
import DelegationHTML from "./html/DelegationHTML";
import { isDelegationFaqChildArticle } from "./html/delegationContent";
import SafeCollecting from "./safe-collecting/SafeCollecting";
import TapGuide from "./tap-guide/TapGuide";
import WalletCheckerComponent from "./walletChecker/WalletChecker";
import {
  DELEGATION_CARD_CLASS_NAME,
  DELEGATION_PAGE_CONTAINER_CLASS_NAME,
  DELEGATION_PAGE_DESCRIPTION_CLASS_NAME,
  DELEGATION_PAGE_TITLE_CLASS_NAME,
} from "./delegation-ui";

const DELEGATION_MENU_ITEMS: ReadonlyArray<{
  section: DelegationCenterSection;
  label: MessageKey;
}> = [
  {
    section: DelegationCenterSection.CENTER,
    label: "safeCollecting.navLabel",
  },
  {
    section: DelegationCenterSection.WALLET_ARCHITECTURE,
    label: "delegation.tapGuide.navLabel",
  },
  {
    section: DelegationCenterSection.FAQ,
    label: "wave.navigation.faq",
  },
  {
    section: DelegationCenterSection.CONSOLIDATION_USE_CASES,
    label: "delegationForms.useCases",
  },
  {
    section: DelegationCenterSection.CHECKER,
    label: "profileDisplay.headingWalletChecker",
  },
];

// The 6529 Network's delegations load only once identities have moved there.
const ChainDelegations = dynamic(
  () => import("@/components/chain-identity/ChainDelegations"),
  { ssr: false }
);

const SECTIONS_WITHOUT_NAVIGATION = new Set<DelegationCenterSection>([
  DelegationCenterSection.REGISTER_DELEGATION,
  DelegationCenterSection.REGISTER_SUB_DELEGATION,
  DelegationCenterSection.REGISTER_CONSOLIDATION,
  DelegationCenterSection.BUILD_CONSOLIDATION,
  DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
  DelegationCenterSection.ANY_COLLECTION,
  DelegationCenterSection.MEMES_COLLECTION,
  DelegationCenterSection.MEME_LAB_COLLECTION,
  DelegationCenterSection.GRADIENTS_COLLECTION,
]);

// Sections that register on, or read, the NFTDelegation contract. Once
// identities live on the 6529 Network they are labelled as contract tools.
const NFT_DELEGATION_TOOL_SECTIONS: ReadonlySet<DelegationCenterSection> =
  new Set([
    DelegationCenterSection.REGISTER_DELEGATION,
    DelegationCenterSection.REGISTER_SUB_DELEGATION,
    DelegationCenterSection.REGISTER_CONSOLIDATION,
    DelegationCenterSection.BUILD_CONSOLIDATION,
    DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
    DelegationCenterSection.ANY_COLLECTION,
    DelegationCenterSection.MEMES_COLLECTION,
    DelegationCenterSection.MEME_LAB_COLLECTION,
    DelegationCenterSection.GRADIENTS_COLLECTION,
    DelegationCenterSection.CHECKER,
  ]);

interface Props {
  section: DelegationCenterSection;
  path?: string[] | undefined;
  setActiveSection(section: DelegationCenterSection): void;
  address_query: string;
  setAddressQuery(address: string): void;
  collection_query: string;
  setCollectionQuery(collection: string): void;
  use_case_query: number;
  setUseCaseQuery(use_case: number): void;
  /** The visitor came from an nftdelegation.com redirect. */
  fromNftDelegation?: boolean | undefined;
}

export default function DelegationCenterMenu(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const { section, setAddressQuery } = props;
  const pathname = usePathname();
  const accountResolution = useSeizeConnectContext();
  const connectedAddress = accountResolution.address;
  const hasConnectedWallet =
    accountResolution.isConnected && !!connectedAddress;
  const ensResolution = useEnsName({
    address: accountResolution.address as `0x${string}`,
    chainId: 1,
  });
  const showNavigation = !SECTIONS_WITHOUT_NAVIGATION.has(props.section);
  const chainIdentityActive = useChainIdentityActive();
  const memesAirdrop =
    props.collection_query === MEMES_COLLECTION.contract &&
    props.use_case_query === AIRDROPS_USE_CASE.use_case;
  const htmlPath = props.path?.[props.path.length - 1];
  // On a phone, the notice and the menu above a FAQ article would push its
  // back link and title off the first screen, so the article shows the
  // notice under its header instead.
  const noticeUnderFaqArticleHeader =
    props.section === DelegationCenterSection.HTML &&
    isDelegationFaqChildArticle(htmlPath);
  const moveNotice = (
    <NftDelegationMoveNotice
      className="tw-mb-6"
      fromNftDelegation={props.fromNftDelegation ?? false}
    />
  );
  const previousConnectedAddress = useRef(connectedAddress);
  const walletResolving = isWalletConnectionResolving(accountResolution);
  const {
    toast,
    showToast,
    showDelegationToast,
    clearDelegationToast,
    setToastVisibility,
  } = useDelegationToast();

  useEffect(() => {
    const previousAddress = previousConnectedAddress.current;
    const accountChanged =
      previousAddress !== undefined &&
      connectedAddress !== undefined &&
      !areEqualAddresses(previousAddress, connectedAddress);

    if (
      accountChanged &&
      section === DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS
    ) {
      setAddressQuery("");
    }

    // A replaced form can no longer publish its wallet or receipt result.
    if (accountChanged || !hasConnectedWallet || walletResolving) {
      clearDelegationToast();
    }
    previousConnectedAddress.current = connectedAddress;
  }, [
    clearDelegationToast,
    connectedAddress,
    hasConnectedWallet,
    section,
    setAddressQuery,
    walletResolving,
  ]);

  function printContent() {
    if (
      [
        DelegationCenterSection.REGISTER_DELEGATION,
        DelegationCenterSection.REGISTER_SUB_DELEGATION,
        DelegationCenterSection.REGISTER_CONSOLIDATION,
        DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS,
      ].includes(props.section) &&
      walletResolving
    )
      return (
        <>
          <SafeCollectingBackLink />
          <AuthLoadingPlaceholder />
        </>
      );
    switch (props.section) {
      case DelegationCenterSection.CENTER:
        return (
          <SafeCollecting
            setSection={(section) => props.setActiveSection(section)}
          />
        );
      case DelegationCenterSection.REGISTER_DELEGATION:
        if (!hasConnectedWallet || !connectedAddress) {
          return (
            <DelegationConnectWalletState
              title={t(locale, "delegationForms.connect.delegation.title")}
              body={t(locale, "delegationForms.connect.delegation.body")}
              onConnect={accountResolution.seizeConnect}
            />
          );
        }
        return (
          <NewDelegationComponent
            key={`${props.section}-${connectedAddress.toLowerCase()}`}
            address={connectedAddress}
            ens={ensResolution.data}
            collection_query={props.collection_query}
            setCollectionQuery={props.setCollectionQuery}
            use_case_query={props.use_case_query}
            setUseCaseQuery={props.setUseCaseQuery}
            onHide={() => {
              props.setActiveSection(DelegationCenterSection.CENTER);
            }}
            onSetToast={showDelegationToast}
          />
        );
      case DelegationCenterSection.REGISTER_SUB_DELEGATION:
        if (!hasConnectedWallet || !connectedAddress) {
          return (
            <DelegationConnectWalletState
              title={t(locale, "delegationForms.connect.manager.title")}
              body={t(locale, "delegationForms.connect.manager.body")}
              onConnect={accountResolution.seizeConnect}
            />
          );
        }
        return (
          <NewSubDelegationComponent
            key={`${props.section}-${connectedAddress.toLowerCase()}`}
            address={connectedAddress}
            ens={ensResolution.data}
            onHide={() => {
              props.setActiveSection(DelegationCenterSection.CENTER);
            }}
            onSetToast={showDelegationToast}
          />
        );
      case DelegationCenterSection.REGISTER_CONSOLIDATION:
        if (!hasConnectedWallet || !connectedAddress) {
          return (
            <DelegationConnectWalletState
              title={t(locale, "delegationForms.connect.consolidation.title")}
              body={t(locale, "delegationForms.connect.consolidation.body")}
              onConnect={accountResolution.seizeConnect}
            />
          );
        }
        return (
          <NewConsolidationComponent
            key={`${props.section}-${connectedAddress.toLowerCase()}`}
            address={connectedAddress}
            ens={ensResolution.data}
            onHide={() => {
              props.setActiveSection(DelegationCenterSection.CENTER);
            }}
            onSetToast={showDelegationToast}
          />
        );
      case DelegationCenterSection.BUILD_CONSOLIDATION:
        // Not keyed by account: each step's signer connects in turn, so the
        // wallet list must survive account switches and reconnects.
        return (
          <ConsolidationBuilder
            connectedAddress={hasConnectedWallet ? connectedAddress : undefined}
            isSafeWallet={hasConnectedWallet && accountResolution.isSafeWallet}
            walletResolving={walletResolving}
            onConnect={accountResolution.seizeConnect}
            onHide={() => {
              props.setActiveSection(DelegationCenterSection.CENTER);
            }}
          />
        );
      case DelegationCenterSection.ASSIGN_PRIMARY_ADDRESS:
        if (!hasConnectedWallet || !connectedAddress) {
          return (
            <DelegationConnectWalletState
              title={t(locale, "delegationForms.connect.primary.title")}
              body={t(locale, "delegationForms.connect.primary.body")}
              onConnect={accountResolution.seizeConnect}
            />
          );
        }
        return (
          <NewAssignPrimaryAddress
            key={`${props.section}-${connectedAddress.toLowerCase()}`}
            address={connectedAddress}
            ens={ensResolution.data}
            onHide={() => {
              props.setActiveSection(DelegationCenterSection.CENTER);
            }}
            onSetToast={showDelegationToast}
            new_primary_address_query={props.address_query}
            setNewPrimaryAddressQuery={props.setAddressQuery}
          />
        );
      case DelegationCenterSection.ANY_COLLECTION:
        return (
          <CollectionDelegationComponent
            collection={ANY_COLLECTION}
            setSection={(section) => props.setActiveSection(section)}
          />
        );
      case DelegationCenterSection.MEMES_COLLECTION:
        return (
          <CollectionDelegationComponent
            collection={MEMES_COLLECTION}
            setSection={(section) => props.setActiveSection(section)}
          />
        );
      case DelegationCenterSection.MEME_LAB_COLLECTION:
        return (
          <CollectionDelegationComponent
            collection={MEME_LAB_COLLECTION}
            setSection={(section) => props.setActiveSection(section)}
          />
        );
      case DelegationCenterSection.GRADIENTS_COLLECTION:
        return (
          <CollectionDelegationComponent
            collection={GRADIENTS_COLLECTION}
            setSection={(section) => props.setActiveSection(section)}
          />
        );
      case DelegationCenterSection.WALLET_ARCHITECTURE:
        return <TapGuide />;
      case DelegationCenterSection.FAQ:
        return (
          <DelegationHTML
            title={t(locale, "wave.navigation.faq")}
            path="delegation-faq"
          />
        );
      case DelegationCenterSection.CONSOLIDATION_USE_CASES:
        return (
          <DelegationHTML
            title={t(locale, "delegationForms.useCases")}
            path="consolidation-use-cases"
          />
        );
      case DelegationCenterSection.HTML:
        return (
          <DelegationHTML
            path={htmlPath}
            faqArticleNotice={noticeUnderFaqArticleHeader ? moveNotice : null}
          />
        );
      case DelegationCenterSection.CHECKER:
        return (
          <WalletCheckerComponent
            key={props.address_query}
            address_query={props.address_query}
            setAddressQuery={props.setAddressQuery}
          />
        );
    }
  }

  function isMenuSectionActive(section: DelegationCenterSection) {
    return (
      props.section === section ||
      (section === DelegationCenterSection.FAQ &&
        props.section === DelegationCenterSection.HTML &&
        pathname.startsWith("/safe-collecting/faq/"))
    );
  }

  function printMenuButton(section: DelegationCenterSection, label: string) {
    const active = isMenuSectionActive(section);

    return (
      <button
        type="button"
        onClick={() => props.setActiveSection(section)}
        className={`tw-h-full tw-min-h-11 tw-w-full tw-whitespace-normal tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-leading-5 tw-transition-colors focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${
          active
            ? "tw-border-primary-400 tw-bg-primary-500 tw-text-white"
            : "tw-border-white/[0.06] tw-bg-iron-900 tw-text-iron-400 hover:tw-border-white/[0.12] hover:tw-bg-iron-800 hover:tw-text-iron-200"
        }`}
        aria-current={active ? "page" : undefined}
      >
        {label}
      </button>
    );
  }

  function printMenuRows() {
    return DELEGATION_MENU_ITEMS.map((item) => (
      <div key={item.section}>
        {printMenuButton(item.section, t(locale, item.label))}
      </div>
    ));
  }

  function printExternalLinkRows() {
    return [<GithubLink key="github" />, <EtherscanLink key="etherscan" />];
  }

  return (
    <div className={DELEGATION_PAGE_CONTAINER_CLASS_NAME}>
      {!noticeUnderFaqArticleHeader && moveNotice}
      {chainIdentityActive &&
        NFT_DELEGATION_TOOL_SECTIONS.has(props.section) && (
          <NftDelegationContractToolsNote
            className="tw-mb-6"
            checker={props.section === DelegationCenterSection.CHECKER}
          />
        )}
      {chainIdentityActive &&
        props.section === DelegationCenterSection.CENTER && (
          <div className="tw-mb-6">
            <ChainDelegations
              key={memesAirdrop ? "memes-airdrop" : "general"}
              memesAirdrop={memesAirdrop}
            />
          </div>
        )}
      {showNavigation && (
        <nav
          aria-label={t(locale, "safeCollecting.menuLabel")}
          className="tw-mb-7 sm:tw-mb-8"
        >
          <div className="tw-mb-3 tw-flex tw-flex-wrap tw-gap-x-5 tw-gap-y-2 sm:tw-justify-end">
            {printExternalLinkRows()}
          </div>
          <div className="tw-grid tw-grid-cols-1 tw-gap-2 sm:tw-grid-cols-2 md:tw-grid-cols-3 min-[1200px]:tw-grid-cols-5">
            {printMenuRows()}
          </div>
        </nav>
      )}
      <div className="tw-w-full">{printContent()}</div>
      {toast && (
        <DelegationToast
          toast={toast}
          showToast={showToast}
          setShowToast={setToastVisibility}
        />
      )}
    </div>
  );
}

function EtherscanLink() {
  return (
    <Link
      href={
        DELEGATION_CONTRACT.chain_id === sepolia.id
          ? `https://sepolia.etherscan.io/address/${DELEGATION_CONTRACT.contract}`
          : `https://etherscan.io/address/${DELEGATION_CONTRACT.contract}`
      }
      target="_blank"
      rel="noopener noreferrer"
      className="tw-group tw-inline-flex tw-min-h-9 tw-items-center tw-gap-1.5 tw-rounded-md tw-px-1 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-400 tw-no-underline tw-transition-colors hover:tw-text-iron-100 hover:tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
    >
      <Image
        unoptimized
        src="/etherscan_w.png"
        alt=""
        width={20}
        height={20}
        className="tw-opacity-60 tw-transition-opacity group-hover:tw-opacity-90"
      />
      <span>Etherscan</span>
      <FontAwesomeIcon
        icon={faArrowUpRightFromSquare}
        className="tw-size-3 tw-text-iron-500 tw-transition-colors group-hover:tw-text-iron-300"
        aria-hidden="true"
      />
    </Link>
  );
}

function GithubLink() {
  return (
    <Link
      href={`https://github.com/6529-Collections/nftdelegation`}
      target="_blank"
      rel="noopener noreferrer"
      className="tw-group tw-inline-flex tw-min-h-9 tw-items-center tw-gap-1.5 tw-rounded-md tw-px-1 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-400 tw-no-underline tw-transition-colors hover:tw-text-iron-100 hover:tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
    >
      <Image
        unoptimized
        src="/github_w.png"
        alt=""
        width={20}
        height={20}
        className="tw-opacity-60 tw-transition-opacity group-hover:tw-opacity-90"
      />
      <span>GitHub</span>
      <FontAwesomeIcon
        icon={faArrowUpRightFromSquare}
        className="tw-size-3 tw-text-iron-500 tw-transition-colors group-hover:tw-text-iron-300"
        aria-hidden="true"
      />
    </Link>
  );
}

function SafeCollectingBackLink() {
  const locale = useBrowserLocale();

  return (
    <ButtonLink
      href="/safe-collecting"
      variant="secondary"
      size="sm"
      className="tw-mb-4"
    >
      <FontAwesomeIcon
        icon={faArrowLeft}
        className="tw-size-3"
        aria-hidden="true"
      />
      {t(locale, "profileDisplay.actionBackToSafeCollecting")}
    </ButtonLink>
  );
}

function DelegationConnectWalletState(
  props: Readonly<{
    title: string;
    body: string;
    onConnect: () => void;
  }>
) {
  const uiLocale = useBrowserLocale();

  return (
    <>
      <SafeCollectingBackLink />
      <section
        className={`${DELEGATION_CARD_CLASS_NAME} tw-p-5 sm:tw-p-6`}
        aria-labelledby="connect-wallet-heading"
      >
        <h1
          id="connect-wallet-heading"
          className={DELEGATION_PAGE_TITLE_CLASS_NAME}
        >
          {props.title}
        </h1>
        <p className={`${DELEGATION_PAGE_DESCRIPTION_CLASS_NAME} tw-mb-5`}>
          {props.body}
        </p>
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => {
            props.onConnect();
          }}
        >
          {t(uiLocale, "profileDisplay.actionConnectWallet")}
        </Button>
      </section>
    </>
  );
}
