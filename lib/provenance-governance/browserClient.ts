import "client-only";

// Keep the copied package intact and its browser RPC client out of server code.
export { makeClient } from "@/lib/provenance-core/client";
