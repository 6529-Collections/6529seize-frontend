"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { darkInputClassName } from "@/components/utils/input/dark-input-styles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";
import { artLinkOffer, linkArtRequest } from "@/lib/stream/artLink";
import { getStreamInstance } from "@/lib/stream/instances";
import { fetchVerifiedIpfsFile, isStreamIpfsUri, type IpfsRead } from "@/lib/stream/ipfs";

import { FIELD_LABEL, HINT } from "./createShared";
import { CARD } from "./OneOfOnePanel";
import { TxAction } from "./TxAction";
import { useStreamWallet } from "./WalletGate";

/** Where the check of an address stands, as the card says it. */
interface CheckNote {
  readonly text: MessageKey;
  /** The address cannot be linked as it is. */
  readonly failed: boolean;
}

function noteOf(args: {
  readonly uri: string;
  readonly wellFormed: boolean;
  readonly fetching: boolean;
  readonly failed: boolean;
  readonly read: IpfsRead | undefined;
}): CheckNote | null {
  if (args.uri === "") return null;
  if (!args.wellFormed) return { text: "streamSepolia.link.badAddress", failed: true };
  if (args.fetching) return { text: "streamSepolia.link.checking", failed: false };
  if (args.read?.ok === false && args.read.reason === "mismatch") return { text: "streamSepolia.link.notArt", failed: true };
  if (args.failed || args.read?.ok === false) return { text: "streamSepolia.link.unreadable", failed: true };
  return null;
}

/** The address, typed by the artist when neither the file's hash nor this device gives it. */
function AddressField({ value, onChange }: { readonly value: string; readonly onChange: (value: string) => void }) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-mt-3">
      <label htmlFor="stream-link-art-address" className={FIELD_LABEL}>
        {t(locale, "streamSepolia.link.address")}
      </label>
      <input
        id="stream-link-art-address"
        className={darkInputClassName}
        value={value}
        placeholder="ipfs://…"
        spellCheck={false}
        autoComplete="off"
        aria-describedby="stream-link-art-hint"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id="stream-link-art-hint" className={HINT}>
        {t(locale, "streamSepolia.link.addressHelp")}
      </p>
    </div>
  );
}

/**
 * For the work's artist: link art that is stored on IPFS to its address, when
 * the work does not have it yet (a sale someone else started, or a create run
 * that stopped before its last step). Shown only to a wallet the contract
 * would take the link from. The file at the address is read and checked
 * against the work's recorded hash before the button can be pressed, so a
 * wrong address is never sent.
 */
export function LinkArt({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const wallet = useStreamWallet();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const key = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "artLink", token.toLowerCase(), tokenId.toString()];
  const offer = useQuery({
    queryKey: [...key, "offer", wallet.address?.toLowerCase() ?? ""],
    queryFn: () => artLinkOffer(token, tokenId, wallet.address!),
    enabled: !!wallet.address,
  });
  const art = offer.data ?? null;
  const uri = art ? (art.uri ?? typed.trim()) : "";
  const wellFormed = isStreamIpfsUri(uri);
  const check = useQuery({
    queryKey: [...key, "check", uri],
    queryFn: () => fetchVerifiedIpfsFile({ uri, sha256: art!.sha256, maxBytes: art!.bytes }),
    enabled: !!art && wellFormed,
    staleTime: Infinity,
    retry: false,
  });
  if (!art) return null;
  const note = noteOf({ uri, wellFormed, fetching: check.isFetching, failed: check.isError, read: check.data });
  return (
    <section className={CARD} aria-labelledby="stream-link-art">
      <h2 id="stream-link-art" className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, "streamSepolia.link.title")}
      </h2>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-300">{t(locale, "streamSepolia.link.help")}</p>
      {art.uri ? null : <AddressField value={typed} onChange={setTyped} />}
      {note ? (
        <p role={note.failed ? "alert" : "status"} className={`tw-m-0 tw-mt-3 tw-text-sm ${note.failed ? "tw-text-red" : "tw-text-iron-400"}`}>
          {t(locale, note.text)}
        </p>
      ) : null}
      <div className="tw-mt-3">
        <TxAction
          variant="secondary"
          label={t(locale, "streamSepolia.link.button")}
          doneText={t(locale, "streamSepolia.link.done")}
          disabled={check.data?.ok !== true || check.isFetching}
          request={() => linkArtRequest({ token, tokenId, fileId: art.fileId, uri })}
          onDone={() => void queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] })}
        />
      </div>
    </section>
  );
}
