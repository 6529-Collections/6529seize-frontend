"use client";

import { createContext } from "react";

export const AppHeaderMenuActionContext = createContext<(() => void) | null>(
  null
);
