export async function onRequestGet({ data }) {
  return new Response(JSON.stringify({ ok: true, user: data.user || null }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
