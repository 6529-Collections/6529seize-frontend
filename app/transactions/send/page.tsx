import SendScreen from "@/components/transactions/SendScreen";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "../transactionsRoute";

export const generateMetadata = () =>
  transactionsMetadata("transactions.send.title", "/transactions/send");

export default function TransactionsSend() {
  requireTransactionsPage();
  return <SendScreen />;
}
