"use client";

import { useEffect, useState } from "react";

export type Load<T> =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "ready"; readonly value: T };

const LOADING = { status: "loading" } as const;

/**
 * The result of `read` for `key`. A new key, or a new `read`, starts a new read and shows
 * "loading" until it settles, and a result that arrives for an older key is dropped. Memoize
 * `read` with the inputs it uses, and put anything that should force a new read, such as a retry
 * count, in `key`.
 */
export function useKeyedRead<T>(
  key: string,
  read: (signal: AbortSignal) => Promise<T>
): Load<T> {
  const [settled, setSettled] = useState<{
    readonly key: string;
    readonly load: Load<T>;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setSettled({ key, load: { status: "ready", value } });
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setSettled({ key, load: { status: "error", error: reason } });
        }
      });
    return () => {
      controller.abort();
    };
  }, [key, read]);

  return settled?.key === key ? settled.load : LOADING;
}
