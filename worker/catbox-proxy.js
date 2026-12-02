// Optional Cloudflare Worker: forwards uploads to catbox.moe and adds CORS headers,
// for the case where your browser blocks direct uploads. Deploy it free at workers.cloudflare.com,
// then set VITE_UPLOAD_URL (website) / UPLOAD_URL (Android) to the worker's address.
// Set ALLOWED_ORIGIN in the worker settings to your website address, for example https://you.github.io
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowed === '*' ? '*' : (origin === allowed ? origin : allowed),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return new Response('POST only', { status: 405, headers: cors });
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > 200 * 1024 * 1024) return new Response('Too large', { status: 413, headers: cors });
    const upstream = await fetch('https://catbox.moe/user/api.php', { method: 'POST', headers: { 'Content-Type': request.headers.get('Content-Type') || '' }, body: request.body });
    const text = await upstream.text();
    return new Response(text, { status: upstream.status, headers: { ...cors, 'Content-Type': 'text/plain' } });
  },
};
