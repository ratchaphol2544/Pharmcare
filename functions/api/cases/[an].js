const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const MAX_BYTES = 300000;
const validAn = (s) => typeof s === 'string' && s.length >= 1 && s.length <= 64 && !/[\u0000-\u001f<>"'`]/.test(s);

// upsert แบบ last-write-wins ตาม updatedAt
// การลบ = ส่ง { an, deleted:true, updatedAt } (tombstone ไม่เก็บข้อมูลผู้ป่วย)
export async function onRequestPut({ request, env, params, data }) {
  const an = decodeURIComponent(params.an || '');
  if (!validAn(an)) return json({ error: 'bad_an' }, 400);

  const text = await request.text();
  if (text.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
  let rec;
  try { rec = JSON.parse(text); } catch (e) { return json({ error: 'bad_json' }, 400); }
  if (!rec || typeof rec !== 'object' || rec.an !== an) return json({ error: 'an_mismatch' }, 400);
  const updatedAt = Number(rec.updatedAt);
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return json({ error: 'bad_updatedAt' }, 400);

  const existing = await env.DB.prepare('SELECT updated_at, data FROM cases WHERE an = ?').bind(an).first();
  if (existing && existing.updated_at > updatedAt) {
    let server = null;
    try { server = JSON.parse(existing.data); } catch (e) { /* ignore */ }
    return json({ conflict: true, server }, 409);
  }

  let stored, bed = null, status = 'active';
  if (rec.deleted) {
    stored = { an, deleted: true, updatedAt, updatedBy: data.user || null };
    status = 'deleted';
  } else {
    rec.updatedBy = data.user || null;
    stored = rec;
    bed = rec.bed ? String(rec.bed).slice(0, 64) : null;
    status = rec.status === 'stopped' ? 'stopped' : 'active';
  }

  await env.DB.prepare(
    `INSERT INTO cases (an, bed, status, updated_at, updated_by, data) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(an) DO UPDATE SET bed = excluded.bed, status = excluded.status,
       updated_at = excluded.updated_at, updated_by = excluded.updated_by, data = excluded.data`
  ).bind(an, bed, status, updatedAt, data.user || null, JSON.stringify(stored)).run();

  return json({ ok: true });
}

export async function onRequestGet({ env, params }) {
  const an = decodeURIComponent(params.an || '');
  if (!validAn(an)) return json({ error: 'bad_an' }, 400);
  const row = await env.DB.prepare('SELECT data FROM cases WHERE an = ?').bind(an).first();
  if (!row) return json({ error: 'not_found' }, 404);
  return json(JSON.parse(row.data));
}
