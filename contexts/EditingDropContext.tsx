"use client";

import type { FC, ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

interface EditingDropContextValue {
  readonly finishEditingDrop: () => void;
  readonly editingDropId: string | null;
  readonly setEditingDropId: (dropId: string | null) => void;
}

const EditingDropContext = createContext<EditingDropContextValue | undefined>(
  undefined
);

export const EditingDropProvider: FC<{ readonly children: ReactNode }> = ({
  children,
}) => {
  const [session, setSession] = useState<{ id: string } | null>(null);
  const setEditingDropId = useCallback((id: string | null) => {
    setSession(id === null ? null : { id });
  }, []);
  const value = useMemo(
    () => ({
      editingDropId: session?.id ?? null,
      setEditingDropId,
      // A late save must not dismiss a newer edit, even on the same drop.
      finishEditingDrop: () =>
        setSession((current) => (current === session ? null : current)),
    }),
    [session, setEditingDropId]
  );

  return (
    <EditingDropContext.Provider value={value}>
      {children}
    </EditingDropContext.Provider>
  );
};

export const useEditingDrop = (): EditingDropContextValue => {
  const context = useContext(EditingDropContext);
  if (context === undefined) {
    throw new Error(
      "useEditingDrop must be used within an EditingDropProvider"
    );
  }
  return context;
};
