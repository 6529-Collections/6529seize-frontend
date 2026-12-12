import { getDesktopWallet, isDesktopApp } from "@/helpers/desktop-shell";

/** Desktop must explicitly support first-enrolment prompts. Browsers and
 * the mobile app use the website's own request flow. */
export async function supportsPqFirstEnrolment(): Promise<boolean> {
  if (!isDesktopApp()) return true;
  try {
    const bridge = getDesktopWallet();
    if (!bridge) return false;
    const value: unknown = await bridge.capabilities();
    return (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      "pq_first_enrolment_version" in value &&
      value.pq_first_enrolment_version === 1
    );
  } catch {
    return false;
  }
}
