import { notFound } from "next/navigation";

import TxRecordScreen from "@/components/transactions/TxRecordScreen";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "../transactionsRoute";

const TX_ID = /^0x[0-9a-fA-F]{64}$/;

export const generateMetadata = () =>
  transactionsMetadata("transactions.page.title", "/transactions");

export default async function TransactionRecord({
  params,
}: {
  readonly params: Promise<{ txId: string }>;
}) {
  requireTransactionsPage();
  const { txId } = await params;
  if (!TX_ID.test(txId)) {
    notFound();
  }
  return <TxRecordScreen txId={txId.toLowerCase()} />;
}
