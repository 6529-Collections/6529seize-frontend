"use client";

import dynamic from "next/dynamic";

/**
 * The "Coming soon" list, in its own chunk: it sits below each tab's content,
 * so the first paint doesn't wait for it. The server still draws it.
 */
const IdentityComingSoonLazy = dynamic(() => import("./IdentityComingSoon"));

export default IdentityComingSoonLazy;
