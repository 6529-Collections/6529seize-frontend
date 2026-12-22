import { act, renderHook } from "@testing-library/react";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { useExpandedReplyThreadsStore } from "@/components/waves/drops/reply-threads/WaveReplyThreadsContext";
import { useWaveDropsSerialScroll } from "@/components/waves/drops/wave-drops-all/hooks/useWaveDropsSerialScroll";

it("cancels a profile return when the reader scrolls during a late first page", async () => {
  const scrollContainerRef = { current: null as HTMLDivElement | null };
  const fetchNextPage = jest.fn().mockResolvedValue(undefined);
  const waitAndRevealDrop = jest.fn();
  const { result, rerender } = renderHook(
    (loaded: boolean) =>
      useWaveDropsSerialScroll({
        waveId: "wave",
        dropId: null,
        initialDrop: 42,
        initialOffset: 80,
        waveMessages: loaded
          ? {
              id: "wave",
              isLoading: false,
              isLoadingNextPage: false,
              hasNextPage: true,
              latestFetchedSerialNo: 98,
              allDropsCount: 1,
              hasMoreLocal: false,
              loadMoreLocally: jest.fn(),
              fetchNextPageForDrop: jest.fn(),
              waitAndRevealDrop,
              drops: [
                {
                  id: "latest",
                  serial_no: 98,
                  type: DropSize.LIGHT,
                  waveId: "wave",
                  stableKey: "latest",
                  stableHash: "latest",
                },
              ],
            }
          : undefined,
        fetchNextPage,
        waitAndRevealDrop,
        scrollContainerRef,
        shouldPinToBottom: false,
        scrollToVisualBottom: jest.fn(),
      }),
    { initialProps: false }
  );
  expect(result.current.serialTarget).toBe(42);
  const container = document.createElement("div");
  scrollContainerRef.current = container;
  rerender(true);
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  await act(async () => {
    container.dispatchEvent(new Event("touchstart"));
  });
  expect(result.current.serialTarget).toBeNull();
  expect(result.current.isScrolling).toBe(false);
  expect(waitAndRevealDrop).not.toHaveBeenCalled();
});

it("centers the exact reply when it mounts after its thread opened", () => {
  const container = document.createElement("div");
  const parent = document.createElement("div");
  const reply = document.createElement("div");
  container.appendChild(parent);
  parent.appendChild(reply);
  Object.defineProperties(container, {
    clientHeight: { value: 200 },
    scrollHeight: { value: 900 },
    scrollTo: { value: jest.fn() },
  });
  jest
    .spyOn(container, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, 300, 200));
  jest
    .spyOn(reply, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 650, 300, 40));

  const linkedReply = {
    parentDropId: "root",
    parentSerialNo: 10,
    replySerialNo: 12,
  };
  const scrollContainerRef = { current: container };
  const { result } = renderHook(() => {
    const replyThreadStore = useExpandedReplyThreadsStore();
    useWaveDropsSerialScroll({
      waveId: "wave",
      dropId: null,
      initialDrop: null,
      replyThreadStore,
      waveMessages: undefined,
      fetchNextPage: jest.fn(),
      waitAndRevealDrop: jest.fn(),
      scrollContainerRef,
      shouldPinToBottom: false,
      scrollToVisualBottom: jest.fn(),
    });
    return replyThreadStore;
  });

  act(() => result.current.setLinkedReply(linkedReply));
  expect(container.scrollTo).not.toHaveBeenCalled();
  act(() => result.current.setLinkedReplyElement(linkedReply, reply));
  expect(container.scrollTo).toHaveBeenCalledWith({
    behavior: "auto",
    top: 570,
  });
});

it("reports the held target until the reader scrolls", () => {
  const container = document.createElement("div");
  const parent = document.createElement("div");
  const reply = document.createElement("div");
  container.appendChild(parent);
  parent.appendChild(reply);
  Object.defineProperties(container, {
    clientHeight: { value: 200 },
    scrollHeight: { value: 900 },
    scrollTo: { value: jest.fn() },
  });
  jest
    .spyOn(container, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, 300, 200));
  jest
    .spyOn(reply, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 650, 300, 40));

  const linkedReply = {
    parentDropId: "root",
    parentSerialNo: 10,
    replySerialNo: 12,
  };
  const scrollContainerRef = { current: container };
  const { result } = renderHook(() => {
    const replyThreadStore = useExpandedReplyThreadsStore();
    const scroll = useWaveDropsSerialScroll({
      waveId: "wave",
      dropId: null,
      initialDrop: null,
      replyThreadStore,
      waveMessages: undefined,
      fetchNextPage: jest.fn(),
      waitAndRevealDrop: jest.fn(),
      scrollContainerRef,
      shouldPinToBottom: false,
      scrollToVisualBottom: jest.fn(),
    });
    return { replyThreadStore, scroll };
  });

  expect(result.current.scroll.isHoldingTarget).toBe(false);
  act(() => result.current.replyThreadStore.setLinkedReply(linkedReply));
  act(() =>
    result.current.replyThreadStore.setLinkedReplyElement(linkedReply, reply)
  );
  expect(result.current.scroll.isHoldingTarget).toBe(true);

  act(() => {
    container.dispatchEvent(new Event("wheel"));
  });
  expect(result.current.scroll.isHoldingTarget).toBe(false);
});
