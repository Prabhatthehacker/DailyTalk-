import { describe, expect, it } from 'vitest';
import { contactTitle, dayLabel, formatDuration, initials, lastLabel, selfTitle } from '../src/lib/format';

describe('titles and labels', () => {
  it('shows the self chat title with a capital N', () => { expect(selfTitle('1234567890')).toBe('My No. 12345 67890'); });
  it('shows the number until a name is saved', () => {
    expect(contactTitle(undefined, '1234567890')).toBe('12345 67890');
    expect(contactTitle('  ', '1234567890')).toBe('12345 67890');
    expect(contactTitle('Asha', '1234567890')).toBe('Asha');
  });
  it('labels non-text messages', () => {
    expect(lastLabel('image')).toBe('📷 Photo'); expect(lastLabel('video')).toBe('🎥 Video');
    expect(lastLabel('audio')).toBe('🎤 Voice message'); expect(lastLabel('gif')).toBe('GIF'); expect(lastLabel('text', 'hi')).toBe('hi');
  });
  it('makes initials', () => { expect(initials('Asha Rao')).toBe('AR'); expect(initials('asha')).toBe('A'); expect(initials('')).toBe('?'); });
  it('formats durations', () => { expect(formatDuration(65)).toBe('1:05'); expect(formatDuration(300)).toBe('5:00'); expect(formatDuration(-3)).toBe('0:00'); });
  it('names days', () => {
    const now = new Date(2026, 11, 1, 15).getTime();
    expect(dayLabel(new Date(2026, 11, 1, 9).getTime(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 30, 9).getTime(), now)).toBe('Yesterday');
  });
});
