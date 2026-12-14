import {
  DOT_MILESTONES,
  MILESTONES,
  highestMilestoneCrossed,
  milestoneCopy,
  milestoneMessage,
  milestoneDotMessage,
  casesToMilestone,
  milestoneReached,
  milestonesCrossed,
} from "../milestones";

const at = (p: number) => MILESTONES.find((m) => m.percent === p)!;

describe("milestones", () => {
  it("has four milestones in order, with a dot on all but the last", () => {
    expect(MILESTONES.map((m) => m.percent)).toEqual([25, 50, 75, 100]);
    expect(DOT_MILESTONES.map((m) => m.percent)).toEqual([25, 50, 75]);
  });

  it("writes the copy for each milestone", () => {
    expect(milestoneCopy(at(25), 3, 10)).toEqual({
      emoji: "🌱",
      title: "A quarter done",
      body: "3 of 10 cases reviewed. Thank you.",
    });
    expect(milestoneCopy(at(50), 5, 10)).toEqual({
      emoji: "🎉",
      title: "Halfway there",
      body: "5 of 10 cases reviewed.",
    });
    expect(milestoneCopy(at(75), 8, 10)).toEqual({
      emoji: "⭐",
      title: "Three quarters done",
      body: "Only 2 cases left.",
    });
    expect(milestoneCopy(at(100), 10, 10)).toEqual({
      emoji: "🙏",
      title: "All 10 cases reviewed",
      body: "Thank you. Your reviews help make replies safer for families.",
    });
  });

  it("says one case left in the singular", () => {
    expect(milestoneCopy(at(75), 3, 4).body).toBe("Only 1 case left.");
  });

  it("never says a negative number of cases left", () => {
    expect(milestoneCopy(at(75), 9, 4).body).toBe("Only 0 cases left.");
  });

  it("shows the emoji then the title on a dot", () => {
    expect(milestoneMessage(at(25), 1, 4)).toBe("🌱 A quarter done");
    expect(milestoneMessage(at(100), 4, 4)).toBe("🙏 All 4 cases reviewed");
  });

  it("holds no em-dashes", () => {
    for (const m of MILESTONES) {
      const c = milestoneCopy(m, 3, 7);
      expect(`${c.title}${c.body}`).not.toContain("—");
    }
  });

  it("knows when a milestone is reached", () => {
    expect(milestoneReached(at(25), 2, 8)).toBe(true);
    expect(milestoneReached(at(25), 1, 8)).toBe(false);
    expect(milestoneReached(at(100), 8, 8)).toBe(true);
    expect(milestoneReached(at(25), 0, 0)).toBe(false);
  });

  it("lists the milestones crossed going up", () => {
    expect(milestonesCrossed(0, 1, 4).map((m) => m.percent)).toEqual([25]);
    expect(milestonesCrossed(0, 3, 4).map((m) => m.percent)).toEqual([25, 50, 75]);
    expect(milestonesCrossed(1, 1, 4)).toEqual([]);
    expect(milestonesCrossed(3, 1, 4)).toEqual([]);
    expect(milestonesCrossed(0, 1, 0)).toEqual([]);
  });

  it("gives the highest milestone newly crossed, or null", () => {
    expect(highestMilestoneCrossed(0, 3, 4)?.percent).toBe(75);
    expect(highestMilestoneCrossed(0, 4, 4)?.percent).toBe(100);
    expect(highestMilestoneCrossed(2, 2, 4)).toBeNull();
  });

  it("words an unreached dot as what is left, and a reached one as the thank-you", () => {
    expect(milestoneDotMessage(at(25), 0, 4)).toBe("🌰 Yet to sprout: 1 more case to a quarter");
    expect(milestoneDotMessage(at(50), 0, 10)).toBe("🎈 Yet to pop: 5 more cases to halfway");
    expect(milestoneDotMessage(at(75), 1, 4)).toBe("🚀 Yet to launch: 2 more cases to three quarters");
    expect(milestoneDotMessage(at(100), 3, 4)).toBe("🏁 Yet to finish: 1 more case to the end");
    expect(milestoneDotMessage(at(25), 1, 4)).toBe("🌱 A quarter done");
    expect(casesToMilestone(at(50), 9, 10)).toBe(0);
  });
});
