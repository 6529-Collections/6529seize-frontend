import type { SupportedLocale } from "@/i18n/locales";

type ScrollDirection = "left" | "right";

const SCROLL_LABELS: Record<
  SupportedLocale,
  Record<ScrollDirection, string>
> = {
  "en-US": {
    left: "Scroll wave sections left",
    right: "Scroll wave sections right",
  },
  "en-GB": {
    left: "Scroll wave sections left",
    right: "Scroll wave sections right",
  },
  "fr-FR": {
    left: "Faire défiler les sections de la wave vers la gauche",
    right: "Faire défiler les sections de la wave vers la droite",
  },
  "es-ES": {
    left: "Desplazar las secciones de la wave hacia la izquierda",
    right: "Desplazar las secciones de la wave hacia la derecha",
  },
  "de-DE": {
    left: "Wave-Bereiche nach links scrollen",
    right: "Wave-Bereiche nach rechts scrollen",
  },
  "pt-BR": {
    left: "Rolar as seções da Wave para a esquerda",
    right: "Rolar as seções da Wave para a direita",
  },
  "ja-JP": {
    left: "Waveのセクションを左にスクロール",
    right: "Waveのセクションを右にスクロール",
  },
  "ko-KR": {
    left: "Wave 섹션을 왼쪽으로 스크롤",
    right: "Wave 섹션을 오른쪽으로 스크롤",
  },
  "zh-Hans": {
    left: "向左滚动 Wave 的各分区",
    right: "向右滚动 Wave 的各分区",
  },
  "zh-Hant": {
    left: "向左捲動 Wave 的各區段",
    right: "向右捲動 Wave 的各區段",
  },
  "tr-TR": {
    left: "Wave bölümlerini sola kaydır",
    right: "Wave bölümlerini sağa kaydır",
  },
  "ru-RU": {
    left: "Прокрутить разделы Wave влево",
    right: "Прокрутить разделы Wave вправо",
  },
};

export const getWaveTabsScrollLabel = (
  locale: SupportedLocale,
  direction: ScrollDirection
): string => SCROLL_LABELS[locale][direction];
