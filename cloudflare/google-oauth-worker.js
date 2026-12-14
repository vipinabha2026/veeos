/**
 * Optional 1-Time Permanent Google OAuth Refresh Proxy for Cloudflare Workers.
 * Deploy this as a tiny Cloudflare Worker and set two Secrets:
 *   - GOOGLE_CLIENT_ID
 *   - GOOGLE_CLIENT_SECRET
 * Then paste your Worker URL (e.g. https://veeos-google-oauth.<sub >.workers.dev)
 * inside VeeOS -> Connected Apps -> Google Calendar & Drive -> Zero-Popup Refresh URL.
 * After signing in ONCE, VeeOS refreshes access tokens silently forever on all PCs.
 */
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    const corsHeaders = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const params = new URLSearchParams();
    params.set('client_id', env.GOOGLE_CLIENT_ID || '');
    params.set('client_secret', env.GOOGLE_CLIENT_SECRET || '');

    if (url.pathname.endsWith('/exchange')) {
      params.set('code', body.code || '');
      params.set('redirect_uri', body.redirect_uri || 'postmessage');
      params.set('grant_type', 'authorization_code');
    } else if (url.pathname.endsWith('/refresh')) {
      params.set('refresh_token', body.refresh_token || '');
      params.set('grant_type', 'refresh_token');
    } else {
      return new Response(JSON.stringify({ error: 'Unknown route' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const googleResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const text = await googleResp.text();
    return new Response(text, {
      status: googleResp.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  },
};
