/*
 * Chromie Squiggle #6529's live view, as lot 6529NM.2026.006's presentation
 * manifest words it for visitors from registry release 9: the how-to line
 * its display record asks the work page to give.
 */

export const SQUIGGLE_HOW_TO =
  "Click the work to set its colours moving, and click again to stop them. The space bar steps the background through greys, and the arrow keys change the speed.";

/** The manifest item's `live_view` block. */
export function squiggleLiveView(
  instructions: unknown = SQUIGGLE_HOW_TO
): Record<string, unknown> {
  return { instructions };
}
