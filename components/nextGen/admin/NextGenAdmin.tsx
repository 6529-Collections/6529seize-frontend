"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { isWalletConnectionResolving } from "@/components/auth/authResolution";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Col, Container, Row } from "./NextGenAdminShared";
import NextGenAdminSetData from "./NextGenAdminSetData";
import NextGenAdminSetCosts from "./NextGenAdminSetCosts";
import NextGenAdminSetPhases from "./NextGenAdminSetPhases";
import NextGenAdminRegisterAdmin, {
  ADMIN_TYPE,
} from "./NextGenAdminRegisterAdmin";
import NextGenAdminAirdropTokens from "./NextGenAdminAirdropTokens";
import NextGenAdminProposeAddressesAndPercentages, {
  ProposalType,
} from "./NextGenAdminProposeAddressesAndPercentages";
import NextGenAdminSetSplits from "./NextGenAdminSetSplits";
import NextGenAdminChangeMetadataView from "./NextGenAdminChangeMetadataView";
import NextGenAdminUpdateImagesAttributes from "./NextGenAdminUpdateImagesAttributes";
import NextGenAdminAddRandomizer from "./NextGenAdminAddRandomizer";
import NextGenAdminSetFinalSupply from "./NextGenAdminSetFinalSupply";
import NextGenAdminInitializeBurn from "./NextGenAdminInitializeBurn";
import NextGenAdminAcceptAddressesAndPercentages from "./NextGenAdminAcceptAddressesAndPercentages";
import NextGenAdminPayArtist from "./NextGenAdminPayArtist";
import NextGenAdminMintAndAuction from "./NextGenAdminMintAndAuction";
import NextGenAdminInitializeExternalBurnSwap from "./NextGenAdminInitializeExternalBurnSwap";
import NextGenAdminCreateCollection from "./NextGenAdminCreateCollection";
import NextGenAdminUpdateCollection, {
  UpdateType,
} from "./NextGenAdminUpdateCollection";
import NextGenAdminUploadAL from "./NextGenAdminUploadAL";
import HeaderUserConnect from "@/components/header/user/HeaderUserConnect";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useSetTitle } from "@/contexts/TitleContext";
import { useNextGenAdminPermissions } from "./useNextGenAdminPermissions";
import {
  ArtistFocus,
  CollectionFocus,
  Focus,
  GlobalFocus,
  NextGenAdminArtistActions,
  NextGenAdminMenu,
  NextGenAdminRestrictionMessage,
} from "./NextGenAdmin.view";

export { printAdminErrors } from "./NextGenAdminErrors";

