import type { Metadata } from "next";
import {
  ArtistPage,
  artistMetadata,
  type ArtistRouteProps,
} from "../_components/ArtistPage";

export async function generateMetadata({
  params,
}: ArtistRouteProps): Promise<Metadata> {
  return artistMetadata("artist", params);
}

export default function MuseumArtistPage({ params }: ArtistRouteProps) {
  return <ArtistPage kind="artist" params={params} />;
}
