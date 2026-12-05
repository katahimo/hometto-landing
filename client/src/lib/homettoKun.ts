/** 子どもたちに親しみやすい、ほめ言葉を届けるキャラクター「ほめっとくん」 */
export const HOMETTO_KUN = "ほめっとくん";
export const HOMETTO_KUN_EN = "Hometto-kun";

/** ほめっとくんの数を「12こ」の形式に整える（null/undefined は 0） */
export function formatKunCount(n: number | null | undefined): string {
  return `${n ?? 0}こ`;
}
