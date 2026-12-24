// The public URL of the site. NEXT_PUBLIC_SITE_URL wins; on Vercel, the
// production domain is provided automatically, so no extra setting is needed.
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/$/, '')}`;
  return 'https://kawazu-black.vercel.app';
}

export const SITE_DESCRIPTION = '青空文庫の作品の冒頭を、題名と作者を伏せて一篇ずつ読む。先入観から離れて、新しい作品と出会うための読書アプリ。';
