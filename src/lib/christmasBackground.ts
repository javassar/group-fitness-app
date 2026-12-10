// ============================================================================
// CHRISTMAS BACKGROUND SWITCHER
// 1. Put your image file(s) inside images/christmas_background/
// 2. Type the exact filename inside the quotes below (e.g. 'plaid.jpg'),
//    or leave as '' for the solid color background
// 3. Change CHRISTMAS_TRANSPARENT_HEADER to true if you want the background
//    photo to fill behind the top header bar too (or false to keep the header fill)
// 4. Change CHRISTMAS_SCROLLING_BACKGROUND to true if you want the image to
//    scroll with the content and repeat/tile at its original size without
//    resizing or distorting (or false to stay static and not repeat)
// ============================================================================
export const CHRISTMAS_BACKGROUND_FILENAME = 'velvet_red_gold_sparkles.png';
export const CHRISTMAS_TRANSPARENT_HEADER = true;
export const CHRISTMAS_SCROLLING_BACKGROUND = false;

const CHRISTMAS_BACKGROUND_MODULES = import.meta.glob<{ default: string }>(
  ['../../images/christmas_background/*', '../images/christmas_background/*'],
  { eager: true },
);

/** Resolves a filename inside christmas_background into a CSS url(...) value or 'none'. */
export function resolveChristmasBackgroundUrl(
  filename: string = CHRISTMAS_BACKGROUND_FILENAME,
  modules: Record<string, { default: string }> = CHRISTMAS_BACKGROUND_MODULES,
): string {
  const target = (filename.trim().split('/').pop() ?? '').trim();
  if (!target) return 'none';

  const exactMatch = Object.entries(modules).find(([path]) => path.endsWith(`/${target}`));
  if (exactMatch) {
    return `url("${exactMatch[1].default}")`;
  }

  const lowerTarget = target.toLowerCase();
  const caseInsensitiveMatch = Object.entries(modules).find(([path]) =>
    path.toLowerCase().endsWith(`/${lowerTarget}`),
  );
  return caseInsensitiveMatch ? `url("${caseInsensitiveMatch[1].default}")` : 'none';
}
