const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

// รายการเคสทั้งหมด (รวม tombstone ที่ถูกลบ เพื่อให้อุปกรณ์อื่นรู้ว่าลบแล้ว)
export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare('SELECT data FROM cases ORDER BY updated_at DESC').all();
  const cases = [];
  for (const r of results || []) {
    try { cases.push(JSON.parse(r.data)); } catch (e) { /* ข้ามแถวที่เสีย */ }
  }
  return json({ cases });
}
