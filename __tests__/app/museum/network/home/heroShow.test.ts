import {
  initialShow,
  MAX_MISSES,
  mountedSlides,
  showReducer,
  stepFrom,
  type ShowAction,
  type ShowState,
} from "@/app/museum/network/_home/heroShow";

const IMAGE = { url: "blob:image", width: 2400 };

function run(state: ShowState, ...actions: ShowAction[]): ShowState {
  return actions.reduce(showReducer, state);
}

const loaded = (index: number): ShowAction => ({
  type: "loaded",
  index,
  image: { ...IMAGE, url: `blob:${index}` },
});
const failed = (index: number): ShowAction => ({
  type: "failed",
  index,
  failure: "unavailable",
});
const next: ShowAction = { type: "step", direction: 1 };
const previous: ShowAction = { type: "step", direction: -1 };

describe("stepFrom", () => {
  it("wraps around both ways and skips failed slides", () => {
    const state = run(initialShow(4), failed(1));
    expect(stepFrom(state, 0, 1)).toBe(2);
    expect(stepFrom(state, 0, -1)).toBe(3);
    expect(stepFrom(state, 3, 1)).toBe(0);
  });

  it("stays put when every other slide failed", () => {
    const state = run(initialShow(3), failed(1), failed(2));
    expect(stepFrom(state, 0, 1)).toBe(0);
  });
});

describe("showReducer", () => {
  it("fetches only the first image, then the next one once it is in", () => {
    const start = initialShow(5);
    expect(mountedSlides(start)).toEqual([0]);
    expect(mountedSlides(run(start, loaded(0)))).toEqual([0, 1]);
  });

  it("shows the next slide at once when its image is in", () => {
    const state = run(initialShow(5), loaded(0), loaded(1), next);
    expect(state).toMatchObject({ shown: 1, target: 1, outgoing: 0 });
    // The one fading out stays; the one after is fetched next.
    expect(mountedSlides(state)).toEqual([0, 1, 2]);
  });

  it("keeps the shown slide, caption and all, until the next image is in", () => {
    let state = run(initialShow(5), loaded(0), next);
    expect(state).toMatchObject({ shown: 0, target: 1 });
    state = showReducer(state, loaded(1));
    expect(state).toMatchObject({ shown: 1, target: 1, outgoing: 0 });
  });

  it("goes back to the slide that just faded out", () => {
    const state = run(initialShow(5), loaded(0), loaded(1), next, previous);
    expect(state).toMatchObject({ shown: 0, target: 0, outgoing: 1 });
  });

  it("goes back from the first slide to the last", () => {
    const state = run(initialShow(5), loaded(0), previous);
    expect(state.target).toBe(4);
    expect(mountedSlides(state)).toEqual([0, 4]);
  });

  it("forgets an image whose layer has gone", () => {
    const state = run(initialShow(5), loaded(0), loaded(1), {
      type: "unloaded",
      index: 1,
    });
    expect(state.loaded.has(1)).toBe(false);
  });

  it("skips an image that fails and moves to the one after", () => {
    const state = run(initialShow(5), loaded(0), next, failed(1));
    expect(state).toMatchObject({ shown: 0, target: 2 });
    expect(mountedSlides(state)).toEqual([0, 2]);
  });

  it("skips a failed first image and shows the next that loads", () => {
    const state = run(initialShow(5), failed(0), loaded(1));
    expect(state).toMatchObject({ shown: 1, target: 1, outgoing: 0 });
    // The failed slide is not fetched again.
    expect(mountedSlides(state)).toEqual([1, 2]);
  });

  it(`stops looking after ${MAX_MISSES} failed images in a row`, () => {
    const state = run(initialShow(6), failed(0), failed(1), failed(2));
    expect(state).toMatchObject({ shown: 0, target: 0, misses: 3 });
    expect(mountedSlides(state)).toEqual([]);
  });

  it("asks for every image again on Try again", () => {
    const state = run(initialShow(6), failed(0), failed(1), failed(2), {
      type: "retry",
    });
    expect(state).toMatchObject({ shown: 0, target: 0, misses: 0, attempt: 1 });
    expect(state.failed.size).toBe(0);
    expect(mountedSlides(state)).toEqual([0]);
  });

  it("marks a failed upcoming image and fetches the one after it", () => {
    const state = run(initialShow(5), loaded(0), failed(1));
    expect(state).toMatchObject({ shown: 0, target: 0 });
    expect(mountedSlides(state)).toEqual([0, 2]);
    expect(showReducer(state, next).target).toBe(2);
  });

  it("does not move a show of one slide", () => {
    const state = run(initialShow(1), loaded(0), next);
    expect(state).toMatchObject({ shown: 0, target: 0 });
    expect(mountedSlides(state)).toEqual([0]);
  });
});
