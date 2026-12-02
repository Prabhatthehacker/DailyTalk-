import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/firebase', () => ({ config: { uploadUrl: 'x', maxUploadMb: 200 } }));
import { isCatboxUrl, isGiphyUrl, kindOfFile, validateFile } from '../src/lib/media';

describe('media validation', () => {
  it('accepts only catbox file links', () => {
    expect(isCatboxUrl('https://files.catbox.moe/abc123.jpg')).toBe(true);
    for (const u of ['http://files.catbox.moe/a.jpg', 'https://evil.com/files.catbox.moe/a.jpg', 'https://files.catbox.moe.evil.com/a.jpg', 'https://catbox.moe/a.jpg', 'https://files.catbox.moe/a b.jpg']) expect(isCatboxUrl(u)).toBe(false);
  });
  it('accepts only giphy media links', () => {
    expect(isGiphyUrl('https://media2.giphy.com/media/x/200.gif')).toBe(true);
    expect(isGiphyUrl('https://media.giphy.com/media/x/200.gif')).toBe(true);
    for (const u of ['https://giphy.com/x', 'https://media.giphy.com.evil.com/x', 'http://media1.giphy.com/x']) expect(isGiphyUrl(u)).toBe(false);
  });
  it('finds the kind of a file', () => {
    expect(kindOfFile({ type: 'image/png' })).toBe('image'); expect(kindOfFile({ type: 'video/mp4' })).toBe('video');
    expect(kindOfFile({ type: 'audio/webm' })).toBe('audio'); expect(kindOfFile({ type: 'application/pdf' })).toBeNull();
  });
  it('checks type, empty files and size', () => {
    expect(validateFile({ type: 'image/png', size: 1000 }, 200)).toBeNull();
    expect(validateFile({ type: 'application/zip', size: 1000 }, 200)).toMatch(/Only photos/);
    expect(validateFile({ type: 'image/png', size: 0 }, 200)).toMatch(/empty/);
    expect(validateFile({ type: 'video/mp4', size: 201 * 1024 * 1024 }, 200)).toMatch(/200 MB/);
  });
});
