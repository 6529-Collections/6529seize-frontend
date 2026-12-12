import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";

/**
 * Holds the place of a body that loads in its own chunk, while the chunk
 * arrives, so opening it never shows an empty body. A preload usually has
 * the chunk cached by the first open, and then this never shows.
 */
export default function LazyBodyLoading() {
  return (
    <div
      className="tw-flex tw-justify-center tw-py-6"
      data-lazy-body-loading=""
    >
      <CircleLoader />
    </div>
  );
}
