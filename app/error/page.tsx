import ErrorComponent from "@/components/error/Error";
import styles from "@/styles/Home.module.css";
import { Suspense } from "react";

type ErrorPageProps = {
  readonly searchParams?: Promise<{ readonly stack?: string | undefined }>;
};

export default async function ErrorPage({ searchParams }: ErrorPageProps) {
  const stackTraceParam = (await searchParams)?.stack ?? null;

  return (
    <div className={styles["main"]}>
      <Suspense fallback={null}>
        <ErrorComponent stackTrace={stackTraceParam} />
      </Suspense>
    </div>
  );
}

ErrorPage.metadata = {
  title: "500 - ERROR",
};
