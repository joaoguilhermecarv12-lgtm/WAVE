export function scopedKey(userId: string | undefined | null, name: string): string {
  const scope = userId && userId.trim() ? userId.trim() : "guest";
  return `wave_${scope}_${name}`;
}
