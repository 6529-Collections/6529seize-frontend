import WalletAuthenticationArticle from "./WalletAuthenticationArticle";
import type { Metadata } from "next";

import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "@/components/about/AboutLayout";
import { AboutContentsDropdown } from "@/components/about/AboutContentsDropdown";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import styles from "@/styles/Home.module.css";
import { AboutSection } from "@/types/enums";
import clsx from "clsx";

const WALLET_AUTH_TITLE = t(
  DEFAULT_LOCALE,
  "about.tech.walletAuth.metadata.title"
);
const WALLET_AUTH_DESCRIPTION = t(
  DEFAULT_LOCALE,
  "about.tech.walletAuth.metadata.description"
);

export const metadata: Metadata = getAppMetadata({
  title: WALLET_AUTH_TITLE,
  description: WALLET_AUTH_DESCRIPTION,
});

export default function WalletAuthenticationPage() {
  return (
    <div className={clsx(styles["main"], "tailwind-scope")}>
      <Container fluid className="tw-pt-4">
        <Row>
          <Col>
            <Container fluid className="tw-pt-2">
              <Row>
                <Col>
                  <AboutContentsDropdown currentSection={AboutSection.TECH} />
                  <WalletAuthenticationArticle />
                </Col>
              </Row>
            </Container>
          </Col>
        </Row>
      </Container>
    </div>
  );
}
