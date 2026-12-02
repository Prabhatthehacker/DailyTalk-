import { config } from '../firebase';

export type MediaKind = 'image' | 'video' | 'audio';

export const isCatboxUrl = (u: string): boolean => /^https:\/\/files\.catbox\.moe\/[A-Za-z0-9._/-]+$/.test(u);
export const isGiphyUrl = (u: string): boolean => /^https:\/\/media[0-9]*\.giphy\.com\/.+$/.test(u);

export function kindOfFile(f: { type: string }): MediaKind | null {
  if (f.type.startsWith('image/')) return 'image';
  if (f.type.startsWith('video/')) return 'video';
  if (f.type.startsWith('audio/')) return 'audio';
  return null;
}

/** Returns an error message, or null when the file is fine to upload. */
export function validateFile(f: { type: string; size: number }, maxMb: number): string | null {
  if (!kindOfFile(f)) return 'Only photos, videos and voice messages can be sent.';
  if (f.size <= 0) return 'That file is empty.';
  if (f.size > maxMb * 1024 * 1024) return `That file is bigger than ${maxMb} MB.`;
  return null;
}

/** Uploads straight to catbox.moe (or your own proxy) and returns the files.catbox.moe link. */
export function uploadFile(file: File, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const err = validateFile(file, config.maxUploadMb);
    if (err) return reject(new Error(err));
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('fileToUpload', file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', config.uploadUrl);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () =>
      reject(new Error('Upload failed. Check your internet, or set up the upload proxy (see the README).'));
    xhr.onload = () => {
      const url = xhr.responseText.trim();
      if (xhr.status >= 200 && xhr.status < 300 && isCatboxUrl(url)) resolve(url);
      else reject(new Error('The upload server refused the file. Try again later.'));
    };
    xhr.send(form);
  });
}