export default function NextGenAdmin() {
  const locale = useBrowserLocale();
  const router = useRouter();
  const account = useSeizeConnectContext();
  useSetTitle(t(locale, "nextgenActions.admin.form.title"));

  const {
    permissionsLoading,
    globalAdmin,
    createCollectionFunctionAdmin,
    airdropTokensFunctionAdmin,
    setDataFunctionAdmin,
    setCostsFunctionAdmin,
    setPhasesFunctionAdmin,
    updateInfoFunctionAdmin,
    changeMetadataViewFunctionAdmin,
    setFinalSupplyFunctionAdmin,
    initializeBurnFunctionAdmin,
    updateImagesAttributesFunctionAdmin,
    addRandomizerFunctionAdmin,
    setSplitsFunctionAdmin,
    proposePrimaryAddressesAndPercentagesFunctionAdmin,
    proposeSecondaryAddressesAndPercentagesFunctionAdmin,
    acceptAddressesAndPercentagesFunctionAdmin,
    payArtistFunctionAdmin,
    mintAndAuctionFunctionAdmin,
    initializeExternalBurnSwapFunctionAdmin,
    isWalletCollectionAdmin,
    isArtist,
  } = useNextGenAdminPermissions(account.address as string);

  const searchParams = useSearchParams()!;
  const [focus, setFocus] = useState<Focus>(
    (searchParams.get("focus") as Focus) || Focus.GLOBAL
  );

  const [globalFocus, setGlobalFocus] = useState<GlobalFocus>();
  const [collectionFocus, setCollectionFocus] = useState<CollectionFocus>();
  const [artistFocus, setArtistFocus] = useState<ArtistFocus>();

  useEffect(() => {
    setGlobalFocus(undefined);
    setCollectionFocus(undefined);
    setArtistFocus(undefined);
    const params = new URLSearchParams(searchParams.toString());
    params.set("focus", focus);
    router.push(`?${params.toString()}`);
  }, [focus]);

  function close() {
    setGlobalFocus(undefined);
    setCollectionFocus(undefined);
    setArtistFocus(undefined);
  }

  function printCreateCollection() {
    return (
      (isGlobalAdmin() || createCollectionFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.CREATE_COLLECTION)}
        >
          {t(locale, "nextgenActions.admin.form.create")}
        </Button>
      )
    );
  }

  function printAirdropTokens() {
    return (
      (isGlobalAdmin() || airdropTokensFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.AIRDROP_TOKENS)}
        >
          {t(locale, "nextgenActions.admin.form.airdrop")}
        </Button>
      )
    );
  }

  function printUpdateImagesAttributes() {
    return (
      (isGlobalAdmin() ||
        updateImagesAttributesFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.UPDATE_IMAGES_ATTRIBUTES)}
        >
          {t(locale, "nextgenActions.admin.form.updateImages")}
        </Button>
      )
    );
  }

  function printSetFinalSupply() {
    return (
      (isGlobalAdmin() || setFinalSupplyFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.SET_FINAL_SUPPLY)}
        >
          {t(locale, "nextgenActions.admin.form.supply")}
        </Button>
      )
    );
  }

  function printInitBurn() {
    return (
      (isGlobalAdmin() || initializeBurnFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.INITIALIZE_BURN)}
        >
          {t(locale, "nextgenActions.admin.form.initBurn")}
        </Button>
      )
    );
  }

  function printInitExternalBurnSwap() {
    return (
      (isGlobalAdmin() ||
        initializeExternalBurnSwapFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() =>
            setGlobalFocus(GlobalFocus.INITIALIZE_EXTERNAL_BURN_SWAP)
          }
        >
          {t(locale, "nextgenActions.admin.form.initSwap")}
        </Button>
      )
    );
  }

  function printMintAuction() {
    return (
      (isGlobalAdmin() || mintAndAuctionFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.MINT_AND_AUCTION)}
        >
          {t(locale, "nextgenActions.admin.form.mintAuction")}
        </Button>
      )
    );
  }

  function printAdminCollectionActions() {
    return (
      (isGlobalAdmin() ||
        createCollectionFunctionAdmin.data === true ||
        airdropTokensFunctionAdmin.data === true ||
        updateImagesAttributesFunctionAdmin.data === true ||
        setFinalSupplyFunctionAdmin.data === true ||
        initializeBurnFunctionAdmin.data === true ||
        mintAndAuctionFunctionAdmin.data === true ||
        initializeExternalBurnSwapFunctionAdmin.data === true) && (
        <>
          <Row className="tw-pt-6">
            <Col xs={12}>
              <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                {t(locale, "nextgenActions.admin.form.collectionActions")}
              </h4>
            </Col>
            <Col
              xs={12}
              className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2"
            >
              {printCreateCollection()}
              {printAirdropTokens()}
              {printUpdateImagesAttributes()}
              {printSetFinalSupply()}
            </Col>
            <Col
              xs={12}
              className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-4"
            >
              {printInitBurn()}
              {printInitExternalBurnSwap()}
              {printMintAuction()}
            </Col>
          </Row>
          <Row className="tw-pt-4">
            <Col>
              {globalFocus === GlobalFocus.CREATE_COLLECTION && (
                <NextGenAdminCreateCollection close={() => close()} />
              )}
              {globalFocus === GlobalFocus.AIRDROP_TOKENS && (
                <NextGenAdminAirdropTokens close={() => close()} />
              )}
              {globalFocus === GlobalFocus.UPDATE_IMAGES_ATTRIBUTES && (
                <NextGenAdminUpdateImagesAttributes close={() => close()} />
              )}
              {globalFocus === GlobalFocus.SET_FINAL_SUPPLY && (
                <NextGenAdminSetFinalSupply close={() => close()} />
              )}
              {globalFocus === GlobalFocus.INITIALIZE_BURN && (
                <NextGenAdminInitializeBurn close={() => close()} />
              )}
              {globalFocus === GlobalFocus.MINT_AND_AUCTION && (
                <NextGenAdminMintAndAuction close={() => close()} />
              )}
              {globalFocus === GlobalFocus.INITIALIZE_EXTERNAL_BURN_SWAP && (
                <NextGenAdminInitializeExternalBurnSwap close={() => close()} />
              )}
            </Col>
          </Row>
        </>
      )
    );
  }

  function printSetSplits() {
    return (
      (isGlobalAdmin() || setSplitsFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() =>
            setGlobalFocus(GlobalFocus.SET_PRIMARY_AND_SECONDARY_SPLITS)
          }
        >
          {t(locale, "nextgenActions.admin.form.splits")}
        </Button>
      )
    );
  }

  function printProposePrimary() {
    return (
      (isGlobalAdmin() ||
        proposePrimaryAddressesAndPercentagesFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() =>
            setGlobalFocus(
              GlobalFocus.PROPOSE_PRIMARY_ADDRESSES_AND_PERCENTAGES
            )
          }
        >
          {t(locale, "nextgenActions.admin.form.proposePrimary")}
        </Button>
      )
    );
  }

  function printProposeSecondary() {
    return (
      (isGlobalAdmin() ||
        proposeSecondaryAddressesAndPercentagesFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() =>
            setGlobalFocus(
              GlobalFocus.PROPOSE_SECONDARY_ADDRESSES_AND_PERCENTAGES
            )
          }
        >
          {t(locale, "nextgenActions.admin.form.proposeSecondary")}
        </Button>
      )
    );
  }

  function printAcceptAddressesAndPercentages() {
    return (
      (isGlobalAdmin() ||
        acceptAddressesAndPercentagesFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() =>
            setGlobalFocus(GlobalFocus.ACCEPT_ADDRESSES_AND_PERCENTAGES)
          }
        >
          {t(locale, "nextgenActions.admin.form.acceptAddresses")}
        </Button>
      )
    );
  }

  function printPayArtist() {
    return (
      (isGlobalAdmin() || payArtistFunctionAdmin.data === true) && (
        <Button
          className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
          onClick={() => setGlobalFocus(GlobalFocus.PAY_ARTIST)}
        >
          {t(locale, "nextgenActions.admin.form.payArtist")}
        </Button>
      )
    );
  }

  function printPayActions() {
    return (
      (isGlobalAdmin() ||
        setSplitsFunctionAdmin.data === true ||
        proposePrimaryAddressesAndPercentagesFunctionAdmin.data === true ||
        proposeSecondaryAddressesAndPercentagesFunctionAdmin.data === true ||
        acceptAddressesAndPercentagesFunctionAdmin.data === true ||
        payArtistFunctionAdmin.data === true) && (
        <>
          <Row className="tw-pt-6">
            <Col xs={12}>
              <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                {t(locale, "nextgenActions.admin.form.pay")}
              </h4>
            </Col>
            <Col
              xs={12}
              className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-4"
            >
              {printSetSplits()}
              {printProposePrimary()}
              {printProposeSecondary()}
              {printAcceptAddressesAndPercentages()}
              {printPayArtist()}
            </Col>
          </Row>
          <Row className="tw-pt-4">
            <Col>
              {globalFocus === GlobalFocus.SET_PRIMARY_AND_SECONDARY_SPLITS && (
                <NextGenAdminSetSplits close={() => close()} />
              )}
              {globalFocus ===
                GlobalFocus.PROPOSE_PRIMARY_ADDRESSES_AND_PERCENTAGES && (
                <NextGenAdminProposeAddressesAndPercentages
                  type={ProposalType.PRIMARY}
                  close={() => close()}
                />
              )}
              {globalFocus ===
                GlobalFocus.PROPOSE_SECONDARY_ADDRESSES_AND_PERCENTAGES && (
                <NextGenAdminProposeAddressesAndPercentages
                  type={ProposalType.SECONDARY}
                  close={() => close()}
                />
              )}
              {globalFocus === GlobalFocus.ACCEPT_ADDRESSES_AND_PERCENTAGES && (
                <NextGenAdminAcceptAddressesAndPercentages
                  close={() => close()}
                />
              )}
              {globalFocus === GlobalFocus.PAY_ARTIST && (
                <NextGenAdminPayArtist close={() => close()} />
              )}
            </Col>
          </Row>
        </>
      )
    );
  }

  function printGlobal() {
    if (
      !isGlobalAdmin() &&
      createCollectionFunctionAdmin.data === false &&
      airdropTokensFunctionAdmin.data === false &&
      setSplitsFunctionAdmin.data === false &&
      updateImagesAttributesFunctionAdmin.data === false &&
      setFinalSupplyFunctionAdmin.data === false &&
      initializeBurnFunctionAdmin.data === false &&
      proposePrimaryAddressesAndPercentagesFunctionAdmin.data === false &&
      proposeSecondaryAddressesAndPercentagesFunctionAdmin.data === false &&
      acceptAddressesAndPercentagesFunctionAdmin.data === false &&
      payArtistFunctionAdmin.data === false &&
      mintAndAuctionFunctionAdmin.data === false &&
      initializeExternalBurnSwapFunctionAdmin.data === false
    ) {
      return <NextGenAdminRestrictionMessage />;
    }

    return (
      <Container>
        {printAdminCollectionActions()}
        {printPayActions()}
        {isGlobalAdmin() && (
          <>
            <Row className="tw-pt-6">
              <Col xs={12}>
                <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                  {t(locale, "nextgenActions.admin.form.admins")}
                </h4>
              </Col>
              <Col
                xs={12}
                className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2"
              >
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setGlobalFocus(GlobalFocus.REGISTER_GLOBAL_ADMIN)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.globals")}
                </Button>
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setGlobalFocus(GlobalFocus.REGISTER_FUNCTION_ADMIN)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.functions")}
                </Button>
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setGlobalFocus(GlobalFocus.REGISTER_COLLECTION_ADMIN)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.collections")}
                </Button>
              </Col>
            </Row>
            <Row className="tw-pt-4">
              <Col>
                {globalFocus === GlobalFocus.REGISTER_GLOBAL_ADMIN && (
                  <NextGenAdminRegisterAdmin
                    type={ADMIN_TYPE.GLOBAL}
                    close={() => close()}
                  />
                )}
                {globalFocus === GlobalFocus.REGISTER_FUNCTION_ADMIN && (
                  <NextGenAdminRegisterAdmin
                    type={ADMIN_TYPE.FUNCTION}
                    close={() => close()}
                  />
                )}
                {globalFocus === GlobalFocus.REGISTER_COLLECTION_ADMIN && (
                  <NextGenAdminRegisterAdmin
                    type={ADMIN_TYPE.COLLECTION}
                    close={() => close()}
                  />
                )}
              </Col>
            </Row>
          </>
        )}
        {(isGlobalAdmin() || addRandomizerFunctionAdmin.data === true) && (
          <>
            <Row className="tw-pt-6">
              <Col xs={12}>
                <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                  {t(locale, "nextgenActions.admin.form.contractActions")}
                </h4>
              </Col>
              <Col
                xs={12}
                className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2"
              >
                {(isGlobalAdmin() ||
                  addRandomizerFunctionAdmin.data === true) && (
                  <Button
                    className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                    onClick={() => setGlobalFocus(GlobalFocus.ADD_RANDOMIZER)}
                  >
                    {t(locale, "nextgenActions.admin.form.randomizer")}
                  </Button>
                )}
              </Col>
            </Row>
            <Row className="tw-pt-4">
              <Col>
                {globalFocus === GlobalFocus.ADD_RANDOMIZER && (
                  <NextGenAdminAddRandomizer close={() => close()} />
                )}
              </Col>
            </Row>
          </>
        )}
      </Container>
    );
  }

  function printSetData() {
    return (
      (isGlobalAdmin() ||
        isWalletCollectionAdmin ||
        setDataFunctionAdmin.data === true ||
        setCostsFunctionAdmin.data === true ||
        setPhasesFunctionAdmin.data === true) && (
        <>
          <Row className="tw-pt-6">
            <Col xs={12}>
              <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                {t(locale, "nextgenActions.admin.form.data").toLocaleUpperCase(
                  locale
                )}
              </h4>
            </Col>
            <Col
              xs={12}
              className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2"
            >
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                setDataFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() => setCollectionFocus(CollectionFocus.SET_DATA)}
                >
                  {t(locale, "nextgenActions.admin.form.data")}
                </Button>
              )}
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                setCostsFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() => setCollectionFocus(CollectionFocus.SET_COSTS)}
                >
                  {t(locale, "nextgenActions.admin.form.costs")}
                </Button>
              )}
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                setPhasesFunctionAdmin.data === true) && (
                <>
                  <Button
                    className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                    onClick={() =>
                      setCollectionFocus(CollectionFocus.UPLOAD_AL)
                    }
                  >
                    {t(locale, "nextgenActions.admin.form.upload")}
                  </Button>
                  <Button
                    className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                    onClick={() =>
                      setCollectionFocus(CollectionFocus.SET_PHASES)
                    }
                  >
                    {t(locale, "nextgenActions.admin.form.phases")}
                  </Button>
                </>
              )}
            </Col>
          </Row>
          <Row className="tw-pt-4">
            <Col>
              {collectionFocus === CollectionFocus.SET_DATA && (
                <NextGenAdminSetData close={() => close()} />
              )}
              {collectionFocus === CollectionFocus.SET_COSTS && (
                <NextGenAdminSetCosts close={() => close()} />
              )}
              {collectionFocus === CollectionFocus.UPLOAD_AL && (
                <NextGenAdminUploadAL close={() => close()} />
              )}
              {collectionFocus === CollectionFocus.SET_PHASES && (
                <NextGenAdminSetPhases close={() => close()} />
              )}
            </Col>
          </Row>
        </>
      )
    );
  }

  function printUpdateCollection() {
    return (
      (isGlobalAdmin() ||
        isWalletCollectionAdmin ||
        updateInfoFunctionAdmin.data === true ||
        changeMetadataViewFunctionAdmin.data === true) && (
        <>
          <Row className="tw-pt-6">
            <Col xs={12}>
              <h4 className="tw-text-base tw-font-bold tw-text-white md:tw-text-lg">
                {t(locale, "nextgenActions.admin.form.update")}
              </h4>
            </Col>
            <Col
              xs={12}
              className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2"
            >
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                updateInfoFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setCollectionFocus(CollectionFocus.UPDATE_INFO)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.info")}
                </Button>
              )}
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                updateInfoFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setCollectionFocus(CollectionFocus.UPDATE_BASE_URI)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.uri")}
                </Button>
              )}
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                updateInfoFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setCollectionFocus(CollectionFocus.UPDATE_SCRIPT_BY_INDEX)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.scriptByIndex")}
                </Button>
              )}
              {(isGlobalAdmin() ||
                isWalletCollectionAdmin ||
                changeMetadataViewFunctionAdmin.data === true) && (
                <Button
                  className="tw-rounded-none tw-border-0 tw-bg-white tw-px-5 tw-py-1.5 tw-font-bold tw-text-black hover:tw-bg-[rgb(215,215,215)] disabled:tw-cursor-not-allowed disabled:tw-opacity-60"
                  onClick={() =>
                    setCollectionFocus(CollectionFocus.CHANGE_METADATA_VIEW)
                  }
                >
                  {t(locale, "nextgenActions.admin.form.metadata")}
                </Button>
              )}
            </Col>
          </Row>
          <Row className="tw-pt-4">
            <Col>
              {collectionFocus === CollectionFocus.UPDATE_INFO && (
                <NextGenAdminUpdateCollection
                  type={UpdateType.UPDATE_INFO}
                  close={() => close()}
                />
              )}
              {collectionFocus === CollectionFocus.UPDATE_BASE_URI && (
                <NextGenAdminUpdateCollection
                  type={UpdateType.UPDATE_BASE_URI}
                  close={() => close()}
                />
              )}
              {collectionFocus === CollectionFocus.UPDATE_SCRIPT_BY_INDEX && (
                <NextGenAdminUpdateCollection
                  type={UpdateType.UPDATE_SCRIPT}
                  close={() => close()}
                />
              )}
              {collectionFocus === CollectionFocus.CHANGE_METADATA_VIEW && (
                <NextGenAdminChangeMetadataView close={() => close()} />
              )}
            </Col>
          </Row>
        </>
      )
    );
  }

  function printCollection() {
    if (
      !isGlobalAdmin() &&
      !isWalletCollectionAdmin &&
      setDataFunctionAdmin.data === false &&
      setCostsFunctionAdmin.data === false &&
      setPhasesFunctionAdmin.data === false &&
      updateInfoFunctionAdmin.data === false &&
      changeMetadataViewFunctionAdmin.data === false
    ) {
      return <NextGenAdminRestrictionMessage />;
    }

    return (
      <Container>
        {printSetData()}
        {printUpdateCollection()}
      </Container>
    );
  }

  function printContent() {
    if (isWalletConnectionResolving(account)) return <AuthLoadingPlaceholder />;
    if (!account.isConnected) {
      return <HeaderUserConnect />;
    }

    if (permissionsLoading) return <AuthLoadingPlaceholder />;

    switch (focus) {
      case Focus.GLOBAL:
        return printGlobal();
      case Focus.COLLECTION:
        return printCollection();
      case Focus.ARTIST:
        return (
          <NextGenAdminArtistActions
            artistFocus={artistFocus}
            close={close}
            isArtist={isArtist}
            setArtistFocus={setArtistFocus}
          />
        );
    }
  }

  function isGlobalAdmin() {
    return globalAdmin.data === true;
  }

  return (
    <Container>
      <Row className="tw-pt-6">
        <Col>
          <h1>{t(locale, "nextgenActions.admin.form.title")}</h1>
        </Col>
      </Row>
      <Row className="tw-pt-4">
        <Col xs={12} sm={3} md={2}>
          <NextGenAdminMenu focus={focus} setFocus={setFocus} />
        </Col>
        <Col xs={12} sm={9} md={10}>
          {printContent()}
        </Col>
      </Row>
    </Container>
  );
}
