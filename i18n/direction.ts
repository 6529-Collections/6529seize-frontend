// Use the language of the rendered messages, never a pending preference or
// navigator language. The browser and route allowlists control availability.
export function textDirection(language: string): "ltr" | "rtl" {
  return /^(?:ar|fa|he|ur)(?:-|$)/i.test(language) ? "rtl" : "ltr";
}
