import { LegalReader, type useLegalView } from "@/components/legal/LegalReader";
import { formatDate } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { AboutCol as Col, AboutRow as Row } from "./AboutLayout";

export default function AboutLegalHeader({
  view,
  title,
  date,
  updated,
}: {
  readonly view: ReturnType<typeof useLegalView>;
  readonly title: string;
  readonly date: string;
  readonly updated: MessageKey;
}) {
  const { locale } = view;
  return (
    <>
      <Row>
        <Col>
          <h1>{title}</h1>
          <LegalReader view={view} />
        </Col>
      </Row>
      <Row>
        <Col className="tw-pb-3 tw-pt-2 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-500">
          {t(locale, updated, {
            date: formatDate(locale, date, {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </Col>
      </Row>
    </>
  );
}
