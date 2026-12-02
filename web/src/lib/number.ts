// "Daily Talk numbers": random 10-digit ids (first digit 1-9). Not telephone numbers.
function randBelow(max: number): number {
  const buf = new Uint8Array(1);
  const limit = 256 - (256 % max); // rejection sampling: no modulo bias
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

export function generateNumber(): string {
  let s = String(1 + randBelow(9));
  for (let i = 0; i < 9; i++) s += String(randBelow(10));
  return s;
}

export const isValidNumber = (s: string): boolean => /^[1-9][0-9]{9}$/.test(s);
export const normalizeNumber = (s: string): string => s.replace(/\D/g, '');
export const formatNumber = (n: string): string => (n.length === 10 ? `${n.slice(0, 5)} ${n.slice(5)}` : n);
