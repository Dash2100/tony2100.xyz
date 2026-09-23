/** Site identity shared by the public worker (SEO shells, feeds) and the blog SPA. */
export const SITE_NAME = "Tony2100's Life Log";
export const SITE_TAGLINE = '生活紀錄與技術筆記';
export const DEFAULT_DESC =
  'Tony2100（tony2100）的個人部落格：生活紀錄、技術筆記、前端開發心得。';
export const POSTS_DESC = 'Tony2100 的所有文章：技術筆記、生活紀錄與隨筆。';
export const NOTES_DESC = '那些不夠長到寫成一篇文章，卻又想記下來的事——Tony2100 的隨手筆記。';
export const BASE_KEYWORDS = [
  'tony2100', 'Tony2100', "Tony2100's Life Log", '部落格', '技術筆記', '生活紀錄',
];
export const HOME_COVER = '/imgs/home-cover.png';
export const DEFAULT_COVER = '/imgs/cover-default.png';

/** `標題｜Tony2100's Life Log`, or the home title when no page title. */
export const fullTitle = (title) =>
  title ? `${title}｜${SITE_NAME}` : `${SITE_NAME}｜${SITE_TAGLINE}`;

/** Trailing-slash canonical paths everywhere (matches the sitemap). */
export const canonicalPath = (path) => (path === '/' ? '/' : String(path).replace(/\/?$/, '/'));
