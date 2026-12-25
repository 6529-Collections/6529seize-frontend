import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import {
  hasOlderProxyAction,
  withoutRatingProxyActions,
} from "@/helpers/profile-proxy.helpers";

const proxy = (
  id: string,
  types: readonly ApiProfileProxyActionType[]
): ApiProfileProxy =>
  ({
    id,
    actions: types.map((action_type, index) => ({
      id: `${id}-${index}`,
      action_type,
    })),
  }) as unknown as ApiProfileProxy;

const RATINGS = [
  ApiProfileProxyActionType.AllocateRep,
  ApiProfileProxyActionType.AllocateCic,
];

describe("older proxy actions", () => {
  it("counts every action but REP and NIC as an older proxy action", () => {
    expect(hasOlderProxyAction(proxy("ratings", RATINGS))).toBe(false);
    expect(hasOlderProxyAction(proxy("none", []))).toBe(false);
    for (const type of [
      ApiProfileProxyActionType.CreateWave,
      ApiProfileProxyActionType.ReadWave,
      ApiProfileProxyActionType.CreateDropToWave,
      ApiProfileProxyActionType.RateWaveDrop,
      ApiProfileProxyActionType.PublishCms,
    ]) {
      expect(hasOlderProxyAction(proxy(type, [...RATINGS, type]))).toBe(true);
    }
  });

  it("drops REP and NIC actions, then any proxy left with none", () => {
    const kept = proxy("kept", [
      ApiProfileProxyActionType.AllocateRep,
      ApiProfileProxyActionType.RateWaveDrop,
    ]);
    const result = withoutRatingProxyActions([kept, proxy("gone", RATINGS)]);
    expect(result.map((entry) => entry.id)).toEqual(["kept"]);
    expect(result[0]?.actions.map((action) => action.action_type)).toEqual([
      ApiProfileProxyActionType.RateWaveDrop,
    ]);
    expect(kept.actions).toHaveLength(2);
  });
});
