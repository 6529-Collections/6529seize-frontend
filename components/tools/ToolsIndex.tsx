"use client";

import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "@/components/about/AboutLayout";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import GroupedLinkIndex from "@/components/common/GroupedLinkIndex";
import { useSetTitle } from "@/contexts/TitleContext";
import useCapacitor from "@/hooks/useCapacitor";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";

import { getVisibleToolsNavGroups } from "./tools.routes";

export default function ToolsIndex() {
  const locale = useBrowserLocale();
  const { appWalletsSupported } = useAppWallets();
  const { hideNftPurchasing: hideSubscriptions } = useNftPurchasingVisibility();
  const { isCapacitor: inNativeApp } = useCapacitor();
  const groups = getVisibleToolsNavGroups({
    appWalletsSupported,
    hideSubscriptions,
    inNativeApp,
  });
  useSetTitle(t(locale, "tools.index.metadata.title"));

  return (
    <Container className="tw-pt-2">
      <Row>
        <Col>
          <GroupedLinkIndex
            eyebrowKey="tools.index.eyebrow"
            locale={locale}
            titleKey="tools.index.title"
            groups={groups}
            headingIdPrefix="tools-index"
            cardAriaLabelKey="tools.index.cardAriaLabel"
            showArrows
          />
        </Col>
      </Row>
    </Container>
  );
}
