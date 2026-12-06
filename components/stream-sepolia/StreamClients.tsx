"use client";

// Registers the browser's Sepolia clients for the lib/stream reads (see
// lib/stream/clientSource.ts). Rendered once by each Stream layout, so the
// clients exist before any query or wallet step runs.
import "@/lib/stream/client";

export function StreamClients() {
  return null;
}
