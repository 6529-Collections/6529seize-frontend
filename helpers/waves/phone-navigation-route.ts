import {
  getEncryptedConversationIdFromPathname,
  isEncryptedDevicesPhoneEntry,
} from "@/helpers/navigation.helpers";
import {
  isProfileWavesFeed,
  returnsToProfileWavesFeed,
} from "./profile-feed-navigation";

export type PhoneListScreen = "waves" | "feed" | "messages";
type PhoneDetailScreen = "conversation" | "encrypted-devices";
export type PhoneScreen = PhoneListScreen | PhoneDetailScreen;

export function isPhoneDetailScreen(
  screen: PhoneScreen
): screen is PhoneDetailScreen {
  return screen === "conversation" || screen === "encrypted-devices";
}

export interface PhoneNavigationRoute {
  readonly screen: PhoneScreen;
  readonly destination: PhoneListScreen | null;
  readonly family: "waves" | "messages";
}

export function getPhoneNavigationRoute(
  pathname: string,
  search: URLSearchParams,
  waveId: string | null
): PhoneNavigationRoute | null {
  if (
    pathname === "/preferences" &&
    isEncryptedDevicesPhoneEntry(search.get("tab"), search.get("from"))
  ) {
    return {
      screen: "encrypted-devices",
      destination: "messages",
      family: "messages",
    };
  }
  if (getEncryptedConversationIdFromPathname(pathname))
    return {
      screen: "conversation",
      destination: "messages",
      family: "messages",
    };
  const isConversationFamily =
    pathname === "/waves" ||
    pathname.startsWith("/waves/") ||
    pathname === "/messages" ||
    pathname.startsWith("/messages/");
  if (waveId && isConversationFamily) {
    const family = pathname.startsWith("/messages") ? "messages" : "waves";
    let destination: PhoneListScreen = "waves";
    if (family === "messages") destination = "messages";
    else if (returnsToProfileWavesFeed(search)) destination = "feed";
    return { screen: "conversation", destination, family };
  }
  if (isProfileWavesFeed(pathname, search))
    return { screen: "feed", destination: "waves", family: "waves" };
  if (
    pathname === "/waves" &&
    (!search.has("view") || search.get("view") === "waves")
  )
    return { screen: "waves", destination: null, family: "waves" };
  if (pathname === "/messages")
    return { screen: "messages", destination: null, family: "messages" };
  return null;
}

export function phoneScreenDepth(screen: PhoneScreen) {
  if (isPhoneDetailScreen(screen)) return 2;
  return screen === "feed" ? 1 : 0;
}
