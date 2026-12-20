import NotFound from "@/components/not-found/NotFound";
import styles from "@/styles/Home.module.css";
import { Suspense } from "react";

export default function NotFoundPage() {
  return (
    <div className={styles["main"]}>
      <Suspense fallback={null}>
        <NotFound />
      </Suspense>
    </div>
  );
}

NotFoundPage.metadata = {
  title: "404 - NOT FOUND",
};
