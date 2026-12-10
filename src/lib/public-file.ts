/**
 * Build-time check for files under public/. Lets components show an explicit
 * placeholder until a real photo or logo is dropped in at its data path.
 */
import fs from 'node:fs';
import path from 'node:path';

export function publicFileExists(webPath: string | undefined | null): boolean {
  if (!webPath) return false;
  return fs.existsSync(path.join(process.cwd(), 'public', webPath.replace(/^\//, '')));
}

/** .avif / .webp versions sitting next to an image under public/, best first. */
export function modernSources(webPath: string): { type: string; srcset: string }[] {
  return ['avif', 'webp']
    .map((ext) => ({ type: `image/${ext}`, srcset: webPath.replace(/\.\w+$/, `.${ext}`) }))
    .filter((s) => publicFileExists(s.srcset));
}
