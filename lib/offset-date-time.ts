import { z } from "zod";

const isoDateTime = z.iso.datetime({ offset: true });
const minuteDateTime = z.iso.datetime({ offset: true, precision: -1 });

// Accept legacy minute precision and compact offsets without rewriting signed values.
export const offsetDateTimeSchema = z.string().refine((value) => {
  const normalized = value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  return (
    isoDateTime.safeParse(normalized).success ||
    minuteDateTime.safeParse(normalized).success
  );
}, "Invalid datetime");
