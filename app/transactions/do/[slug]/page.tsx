import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { doHref, entryBySlug } from "@/lib/chain-transactions/do/entryBySlug";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "../../transactionsRoute";

import DoSlugScreen from "./page.client";

interface Props {
  readonly params: Promise<{ slug: string }>;
}

/** Its row's name as the title; the Transactions page's for an unknown slug. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const at = entryBySlug(slug);
  return at === null
    ? transactionsMetadata("transactions.page.title", "/transactions")
    : transactionsMetadata(at.row.name, doHref(slug));
}

/**
 * One /transactions/do screen, by the slug its entry declares. A slug no
 * entry declares, or one whose row on the Transactions page doesn't open
 * it yet, is not found.
 */
export default async function TransactionsDo({ params }: Props) {
  requireTransactionsPage();
  const { slug } = await params;
  if (entryBySlug(slug) === null) {
    notFound();
  }
  return <DoSlugScreen slug={slug} />;
}
