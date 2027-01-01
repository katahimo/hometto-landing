/** ほめスタンプの種類（praises.stampType）と表示名 */
export const STAMP_LABELS: Record<string, string> = {
  help: "てつだってくれた",
  idea: "ナイスアイデア",
  kind: "やさしいね",
  try: "がんばった",
};

export const stampLabel = (type: string) => STAMP_LABELS[type] ?? type;

/** グラフ用の短い表示名 */
const STAMP_SHORT_LABELS: Record<string, string> = {
  help: "てつだい",
  idea: "アイデア",
  kind: "やさしさ",
  try: "がんばり",
};
export const stampShortLabel = (type: string) => STAMP_SHORT_LABELS[type] ?? type;
