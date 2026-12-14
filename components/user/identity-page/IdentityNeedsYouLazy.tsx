"use client";

import dynamic from "next/dynamic";

/**
 * "Anything that needs you", loaded after hydration. It shows only on your
 * own identity once the chain has answered, so the server draws nothing.
 */
const IdentityNeedsYouLazy = dynamic(() => import("./IdentityNeedsYou"), {
  ssr: false,
});

export default IdentityNeedsYouLazy;
