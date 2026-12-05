/**
 * The 6529 Provenance profile's pages, as toolkit v0.5.4 publishes them
 * (6529-Collections/6529-provenance-app, commit f1349a4, `profile/docs/`),
 * pinned on 6529's IPFS node as one UnixFS folder. The Linked Art term IDs the
 * toolkit writes, `https://6529.io/provenance/terms/<page>#<term>`, resolve to
 * these pages.
 */
export const PROVENANCE_TERMS_SOURCE = {
  /** The folder's CIDv1, built with raw leaves and 1 MiB chunks. */
  cid: "bafybeifl7bdqxowyvvxjols3c425d7sc6gua7fydske4vcg7e6igjvkgiq",
  toolkitVersion: "0.5.4",
  toolkitCommit: "f1349a4383b699dbcc6237e5faedb69796044acf",
} as const;

/**
 * Every page in the folder, by its path there, with the SHA-256 of its bytes.
 * A page is shown only when the bytes the gateway returns hash to this value.
 */
export const PROVENANCE_TERM_PAGES: Readonly<Record<string, string>> = {
  "README.md":
    "2778791edc5a4fd35b35f8b737edbca3ed7fdd52f95857fc45e94f8b17f5167d",
  "attestations.md":
    "4da3f5eeca76705b22f15b1301e2768979d8fe3c33f35e9576ad024eb0b75e15",
  "canonicalization-errata.md":
    "ba3bbbaecdee853b27e97fa09bd32a7fe32818750b5c840344a9d2761e437ae6",
  "canonicalization/RAW_BYTES.md":
    "d2e12d61413892064c68f708156fb55f3ac99c1012f0d4d0ee79dd082d33dba6",
  "canonicalization/RAW_BYTES_LF.md":
    "3fd7e61961456b7ad13f3098e0e4de376b0b9da0a2f0ecc23407ebbfeadee367",
  "canonicalization/RFC8785_JCS.md":
    "49ff684091e74d19f3bd8093b6fef4839c3d95ae4bd15da40b9eb9eea4fb73aa",
  "conformance.md":
    "e7f51a1b326a246bf63a5c05d8c51fce9a48e8f89b6e39d6fbe384a2c9d5f384",
  "core.md": "f34cdd47d5feb28a6554b549c90c9e04e354e9064517d1ffbd9dae07b2a8dd88",
  "families/PRV_ATTESTATION.md":
    "4dc0988a5aa2b40a82c1f98e5ba9e58ef8fa4f3d3527101a70848f1d511dadc6",
  "families/PRV_DECISION.md":
    "e3392af1e2250a957f203444fb930f4648d51ba1aa0a88906a855fd7b7ef4160",
  "families/PRV_DOCUMENT.md":
    "2a0c07e05a015901ac35b1b97e86c836e564bc13bdad6ddfc7be4e936232ac9b",
  "families/PRV_ENTITY.md":
    "9c62baa8ea7a7887b090d802b05a0ca437331acc6af2d32059bfea46a44f66ee",
  "families/PRV_EVENT.md":
    "dd566a5fed97d2090d3a7944d9a66269d2dcd55dcd0034e67c48ec1e54d014a9",
  "families/PRV_OBSERVATION.md":
    "ad62e1ff553e35df94e8ac63180d0253f86152c9e6ca2cf870f762650df63412",
  "families/PRV_REGISTRY.md":
    "666d63842775056a84adf532bc16f744862acd6cb52c8b5a732f8a3808c1b92d",
  "families/PRV_RELATION.md":
    "bdfb5c249a4157a4ff698c0aa1ac05f7553bc9592fe5ad38de5ef39202e6f239",
  "families/PRV_RIGHTS.md":
    "57fad1b46538ca91a4e36a2b75785fcfab0b5a134d29ead76161b374920fa4dc",
  "file-index.md":
    "b5f2f59dc90bf71219565b40515ce08a9b0e4e9a8a7cd216e015f6b1b420152b",
  "gaps.md": "edf9a77310dffcd68486bd1b8c8983155fedd16dfb612ac02f10aff2c5f1cba5",
  "json-ld.md":
    "185c5260978f2e913f807c2cb329ad32bf50c0def25d38812e566202531a054d",
  "museum-standards.md":
    "771a83cc922a33ad893a8b1b6eb45ed3a2bcfe72177d627111ac1b22516e80c0",
  "public-document.md":
    "c7c1ad977a5773a189a30157ab4f0af28bf35f61a331424dcab5041fef599bc8",
  "recording.md":
    "976bc03baaeef4fff510c1c8e0c03e8e3fc5647910139b4cd7bd3653bd090349",
  "spectrum.md":
    "b474e5f0fe5d12c279c46bfdc30c0c5053c6d22b320305c211442b95d521157e",
  "subject-ids.md":
    "90c56312f11d94fae85e658548ccbd727cf32d5f0cd32a72bcf3a26ebe6a199d",
  "vocabularies.md":
    "f51f035af1d79175ae54f01d1d575096a6d91ac8cb3448668de8bef5d3bdcd3c",
};

/** The page a path names: a page in the folder, or `README.md` for the folder itself. */
export function termPagePath(
  segments: readonly string[] | undefined
): string | null {
  let path: string;
  try {
    path = (segments ?? []).map((s) => decodeURIComponent(s)).join("/");
  } catch {
    return null;
  }
  const page = path === "" ? "README.md" : path;
  return Object.hasOwn(PROVENANCE_TERM_PAGES, page) ? page : null;
}
