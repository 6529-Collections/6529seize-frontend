export function ContractMetadata({
  uri,
  metadata,
  label,
}: {
  readonly uri: string;
  readonly metadata: unknown;
  readonly label: string;
}) {
  return (
    <div className="tw-min-w-0 tw-break-all tw-font-mono tw-text-xs tw-text-iron-300">
      <span dir="ltr" translate="no">
        {uri}
      </span>
      {metadata !== null && metadata !== undefined && (
        <details className="tw-mt-2">
          <summary className="tw-min-h-6 tw-cursor-pointer tw-font-sans tw-text-sm tw-text-white">
            {label}
          </summary>
          <pre
            dir="ltr"
            translate="no"
            className="tw-mt-2 tw-whitespace-pre-wrap tw-break-all tw-text-xs tw-text-iron-300"
          >
            {typeof metadata === "string"
              ? metadata
              : JSON.stringify(metadata, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
