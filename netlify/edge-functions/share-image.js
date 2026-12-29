// The picture WhatsApp and Facebook show for the website link. They do not run the page's code,
// so this address always answers with the sharing picture chosen in /admin.
export default async (request) => {
  const { origin } = new URL(request.url);
  let picture = `${origin}/src/og-image-2.jpg`;
  try {
    const config = await (await fetch(`${origin}/js/config.js`)).text();
    const [, url] = config.match(/SUPABASE_URL = '(https:\/\/[a-z0-9]+\.supabase\.co)'/);
    const [, key] = config.match(/SUPABASE_KEY = '([\w.-]+)'/);
    const answer = await fetch(`${url}/rest/v1/site_pictures?slot=eq.share&select=pictures(srcs)`, { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
    const chosen = Object.values((await answer.json())[0].pictures.srcs).at(-1);
    if (chosen.startsWith(`${url}/storage/v1/object/public/`)) picture = chosen;
  } catch { /* not connected or not reachable: the starting picture */ }
  const image = await fetch(picture);
  return new Response(image.body, { status: image.status, headers: { 'Content-Type': image.headers.get('Content-Type') || 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
};

export const config = { path: '/share-image.jpg' };
