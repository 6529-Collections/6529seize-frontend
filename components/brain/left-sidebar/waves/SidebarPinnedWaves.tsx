"use client";

import "@/i18n/namespaces/wave-sidebar";
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent,
} from "react";
import type { AnimatedSidebarWaveTreeRow } from "@/hooks/useAnimatedSidebarWaveRows";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { PinnedWaveLinkContext } from "./PinnedWaveLinkContext";
import { SidebarWaveTreeRowTransition } from "./SidebarWaveTreeRowTransition";
import {
  canDragPinnedRowFrom,
  suppressPinnedRowDropClick,
  usePinnedRowSensors,
} from "./pinnedRowDrag";
import lift from "./pinnedRowDrag.module.css";

interface PinnedWaveGroup {
  readonly id: string;
  readonly parent: AnimatedSidebarWaveTreeRow;
  readonly children: AnimatedSidebarWaveTreeRow[];
}

interface SidebarPinnedWavesProps {
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly rows: readonly AnimatedSidebarWaveTreeRow[];
  readonly getRowHeight: (row: AnimatedSidebarWaveTreeRow) => number;
  readonly renderRow: (row: AnimatedSidebarWaveTreeRow) => ReactNode;
}

function groupPinnedRows(
  rows: readonly AnimatedSidebarWaveTreeRow[]
): PinnedWaveGroup[] {
  const groups: PinnedWaveGroup[] = [];
  for (const row of rows) {
    if (row.depth === 0) {
      groups.push({
        id: row.wave.id,
        parent: row,
        children: [],
      });
    } else {
      groups.at(-1)?.children.push(row);
    }
  }
  return groups;
}

function SortablePinnedWave({
  group,
  controls,
  renderRow,
}: {
  readonly group: PinnedWaveGroup;
  readonly controls: boolean;
  readonly renderRow: (row: AnimatedSidebarWaveTreeRow) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: group.id, disabled: !controls });
  const { parent, children } = group;

  function onMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (event.button === 0 && canDragPinnedRowFrom(event.target)) {
      listeners?.["onMouseDown"]?.(event);
    }
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (canDragPinnedRowFrom(event.target)) {
      listeners?.["onTouchStart"]?.(event);
    }
  }

  const descriptionId = attributes["aria-describedby"];
  const linkProps = useMemo(
    () => ({
      // WebKit can lift a link before the reorder sensor sees movement.
      draggable: false,
      ...(listeners && {
        ref: setActivatorNodeRef,
        "aria-describedby": descriptionId,
        "aria-keyshortcuts": "Space",
        onKeyDown: (event: ReactKeyboardEvent<HTMLAnchorElement>) => {
          listeners["onKeyDown"]?.(event);
        },
      }),
    }),
    [descriptionId, listeners, setActivatorNodeRef]
  );

  return (
    <div
      ref={setNodeRef}
      className={clsx(
        "motion-reduce:tw-!transition-none tw-min-w-0",
        lift["row"]
      )}
      data-pin-dragging={isDragging || undefined}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
    >
      <div
        className={clsx(
          lift["surface"],
          "[-webkit-touch-callout:none] [&_img]:[-webkit-user-drag:none]",
          controls && "tw-select-none [&_a]:tw-cursor-grab"
        )}
        onMouseDown={controls ? onMouseDown : undefined}
        onTouchStart={controls ? onTouchStart : undefined}
      >
        <PinnedWaveLinkContext.Provider value={linkProps}>
          {renderRow(parent)}
        </PinnedWaveLinkContext.Provider>
      </div>
      {children.map(renderRow)}
    </div>
  );
}

