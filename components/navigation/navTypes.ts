import type React from "react";
import type { MessageLocale } from "@/i18n/locales";

export type ViewKey = "waves" | "messages";

type NavIconComponent = React.ComponentType<{
  className?: string | undefined;
}>;

type RouteNavItem = {
  kind: "route";
  name: string;
  href: string;
  icon: string;
  iconComponent?: NavIconComponent | undefined;
  iconSizeClass?: string | undefined;
  disabled?: boolean | undefined;
};

type ViewNavItem = {
  kind: "view";
  name: string;
  viewKey: ViewKey;
  icon: string;
  iconComponent?: NavIconComponent | undefined;
  iconSizeClass?: string | undefined;
  disabled?: boolean | undefined;
};

export type NavItem = RouteNavItem | ViewNavItem;

export interface SidebarSection {
  key: string;
  labelLocale?: MessageLocale | undefined;
  name: string;
  icon: React.ComponentType<{ className?: string | undefined }>;
  items: SidebarNavItem[];
  subsections?:
    | {
        key?: string | undefined;
        labelLocale?: MessageLocale | undefined;
        name: string;
        items: SidebarNavItem[];
      }[]
    | undefined;
}

export interface SidebarNavItem {
  labelLocale?: MessageLocale | undefined;
  name: string;
  href: string;
  activePathPrefixes?: readonly string[] | undefined;
  activatesSection?: boolean | undefined;
}
