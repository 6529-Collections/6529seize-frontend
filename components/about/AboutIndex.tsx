"use client";

import useCapacitor from "@/hooks/useCapacitor";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import GroupedLinkIndex, {
  type GroupedLinkIndexGroup,
} from "@/components/common/GroupedLinkIndex";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "./AboutLayout";
import {
  getAboutNavItemHref,
  getAboutNavItemId,
  getVisibleAboutNavGroups,
} from "./about.routes";

export default function AboutIndex() {
  const locale = useBrowserLocale();
  const { appWalletsSupported } = useAppWallets();
  const { hideNftPurchasing: hideSubscriptions } = useNftPurchasingVisibility();
  const { isCapacitor: inNativeApp } = useCapacitor();
  const groups = getVisibleAboutNavGroups({
    hideSubscriptions,
    appWalletsSupported,
    inNativeApp,
  });
  const indexGroups: GroupedLinkIndexGroup[] = groups.map((group) => ({
    id: group.id,
    labelKey: group.labelKey,
    items: group.items.map((item) => ({
      id: getAboutNavItemId(item),
      labelKey: item.labelKey,
      descriptionKey: item.descriptionKey,
      href: getAboutNavItemHref(item),
    })),
  }));

  useSetTitle(t(locale, "about.index.metadata.title"));

  return (
    <Container className="tw-pt-2">
      <Row>
        <Col>
          <GroupedLinkIndex
            locale={locale}
            titleKey="about.index.title"
            groups={indexGroups}
            headingIdPrefix="about-index"
            cardAriaLabelKey="about.index.cardAriaLabel"
            showArrows
            variant="editorial"
          />
        </Col>
      </Row>
    </Container>
  );
}
