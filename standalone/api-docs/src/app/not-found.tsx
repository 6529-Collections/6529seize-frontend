import Link from "next/link";
import { DocsLabel } from "@/components/docs-label";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <p className="text-fd-muted-foreground text-sm">404</p>
      <h1 className="text-2xl font-semibold">
        <DocsLabel name="apiDocs.missingTitle" />
      </h1>
      <Link href="/" className="text-fd-primary underline underline-offset-4">
        <DocsLabel name="apiDocs.backToDocs" />
      </Link>
    </main>
  );
}
