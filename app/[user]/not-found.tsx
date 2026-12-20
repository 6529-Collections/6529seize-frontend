import NotFound from "@/components/not-found/NotFound";
import styles from "@/styles/Home.module.css";
import { Suspense } from "react";

export default function UserNotFoundPage() {
  return (
    <main className={styles["main"]}>
      <Suspense fallback={null}>
        <NotFound variant="profile" />
      </Suspense>
    </main>
  );
}

UserNotFoundPage.metadata = {
  title: "404 - NOT FOUND",
};
