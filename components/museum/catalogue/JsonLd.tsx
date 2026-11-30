interface JsonLdProps {
  readonly data: Record<string, unknown> | readonly Record<string, unknown>[];
}

/** Structured data for search engines (schema.org), as one script tag. */
export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify escapes everything but "<", which is escaped here.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replaceAll("<", String.raw`\u003c`),
      }}
    />
  );
}
