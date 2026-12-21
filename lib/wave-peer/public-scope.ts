export interface PublicIdentity {
  readonly address: string;
  readonly profileId: string;
}

export interface PublicRoute {
  readonly network: string;
  readonly networkId: string;
  readonly waveId: string;
  readonly legacyId: string;
  readonly policyHash: string;
}

export interface PublicView extends PublicRoute {
  readonly observedAtMs: number;
  readonly current: () => boolean;
  readonly resolvePrincipal: (wallet: string) => string | null;
  readonly includes: (reference: string) => boolean;
}

export type PeerEndpoint =
  | "link"
  | "lookup"
  | "withdraw"
  | "checkpoint"
  | "device-grants";

export interface PeerSession {
  readonly route: PublicRoute;
  readonly viewer: PublicIdentity;
  readonly origin: string;
  readonly current: () => boolean;
  readonly request: (
    endpoint: PeerEndpoint,
    body: unknown,
    signal: AbortSignal
  ) => Promise<unknown>;
}

export function isSiteId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
    id
  );
}
