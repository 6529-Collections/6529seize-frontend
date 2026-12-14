import TransactionsPage from "@/components/transactions/TransactionsPage";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "./transactionsRoute";

export const generateMetadata = () =>
  transactionsMetadata("transactions.page.title", "/transactions");

export default function Transactions() {
  requireTransactionsPage();
  return <TransactionsPage />;
}
