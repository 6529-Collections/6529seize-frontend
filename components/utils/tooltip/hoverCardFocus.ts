import { getTabStops } from "@/components/utils/getTabStops";

/** Reconnect a portal's Tab boundaries to the trigger's place in the page. */
export function getHoverCardTabExitTarget({
  card,
  trigger,
  shiftKey,
}: {
  readonly card: HTMLElement;
  readonly trigger: HTMLElement;
  readonly shiftKey: boolean;
}): HTMLElement | null {
  const stops = getTabStops(card);
  const activeElement = document.activeElement;
  if (shiftKey) {
    return activeElement === card || activeElement === stops.at(0)
      ? trigger
      : null;
  }
  if (stops.length > 0 && activeElement !== stops.at(-1)) return null;
  const pageStops = getTabStops(document.body).filter(
    (element) => !card.contains(element)
  );
  const triggerIndex = pageStops.indexOf(trigger);
  return triggerIndex >= 0
    ? (pageStops.at(triggerIndex + 1) ?? trigger)
    : trigger;
}
