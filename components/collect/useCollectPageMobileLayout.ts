import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { usePathname } from "next/navigation";

export default function useCollectPageMobileLayout(): boolean {
  const pathname = usePathname();
  const isMobileLayout = useIsMobileLayoutViewport();
  return pathname === "/collect" && isMobileLayout;
}
