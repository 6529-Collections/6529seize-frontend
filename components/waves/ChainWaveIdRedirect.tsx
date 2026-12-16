"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useWaveData } from "@/hooks/useWaveData";

/**
 * Client fallback for a wave URL that names the wave by its chain id when the
 * server could not load the wave to redirect it, for example after a failed
 * request. Once the wave loads here, the URL moves to the same route under the
 * wave's own id and keeps the query string and hash. The canonical page then
 * moves a direct message to its messages route, as it does for any wave id.
 */
export default function ChainWaveIdRedirect({
  chainId,
}: {
  readonly chainId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: wave } = useWaveData({ waveId: chainId });
  const waveId = wave?.id;

  useEffect(() => {
    if (!waveId || waveId === chainId) {
      return;
    }
    const segments = pathname.split("/");
    const index = segments.indexOf(chainId);
    if (index < 0) {
      return;
    }
    segments[index] = encodeURIComponent(waveId);
    router.replace(
      `${segments.join("/")}${window.location.search}${window.location.hash}`
    );
  }, [chainId, pathname, router, waveId]);

  return null;
}
