"use client";

import type { MessageLocale } from "@/i18n/locales";
import { createContext } from "react";

// Nested controls and the route provider share this value without importing
// each other. The provider only publishes a language whose messages are ready.
export const RouteLanguageContext = createContext<MessageLocale | undefined>(
  undefined
);
