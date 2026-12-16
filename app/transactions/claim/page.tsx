import ClaimScreen from "@/components/transactions/ClaimScreen";

import {
  requireTransactionsPage,
  transactionsMetadata,
} from "../transactionsRoute";

export const generateMetadata = () =>
  transactionsMetadata("transactions.claim.title", "/transactions/claim");

export default function TransactionsClaim() {
  requireTransactionsPage();
  return <ClaimScreen />;
}
