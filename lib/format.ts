/** Dollars per contract from a per-share value. Small amounts keep their cents. */
export const dollars = (x: number, dp = 0) => {
  const fixed = Math.abs(x).toFixed(dp);
  return `${x < 0 && Number(fixed) !== 0 ? "-" : ""}$${fixed.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
};
export const percent = (x: number) => `${(x * 100).toFixed(2)}%`;
export const count = (x: number) => String(Math.round(x));
