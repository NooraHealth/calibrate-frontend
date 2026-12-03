import { conditionName, CONDITION_NAMES } from "../conditionAreas";

describe("conditionName", () => {
  it("gives the plain name of a known code, whatever its case", () => {
    expect(conditionName("ncd_htn")).toBe("Hypertension");
    expect(conditionName(" TB_RES ")).toBe("Tuberculosis");
    expect(Object.keys(CONDITION_NAMES)).toHaveLength(13);
  });
  it("makes an unknown code readable and gives nothing for a blank one", () => {
    expect(conditionName("rare_case-x")).toBe("Rare case x");
    expect(conditionName("")).toBe("");
  });
});
