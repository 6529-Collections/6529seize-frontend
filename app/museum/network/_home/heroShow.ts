/**
 * The home page slideshow's state, without React: which slide is shown,
 * which one the show is moving to, which images have loaded or failed
 * their check. A slide is shown only once its image has passed the check,
 * so the caption always names the image in the frame.
 */

export type SlideFailure = "unavailable" | "mismatch";

/** A verified image, ready to show. */
export interface LoadedImage {
  readonly url: string;
  /** The derivative's width, for the full-screen preview. */
  readonly width: number;
}

export interface ShowState {
  readonly count: number;
  /** The slide whose caption is shown, and whose image is once it loads. */
  readonly shown: number;
  /** The slide the show is moving to; `shown` when at rest. */
  readonly target: number;
  readonly direction: 1 | -1;
  /** The slide shown before `shown`, kept mounted while it fades out. */
  readonly outgoing: number | null;
  readonly loaded: ReadonlyMap<number, LoadedImage>;
  readonly failed: ReadonlyMap<number, SlideFailure>;
  /** Images that failed since the show last moved or showed one. */
  readonly misses: number;
  /** Raised by Try again, so every image is asked for anew. */
  readonly attempt: number;
}

export type ShowAction =
  | { readonly type: "step"; readonly direction: 1 | -1 }
  | {
      readonly type: "loaded";
      readonly index: number;
      readonly image: LoadedImage;
    }
  | { readonly type: "unloaded"; readonly index: number }
  | {
      readonly type: "failed";
      readonly index: number;
      readonly failure: SlideFailure;
    }
  | { readonly type: "retry" };

/**
 * Failed images in a row before the show stops looking further, so a
 * visitor offline does not fetch the whole pool one image after another.
 */
export const MAX_MISSES = 3;

export function initialShow(count: number): ShowState {
  return {
    count,
    shown: 0,
    target: 0,
    direction: 1,
    outgoing: null,
    loaded: new Map(),
    failed: new Map(),
    misses: 0,
    attempt: 0,
  };
}

/** The next slide from `from` that has not failed; `from` when there is none. */
export function stepFrom(
  state: Pick<ShowState, "count" | "failed">,
  from: number,
  direction: 1 | -1
): number {
  const { count } = state;
  for (let offset = 1; offset < count; offset += 1) {
    const index = (((from + direction * offset) % count) + count) % count;
    if (!state.failed.has(index)) return index;
  }
  return from;
}

/** Moves to `target`, showing it at once when its image has loaded. */
function moveTo(state: ShowState, target: number): ShowState {
  if (target !== state.shown && state.loaded.has(target)) {
    return {
      ...state,
      target,
      shown: target,
      outgoing: state.shown,
      misses: 0,
    };
  }
  return { ...state, target };
}

export function showReducer(state: ShowState, action: ShowAction): ShowState {
  switch (action.type) {
    case "step": {
      if (state.count < 2) return state;
      const target = stepFrom(state, state.target, action.direction);
      return moveTo(
        { ...state, direction: action.direction, misses: 0 },
        target
      );
    }
    case "loaded": {
      // A repeated report changes nothing.
      if (state.loaded.get(action.index)?.url === action.image.url) {
        return state;
      }
      const loaded = new Map(state.loaded).set(action.index, action.image);
      const next = { ...state, loaded };
      return action.index === state.target ? moveTo(next, action.index) : next;
    }
    case "unloaded": {
      if (!state.loaded.has(action.index)) return state;
      const loaded = new Map(state.loaded);
      loaded.delete(action.index);
      return { ...state, loaded };
    }
    case "failed": {
      if (state.failed.get(action.index) === action.failure) return state;
      const failed = new Map(state.failed).set(action.index, action.failure);
      const next = { ...state, failed, misses: state.misses + 1 };
      if (action.index !== state.target) return next;
      // The image the show was moving to failed: try the one after it, up
      // to MAX_MISSES in a row, else stay on the shown slide.
      const after = stepFrom(next, action.index, state.direction);
      if (next.misses >= MAX_MISSES || after === action.index) {
        return { ...next, target: state.shown };
      }
      return moveTo(next, after);
    }
    case "retry":
      return {
        ...state,
        target: state.shown,
        failed: new Map(),
        misses: 0,
        attempt: state.attempt + 1,
      };
    default:
      return state;
  }
}

/**
 * The slides whose images are fetched now: the one fading out, the one
 * shown, the one the show is moving to and, once the shown image is in,
 * the next one, so the show never fetches more than one image ahead.
 */
export function mountedSlides(state: ShowState): number[] {
  const indices = new Set<number>();
  if (state.outgoing !== null) indices.add(state.outgoing);
  indices.add(state.shown);
  indices.add(state.target);
  if (
    state.count > 1 &&
    state.target === state.shown &&
    state.loaded.has(state.shown)
  ) {
    indices.add(stepFrom(state, state.shown, 1));
  }
  return [...indices].filter(
    (index) => !state.failed.has(index) || state.loaded.has(index)
  );
}
