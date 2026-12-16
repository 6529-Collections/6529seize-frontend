"use client";

import dynamic from "next/dynamic";

export const OwnWalletTools = dynamic(() => import("./OwnWalletTools"), {
  ssr: false,
});

export const OwnControlChanges = dynamic(() => import("./OwnControlChanges"), {
  ssr: false,
});
