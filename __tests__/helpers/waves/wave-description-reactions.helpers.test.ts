import { getReactionCount } from "@/components/waves/drops/reaction-utils";
import type { ApiWave } from "@/generated/models/ApiWave";
import { withDescriptionReactionCounts } from "@/helpers/waves/wave-description-reactions.helpers";

const waveWith = (reactions: unknown) =>
  ({
    id: "wave",
    description_drop: { id: "drop", title: "About", reactions },
  }) as unknown as ApiWave;

const profiles = (size: number) =>
  Array.from({ length: size }, (_, index) => ({ id: `profile-${index}` }));

it("keeps every reaction and its count, without the reactors", () => {
  const wave = waveWith([
    { reaction: ":+1:", profiles: profiles(73) },
    { reaction: ":heart:", profiles: profiles(2) },
  ]);

  const result = withDescriptionReactionCounts(wave);

  expect(result.description_drop.reactions).toEqual([
    { reaction: ":+1:", count: 73, profiles: [] },
    { reaction: ":heart:", count: 2, profiles: [] },
  ]);
  expect(result.description_drop.reactions.map(getReactionCount)).toEqual(
    wave.description_drop.reactions.map(getReactionCount)
  );
  expect(result.description_drop.title).toBe("About");
});

it("keeps a count the API already sent", () => {
  const result = withDescriptionReactionCounts(
    waveWith([{ reaction: ":+1:", count: 73, profiles: profiles(3) }])
  );

  expect(result.description_drop.reactions).toEqual([
    { reaction: ":+1:", count: 73, profiles: [] },
  ]);
});

it("does not change the wave it was given", () => {
  const wave = waveWith([{ reaction: ":+1:", profiles: profiles(1) }]);

  withDescriptionReactionCounts(wave);

  expect(wave.description_drop.reactions[0]?.profiles).toHaveLength(1);
});

it.each([[[]], [undefined]])(
  "returns a wave without reactions as it is: %p",
  (reactions) => {
    const wave = waveWith(reactions);

    expect(withDescriptionReactionCounts(wave)).toBe(wave);
  }
);
