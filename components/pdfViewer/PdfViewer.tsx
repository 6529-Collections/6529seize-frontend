import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "@/components/about/AboutLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import useIsMobileScreen from "@/hooks/isMobileScreen";
import Link from "next/link";

interface Props {
  file: string;
  name: string;
}

export default function PdfViewer({ file, name }: Readonly<Props>) {
  const isMobile = useIsMobileScreen();
  const locale = useBrowserLocale();

  if (isMobile) {
    return (
      <h3>
        <Link
          href={file}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-inline-flex tw-min-h-6 tw-max-w-full tw-items-center tw-break-words tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          lang={getMessageLocale(
            locale,
            "drop.media.linkFallback.openExternalAria"
          )}
          aria-label={t(locale, "drop.media.linkFallback.openExternalAria", {
            title: name,
          })}
        >
          {t(locale, "drop.media.linkFallback.openAria", { title: name })}
        </Link>
      </h3>
    );
  }

  return (
    <Container className="tailwind-scope !tw-px-0">
      <Row>
        <Col>
          <iframe
            key={file}
            src={file}
            width="100%"
            height="600px"
            style={{ border: "none" }}
            title={name}
          />
        </Col>
      </Row>
    </Container>
  );
}
