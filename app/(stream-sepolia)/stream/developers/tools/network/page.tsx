import type { Metadata } from "next";

import { NetworkView } from "@/components/stream-sepolia/NetworkView";
import "@/i18n/namespaces/stream-sepolia-network";

import { streamSepoliaMetadata } from "../metadata";

export default function StreamSepoliaNetworkPage() {
  return <NetworkView />;
}

export function generateMetadata(): Metadata {
  return streamSepoliaMetadata("streamSepolia.network.meta");
}
