/**
 * The plain names for the condition areas a ticket is stored under. Written by
 * the Noora team: the data carries short codes (`anc`, `ncd_htn`), and a rater
 * should read the name. A code with no entry is made readable instead, so a new
 * code still shows something sensible until a name is added here.
 */
export const CONDITION_NAMES: Record<string, string> = {
  anc: "Antenatal care",
  anc_edd: "Antenatal care: due date",
  pnc: "Postnatal care",
  pnc_dob: "Postnatal care: baby's date of birth",
  sncu: "Special newborn care unit",
  ncd: "Non-communicable disease",
  ncd_htn: "Hypertension",
  cardiology: "Cardiology",
  cardiology_post_surgery: "Cardiology: after surgery",
  hrpw: "High-risk pregnancy",
  ghw: "General health & wellness",
  ghw_cardiac: "Cardiac wellness",
  tb_res: "Tuberculosis",
};

/** The name to show for a stored condition code, or an empty string when there is none. */
export function conditionName(code: string): string {
  const key = code.trim().toLowerCase();
  if (!key) return "";
  const known = CONDITION_NAMES[key];
  if (known) return known;
  const spaced = key.replace(/[_-]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
