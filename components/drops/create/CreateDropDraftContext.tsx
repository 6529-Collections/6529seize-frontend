"use client";

import { createContext } from "react";
import type { CreateDropConfig } from "@/entities/IDrop";

/** Optional recovery and accessibility configuration for an embedded composer. */
export const CreateDropDraftContext = createContext<{
  readonly initialDrop: CreateDropConfig | null;
  readonly onChange: () => void;
  /**
   * Takes the drop once the editor shows initialDrop, before any input.
   * Only an embedder that passes it makes the editor report its start.
   */
  readonly onReady?: ((shown: CreateDropConfig) => void) | undefined;
  readonly label: string;
  readonly errorId: string;
  readonly invalid: boolean;
  readonly autoFocus: boolean;
} | null>(null);
