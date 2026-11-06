/**
 * Resolve a public asset path so it works in every environment:
 *  - hosted web (origin root, e.g. /shortcuts/x.png)
 *  - Android APK (file:///android_asset/www/… — leading slash would point
 *    at the filesystem root and break the image).
 *
 * Use for any <img src> / background URL that points at `public/` assets.
 */
export function assetUrl(p: string): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return p.replace(/^\//, '');
  }
  return p;
}
