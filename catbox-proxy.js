// Optional Cloudflare Worker: forwards uploads to catbox.moe and adds CORS headers.
// Deploy it free at workers.cloudflare.com, then set VITE_UPLOAD_URL (website) and UPLOAD_URL (Android)
// to the worker's address. That address is public and safe to share.
//
// Worker settings (Settings, Variables and Secrets):
//   ALLOWED_ORIGIN   (variable)  your website address, for example https://YOURNAME.github.io
//   CATBOX_USERHASH  (SECRET)    your catbox user hash. Make it type "Secret" so it stays hidden.
//                                NEVER put the user hash in GitHub, in VITE_UPLOAD_URL or in UPLOAD_URL:
//                                those end up inside the public website and APK.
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
    const reply = (text, status) => new Response(text, { status, headers: { ...cors, 'Content-Type': 'text/plain' } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply('POST only', 405);
    if (allowed !== '*' && origin && origin !== allowed) return reply('Not allowed from this website', 403);
    if (Number(request.headers.get('Content-Length') || 0) > 200 * 1024 * 1024) return reply('Too large', 413);

    let init;
    if (env.CATBOX_USERHASH) {
      // Add the secret user hash on the server, and only ever allow plain uploads (no deleting).
      const form = await request.formData();
      if (form.get('reqtype') !== 'fileupload') return reply('Only uploads are allowed', 400);
      form.set('userhash', env.CATBOX_USERHASH);
      init = { method: 'POST', body: form };
    } else {
      init = { method: 'POST', headers: { 'Content-Type': request.headers.get('Content-Type') || '' }, body: request.body };
    }
    const upstream = await fetch('https://catbox.moe/user/api.php', init);
    return reply(await upstream.text(), upstream.status);
  },
};
