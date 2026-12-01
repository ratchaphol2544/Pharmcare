// ตรวจตัวตนทุก request ที่เข้า /api/* ด้วย Cloudflare Access JWT (RS256)
// ถ้ายังไม่ตั้งค่า TEAM_DOMAIN / POLICY_AUD จะปฏิเสธ (503) เพื่อไม่ให้ข้อมูลผู้ป่วยเปิดสาธารณะ
// ALLOW_ANON=1 ใช้ทดสอบเท่านั้น (ห้ามเปิดใน production)

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

let jwksCache = { at: 0, url: '', keys: [] };

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64urlToJson = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function getKeys(teamDomain) {
  const url = `${teamDomain}/cdn-cgi/access/certs`;
  if (jwksCache.url === url && Date.now() - jwksCache.at < 10 * 60 * 1000) return jwksCache.keys;
  const res = await fetch(url);
  if (!res.ok) throw new Error('jwks_fetch_failed');
  const body = await res.json();
  jwksCache = { at: Date.now(), url, keys: body.keys || [] };
  return jwksCache.keys;
}

export async function verifyAccessJwt(token, env) {
  const team = String(env.TEAM_DOMAIN).replace(/\/+$/, '');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('malformed');
  const header = b64urlToJson(parts[0]);
  const payload = b64urlToJson(parts[1]);
  if (header.alg !== 'RS256') throw new Error('bad_alg');

  let keys = await getKeys(team);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) { // key อาจหมุนเวียน → ดึงใหม่ 1 ครั้ง
    jwksCache.at = 0;
    keys = await getKeys(team);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error('unknown_kid');

  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error('bad_signature');

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < now) throw new Error('expired');
  if (typeof payload.nbf === 'number' && payload.nbf > now + 60) throw new Error('not_yet_valid');
  if (String(payload.iss || '').replace(/\/+$/, '') !== team) throw new Error('bad_issuer');
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.POLICY_AUD)) throw new Error('bad_audience');
  return payload;
}

export async function onRequest(context) {
  const { request, env, next, data } = context;

  if (env.ALLOW_ANON === '1') {
    data.user = 'anonymous (ALLOW_ANON)';
    return next();
  }
  if (!env.TEAM_DOMAIN || !env.POLICY_AUD) {
    return json({ error: 'not_configured', message: 'ยังไม่ได้ตั้งค่า TEAM_DOMAIN / POLICY_AUD (Cloudflare Access)' }, 503);
  }
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return json({ error: 'unauthorized' }, 401);
  try {
    const payload = await verifyAccessJwt(token, env);
    data.user = payload.email || payload.common_name || payload.sub || 'unknown';
  } catch (e) {
    return json({ error: 'forbidden' }, 403);
  }
  return next();
}
