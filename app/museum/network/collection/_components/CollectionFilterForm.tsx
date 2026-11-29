"use client";

import { useRouter } from "next/navigation";
import type { FormEvent, ReactNode } from "react";

/**
 * The Collection's filter form. Without JavaScript it is a plain GET form;
 * with it, the chosen filters load without a full page reload and empty
 * fields stay out of the address.
 */
export function CollectionFilterForm({
  action,
  label,
  className,
  children,
}: Readonly<{
  action: string;
  label: string;
  className: string;
  children: ReactNode;
}>) {
  const router = useRouter();
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value !== "") query.append(key, value);
    }
    const search = query.toString();
    router.push(search === "" ? action : `${action}?${search}`, {
      scroll: false,
    });
  };
  return (
    <form
      method="get"
      action={action}
      aria-label={label}
      onSubmit={onSubmit}
      className={className}
    >
      {children}
    </form>
  );
}
