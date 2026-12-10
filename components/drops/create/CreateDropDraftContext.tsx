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
  /**
   * Whether the words each part sends keep a drop's size limits, each
   * part's and the whole drop's. Given, it takes the place of the editor's
   * own check, for an embedder that sends other words than the editor's.
   */
  readonly withinLimits?: ((words: readonly string[]) => boolean) | undefined;
  readonly label: string;
  readonly errorId: string;
  readonly invalid: boolean;
  readonly autoFocus: boolean;
} | null>(null);
