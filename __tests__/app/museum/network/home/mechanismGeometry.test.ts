import { routeGeometry } from "@/app/museum/network/_home/mechanismGeometry";

describe("routeGeometry", () => {
  it("draws four horizontal lanes that meet through the decision", () => {
    const geometry = routeGeometry("horizontal", 4);
    expect(geometry.viewBox).toBe("0 0 400 100");
    expect(geometry.lanes).toHaveLength(4);
    // Lane dots at funders, proposal, decision and acquisition.
    const first = geometry.dots[0] ?? [];
    expect(first.map(([along]) => along)).toEqual([50, 150, 250, 350]);
    // Apart at the start and the end, together in the middle.
    expect(first[0]?.[1]).toBe(12.5);
    expect(first[1]?.[1]).toBeCloseTo(42.5);
    expect(first[2]?.[1]).toBeCloseTo(42.5);
    expect(first[3]?.[1]).toBe(12.5);
    expect(geometry.lanes[0]).toMatch(/^M 0 12\.5 L 50 12\.5 C /u);
    expect(geometry.lanes[0]).toMatch(/L 400 12\.5$/u);
  });

  it("draws vertical lanes through all five stages", () => {
    const geometry = routeGeometry("vertical", 4);
    expect(geometry.viewBox).toBe("0 0 100 500");
    const last = geometry.dots[3] ?? [];
    expect(last.map(([along]) => along)).toEqual([50, 150, 250, 350, 450]);
    expect(last[0]?.[1]).toBe(87.5);
    expect(last[4]?.[1]).toBe(87.5);
    // Vertical paths put the lane's position first: "x y".
    expect(geometry.lanes[3]).toMatch(/^M 87\.5 0 L 87\.5 50 C /u);
    expect(geometry.lanes[3]).toMatch(/L 87\.5 500$/u);
  });

  it("keeps lanes in order where they run together", () => {
    const geometry = routeGeometry("horizontal", 4);
    const middle = geometry.dots.map((dots) => dots[2]?.[1] ?? 0);
    expect([...middle].sort((a, b) => a - b)).toEqual(middle);
    expect(new Set(middle).size).toBe(4);
  });

  it("stops a lane at the Acquisition stage when its works are not in the Collection", () => {
    const horizontal = routeGeometry("horizontal", 4, [
      true,
      true,
      true,
      false,
    ]);
    expect(horizontal.lanes[0]).toMatch(/L 400 12\.5$/u);
    expect(horizontal.lanes[3]).toMatch(/ 350 87\.5$/u);
    expect(horizontal.dots[3]?.map(([along]) => along)).toEqual([
      50, 150, 250, 350,
    ]);
    const vertical = routeGeometry("vertical", 4, [true, true, true, false]);
    expect(vertical.dots[3]?.map(([along]) => along)).toEqual([
      50, 150, 250, 350,
    ]);
    expect(vertical.lanes[3]).toMatch(/87\.5 350$/u);
    expect(vertical.dots[0]).toHaveLength(5);
  });
});
