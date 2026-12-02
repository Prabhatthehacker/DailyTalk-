import { describe, expect, it } from 'vitest';
import { formatNumber, generateNumber, isValidNumber, normalizeNumber } from '../src/lib/number';

describe('Daily Talk numbers', () => {
  it('generates valid 10-digit numbers starting with 1-9', () => {
    for (let i = 0; i < 500; i++) {
      const n = generateNumber();
      expect(n).toMatch(/^[1-9][0-9]{9}$/);
      expect(isValidNumber(n)).toBe(true);
    }
  });
  it('is not constant', () => {
    expect(new Set(Array.from({ length: 50 }, generateNumber)).size).toBeGreaterThan(40);
  });
  it('formats as 12345 67890', () => { expect(formatNumber('1234567890')).toBe('12345 67890'); });
  it('leaves odd input alone when formatting', () => { expect(formatNumber('123')).toBe('123'); });
  it('normalizes typed input', () => { expect(normalizeNumber('12345 67890')).toBe('1234567890'); expect(normalizeNumber('+1 (234) 567-890')).toBe('1234567890'); });
  it('rejects bad numbers', () => { for (const b of ['0123456789', '123', '12345678901', 'abcdefghij', '']) expect(isValidNumber(b)).toBe(false); });
});
