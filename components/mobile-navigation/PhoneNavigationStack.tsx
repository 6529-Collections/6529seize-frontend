"use client";

import dynamic from "next/dynamic";
import { ReadonlyURLSearchParams, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import SkipToMain from "@/components/layout/SkipToMain";
import PhoneListLayoutProvider from "./PhoneListLayoutProvider";
import BottomNavigation from "@/components/navigation/BottomNavigation";
import HeaderPlaceholder from "@/components/header/HeaderPlaceholder";
import PullToRefresh from "@/components/providers/PullToRefresh";
import { PhoneNavigationScreenContext } from "@/contexts/PhoneNavigationScreenContext";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import {
  isPhoneDetailScreen,
  phoneScreenDepth,
  type PhoneListScreen as ListScreen,
  type PhoneScreen as Screen,
  type PhoneNavigationRoute,
} from "@/helpers/waves/phone-navigation-route";
import { PULL_TO_REFRESH_TRANSFORM_ROOT_ATTRIBUTE } from "@/helpers/pull-to-refresh.helpers";
import { createPhoneNavigationMotion } from "@/lib/motion/phone-navigation";
import {
  registerPhoneNavigationMotion,
  type PhoneNavigationMotion,
} from "@/lib/motion/phone-navigation-registry";
import { useNativeKeyboard } from "@/hooks/useNativeKeyboard";
import { useEditingDrop } from "@/contexts/EditingDropContext";

const AppHeader = dynamic(() => import("@/components/header/AppHeader"), {
  ssr: false,
  loading: () => <HeaderPlaceholder />,
});
const MessagesLayout = dynamic(
  () => import("@/components/messages/layout/MessagesLayout")
);
const WavesLayout = dynamic(
  () => import("@/components/waves/layout/WavesLayout")
);
const EncryptedMessages = dynamic(() =>
  import("@/components/e2ee/list/E2eeConversationListPage").then(
    (module) => module.E2eeConversationListPage
  )
);

function getListPathname(screen: ListScreen) {
  if (screen === "encrypted") return getEncryptedMessagesRoute();
  return screen === "messages" ? "/messages" : "/waves";
}

function ListContent({ screen }: { readonly screen: ListScreen }) {
  if (screen === "messages" || screen === "encrypted")
    return (
      <MessagesLayout>
        {screen === "encrypted" ? <EncryptedMessages /> : null}
      </MessagesLayout>
    );
  return <WavesLayout>{null}</WavesLayout>;
}

function ListPage({
  screen,
  active,
}: {
  readonly screen: ListScreen;
  readonly active: boolean;
}) {
  const { registerRef } = useLayout();
  const mainId = useId();
  const header = useRef<HTMLDivElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  const currentSearchParams = useSearchParams();
  const { isVisible: keyboardVisible } = useNativeKeyboard();
  const { editingDropId } = useEditingDrop();
  const defaultSearch = screen === "feed" ? "view=profile-feed" : "";
  const registerHeader = useCallback(
    (element: HTMLDivElement | null) => {
      header.current = element;
      registerRef("header", element);
    },
    [registerRef]
  );
  const route = useMemo(
    () => ({
      pathname: getListPathname(screen),
      searchParams: active
        ? currentSearchParams
        : new ReadonlyURLSearchParams(defaultSearch),
      active,
    }),
    [active, currentSearchParams, defaultSearch, screen]
  );
  return (
    <PhoneNavigationScreenContext.Provider value={route}>
      {active && <SkipToMain targetId={mainId} />}
      {active && <PullToRefresh contentRef={content} triggerZoneRef={header} />}
      <div
        ref={content}
        className="tw-group/encrypted-page"
        {...{ [PULL_TO_REFRESH_TRANSFORM_ROOT_ATTRIBUTE]: "true" }}
      >
        <div
          ref={registerHeader}
          className="group-has-[[data-encrypted-phone-header]]/encrypted-page:tw-hidden"
        >
          <AppHeader />
        </div>
        <main id={mainId} tabIndex={-1}>
          {/* The list layouts load lazily with no loading state of their own.
              Hold only this screen while one loads, so a slow chunk never
              suspends the app layout and remounts the page on top of it. */}
          <Suspense fallback={null}>
            <ListContent screen={screen} />
          </Suspense>
        </main>
      </div>
      <BottomNavigation
        paused={!active}
        hidden={
          active &&
          (keyboardVisible ||
            currentSearchParams.has("drop") ||
            editingDropId !== null)
        }
      />
    </PhoneNavigationScreenContext.Provider>
  );
}

/** A bounded native stack: lists retain their DOM, scrollports and local state. */
export default function PhoneNavigationStack({
  route,
  children,
  waitForChatHeader = false,
}: {
  readonly route: PhoneNavigationRoute;
  readonly children: ReactNode;
  readonly waitForChatHeader?: boolean;
}) {
  const elements = useRef(new Map<Screen, HTMLDivElement>());
  const current = useRef(route);
  const previous = useRef<Screen | null>(null);
  const motion = useRef<PhoneNavigationMotion | null>(null);
  const [retained, setRetained] = useState<readonly ListScreen[]>([
    route.family,
  ]);
  const isDetail = isPhoneDetailScreen(route.screen);
  const detailScreen = isDetail ? route.screen : null;
  const required = isDetail ? route.destination : route.screen;
  const screens =
    required && !retained.includes(required)
      ? [...retained, required]
      : retained;
  // A new underlay must mount in the same commit as its entering page.
  if (screens !== retained) setRetained(screens);
  useLayoutEffect(() => {
    const controller = createPhoneNavigationMotion(() => {
      const active = current.current;
      const page = elements.current.get(active.screen);
      const destination = active.destination
        ? elements.current.get(active.destination)
        : null;
      const dim = destination?.querySelector<HTMLElement>(
        ":scope > [data-phone-navigation-dim]"
      );
      return page && destination && dim ? { page, destination, dim } : null;
    });
    motion.current = controller;
    return registerPhoneNavigationMotion(controller);
  }, []);
  useLayoutEffect(() => {
    current.current = route;
    if (previous.current !== route.screen) {
      motion.current?.commit(
        previous.current !== null &&
          phoneScreenDepth(route.screen) > phoneScreenDepth(previous.current),
        waitForChatHeader ? "[data-encrypted-phone-header]" : undefined
      );
      previous.current = route.screen;
    }
  }, [route, waitForChatHeader]);

  return (
    <div
      className="tw-relative tw-isolate tw-min-h-[var(--layout-viewport-height,100dvh)] tw-overflow-x-clip tw-bg-[#0d0d0e]"
      data-phone-navigation-stack
    >
      {screens.map((screen) => {
        const active = route.screen === screen;
        return (
          <div
            key={screen}
            ref={(element) => {
              if (element) elements.current.set(screen, element);
              else elements.current.delete(screen);
            }}
            data-phone-navigation-screen={screen}
            aria-hidden={!active}
            inert={!active}
            // A hidden list is clipped to the screen so that nothing in it,
            // such as a loading skeleton, can make the open page scroll.
            className={`${active ? "tw-relative" : "tw-invisible tw-absolute tw-inset-0 tw-overflow-clip tw-opacity-0"} tw-bg-[#0d0d0e]`}
          >
            <PhoneListLayoutProvider active={active}>
              <ListPage screen={screen} active={active} />
            </PhoneListLayoutProvider>
            <div
              data-phone-navigation-dim
              aria-hidden="true"
              className="tw-pointer-events-none tw-absolute tw-inset-0 tw-bg-black tw-opacity-0"
            />
          </div>
        );
      })}
      {detailScreen && (
        <div
          key={detailScreen}
          ref={(element) => {
            if (element) elements.current.set(detailScreen, element);
            else elements.current.delete(detailScreen);
          }}
          data-phone-navigation-screen={detailScreen}
          className="tw-relative tw-bg-[#0d0d0e]"
        >
          {children}
        </div>
      )}
    </div>
  );
}
