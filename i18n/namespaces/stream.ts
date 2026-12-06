import { registerSourceMessages } from "@/i18n/messageRegistry";
import { STREAM_MESSAGES as STREAM_FOUNDATION_MESSAGES } from "@/i18n/messages/stream";

// Staging only: the PR 4526 foundation copy stays registered for its unrouted
// components; no key is shared with the 6529 Stream pages below.
export const STREAM_NAMESPACE_MESSAGES = registerSourceMessages(STREAM_FOUNDATION_MESSAGES);

/** Copy for the 6529 Stream collection pages (/stream and its work pages). */
export const STREAM_MESSAGES = registerSourceMessages({
  "stream.testnet": "Sepolia testnet",
  "stream.nav.label": "Back to 6529 Stream",
  "stream.meta.description": "Live auctions of 6529 Stream works on the Sepolia testnet: bid in test ETH, follow each sale and see recent results.",
  "stream.meta.work": "Work · 6529 Stream",
  "stream.meta.workNamed": "{title} · 6529 Stream",
  "stream.home.intro": "New works sold at auction, a 1/1 and editions beside it. Bids are in Sepolia test ETH.",
  "stream.home.howItWorks": "How it works",
  "stream.home.upNext": "Also on sale",
  "stream.home.independentIntro": "Works artists release on their own contracts. The network does not curate them.",
  "stream.home.recent": "Recent sales",
  "stream.home.empty": "No works are on sale yet.",
  "stream.home.bid": "Bid",
  "stream.home.view": "See the work",
  "stream.status.liveBid": "Current bid {amount} ETH",
  "stream.status.liveNoBid": "No bids yet",
  "stream.status.left": "{left} left",
  "stream.status.won": "Bidding closed at {amount} ETH",
  "stream.status.sold": "Sold for {amount} ETH",
  "stream.status.wonLabel": "Sale ended",
  "stream.error.unavailable": "Sepolia is not answering. This page tries again by itself.",
  "stream.error.notFound": "This work is not on 6529 Stream.",
  "stream.instance.other": "This browser is set to Stream instance {chosen}. Switch to {current} to bid on this page.",
  "stream.instance.switch": "Switch to {current}",
  "stream.facts.title": "About this work",
  "stream.facts.artist": "Artist",
  "stream.facts.editions": "Editions",
  "stream.facts.editionsOpen": "Edition sale open",
  "stream.facts.saleEnds": "Sale ends",
  "stream.facts.saleEnded": "Sale ended",
  "stream.facts.allFacts": "All on-chain facts",
});
