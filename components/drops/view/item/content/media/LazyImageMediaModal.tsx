"use client";

import dynamic from "next/dynamic";

export const LazyImageMediaModal = dynamic(
  () => import("./ImageMediaModal").then((module) => module.ImageMediaModal),
  { ssr: false }
);
