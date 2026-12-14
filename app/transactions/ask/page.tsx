import AskScreen from "@/components/transactions/AskScreen";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "../transactionsRoute";

export const generateMetadata = () =>
  transactionsMetadata("transactions.ask.title", "/transactions/ask");

export default function TransactionsAsk() {
  requireTransactionsPage();
  return <AskScreen />;
}
