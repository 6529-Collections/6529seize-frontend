import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <p className="text-fd-muted-foreground text-sm">404</p>
      <h1 className="text-2xl font-semibold">This page does not exist</h1>
      <Link href="/" className="text-fd-primary underline underline-offset-4">
        Back to the 6529 API docs
      </Link>
    </main>
  );
}