function SidebarPinnedWaves({
  listRef,
  rows,
  getRowHeight,
  renderRow,
}: SidebarPinnedWavesProps) {
  // Both sidebar layouts mount this list inside MyStreamProvider.
  const { waves: streamWaves } = useMyStream();
  const {
    reorderPinnedWaves: onReorder,
    isSavingPinnedWaveOrder: isSaving,
    hasPinnedWavesError: hasLoadingError,
    retryPinnedWaves: onRetry,
  } = streamWaves;
  const locale = useBrowserLocale();
  const groups = groupPinnedRows(rows);
  const ids = groups.map((group) => group.id);
  const dragStartIds = useRef<readonly string[]>([]);
  const saving = useRef(false);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const sensors = usePinnedRowSensors();

  async function move(from: number, to: number) {
    if (
      !onReorder ||
      isSaving ||
      saving.current ||
      from < 0 ||
      from >= ids.length ||
      to < 0 ||
      from === to ||
      to >= ids.length
    )
      return;
    saving.current = true;
    setStatus(null);
    try {
      await onReorder(ids, arrayMove(ids, from, to));
      setStatus("saved");
    } catch {
      setStatus("error");
    } finally {
      saving.current = false;
    }
  }

  function endDrag(event: DragEndEvent) {
    suppressPinnedRowDropClick(event);
    const { active, over } = event;
    if (
      !over ||
      ids.length !== dragStartIds.current.length ||
      ids.some((id, index) => id !== dragStartIds.current[index])
    )
      return;
    void move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  }

  function renderTransition(row: AnimatedSidebarWaveTreeRow) {
    return (
      <SidebarWaveTreeRowTransition
        key={row.key}
        row={row}
        rowHeight={getRowHeight(row)}
      >
        {renderRow(row)}
      </SidebarWaveTreeRowTransition>
    );
  }

  return (
    <section aria-label={t(locale, "waves.sidebar.pinned")}>
      <div ref={listRef}>
        <DndContext
          sensors={sensors}
          accessibility={{
            screenReaderInstructions: {
              draggable: t(locale, "waves.sidebar.dragInstructions"),
            },
            announcements: {
              onDragStart: () => t(locale, "waves.sidebar.dragStarted"),
              onDragOver: ({ over }) => {
                const position = ids.indexOf(String(over?.id)) + 1;
                return position > 0
                  ? t(locale, "waves.sidebar.dragPosition", { position })
                  : undefined;
              },
              onDragEnd: () => undefined,
              onDragCancel: () => t(locale, "waves.sidebar.dragCancelled"),
            },
          }}
          collisionDetection={closestCenter}
          onDragStart={() => {
            dragStartIds.current = ids;
          }}
          onDragEnd={endDrag}
          onDragCancel={suppressPinnedRowDropClick}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {groups.map((group) => (
              <SortablePinnedWave
                key={group.id}
                group={group}
                controls={Boolean(onReorder) && !isSaving && ids.length > 1}
                renderRow={renderTransition}
              />
            ))}
          </SortableContext>
        </DndContext>
        {hasLoadingError && (
          <div className="tw-flex tw-items-center tw-gap-2 tw-px-4 tw-py-3 tw-text-sm tw-text-iron-300">
            <p role="alert">{t(locale, "waves.sidebar.pinsLoadError")}</p>
            <button
              type="button"
              className="tw-rounded-md tw-bg-iron-800 tw-px-3 tw-py-1 tw-text-iron-100"
              aria-label={t(locale, "waves.sidebar.pinsRetryLabel")}
              onClick={() => void onRetry?.()}
            >
              {t(locale, "waves.sidebar.joinedRetry")}
            </button>
          </div>
        )}
      </div>
      {status === "error" && !hasLoadingError && (
        <p role="alert" className="tw-px-4 tw-py-1 tw-text-xs tw-text-iron-300">
          {t(locale, "waves.sidebar.pinOrderSaveError")}
        </p>
      )}
      <output className="tw-sr-only">
        {status === "saved" && t(locale, "waves.sidebar.pinOrderSaved")}
      </output>
    </section>
  );
}

export function usePinnedSidebarList(
  showPins: boolean,
  profileKey: string,
  props: SidebarPinnedWavesProps
) {
  const { waves } = useMyStream();
  if (!showPins || (props.rows.length === 0 && !waves.hasPinnedWavesError)) {
    return null;
  }
  return <SidebarPinnedWaves key={profileKey} {...props} />;
}
