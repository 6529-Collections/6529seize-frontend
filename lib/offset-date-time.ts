import { z } from "zod";

const isoDateTime = z.iso.datetime({ offset: true });

// Validate compact offsets without rewriting timestamps in signed CMS payloads.
export const offsetDateTimeSchema = z.string().refine((value) => {
  const normalized = value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  return isoDateTime.safeParse(normalized).success;
}, "Invalid datetime");
