"use client";

import dynamic from "next/dynamic";

/**
 * The NIC rate form, loaded when it first shows. It brings the chain rating
 * writer, which a page that only shows an identity doesn't need.
 */
const UserPageIdentityHeaderCICRateLazy = dynamic(
  () => import("./UserPageIdentityHeaderCICRate")
);

export default UserPageIdentityHeaderCICRateLazy;
