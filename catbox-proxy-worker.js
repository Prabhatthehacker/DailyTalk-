// Cloudflare Worker: upload proxy for catbox.moe (adds CORS headers)
export default {
  async fetch(request) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    };

    // Browser preflight check
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (request.method !== "POST") {
      return new Response("Send a POST request with the file.", {
        status: 405,
        headers: cors,
      });
    }

    try {
      // Forward the multipart form (reqtype + fileToUpload) straight to Catbox
      const upstream = await fetch("https://catbox.moe/user/api.php", {
        method: "POST",
        headers: { "Content-Type": request.headers.get("Content-Type") },
        body: request.body,
      });

      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { ...cors, "Content-Type": "text/plain" },
      });
    } catch (err) {
      return new Response("Proxy error: " + err.message, {
        status: 502,
        headers: cors,
      });
    }
  },
};
