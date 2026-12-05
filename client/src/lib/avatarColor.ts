/**
 * アバターの色 ID（users.avatarColor）を Tailwind の背景クラスに変換する。
 * Tailwind はソース中の完全なクラス名だけを生成するため、`bg-${color}` のような組み立てはせず、ここに列挙する。
 */
const AVATAR_BG: Record<string, string> = {
  blue: "bg-blue-400",
  pink: "bg-pink-400",
  green: "bg-green-400",
  yellow: "bg-yellow-400",
  purple: "bg-purple-400",
  orange: "bg-orange-400",
  red: "bg-red-400",
};

export function avatarBgClass(color: string | null | undefined): string {
  return (color && AVATAR_BG[color]) || "bg-primary";
}
