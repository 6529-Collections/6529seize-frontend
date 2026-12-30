import {
  DROP_FORGE_SECTIONS,
  DROP_FORGE_TITLE,
} from "@/components/drop-forge/drop-forge.constants";
import DropForgeClaimsListPageClient from "@/components/drop-forge/DropForgeClaimsListPageClient";
import { getAppMetadata } from "@/components/providers/metadata";
import styles from "@/styles/Home.module.css";
import type { Metadata } from "next";

const CRAFT = DROP_FORGE_SECTIONS.CRAFT;

export default function DropForgeCraftPage() {
  return (
    <div className={styles["main"]}>
      <DropForgeClaimsListPageClient />
    </div>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  return getAppMetadata({
    title: CRAFT.title,
    description: DROP_FORGE_TITLE,
  });
}
