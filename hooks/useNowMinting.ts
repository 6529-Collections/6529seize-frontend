import { useQuery } from "@tanstack/react-query";
import { commonApiFetch } from "@/services/api/common-api";
import {
  hasLatestMemeId,
  type MemesLatestResponse,
} from "@/services/api/memes-latest";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";

const fetchNowMinting = async () => {
  const nft = await commonApiFetch<MemesLatestResponse>({
    endpoint: "memes_latest",
  });
  if (!hasLatestMemeId(nft)) {
    throw new Error("Latest Meme card is unavailable");
  }
  return nft;
};

export const useNowMinting = () => {
  const { data, isFetched, isFetching, isLoading, error, refetch } = useQuery({
    queryKey: [QueryKey.MEMES_LATEST],
    queryFn: fetchNowMinting,
  });

  return {
    nft: data,
    isFetched,
    isFetching,
    isLoading,
    error,
    refetch,
  };
};
