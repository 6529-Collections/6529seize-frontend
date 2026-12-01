import type { Metadata } from "next";
import {
  ArtistPage,
  artistMetadata,
  type ArtistRouteProps,
} from "@/app/museum/network/artists/_components/ArtistPage";

export async function generateMetadata({
  params,
}: ArtistRouteProps): Promise<Metadata> {
  return artistMetadata("organization", params);
}

export default function MuseumOrganizationPage({ params }: ArtistRouteProps) {
  return <ArtistPage kind="organization" params={params} />;
}
