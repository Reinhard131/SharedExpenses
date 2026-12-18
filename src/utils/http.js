export function json(res, status, payload) {
  res.status(status).json(payload);
}

export function isUuid(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function parsePositiveInt(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

export function getIdempotencyKey(req) {
  const raw = req.headers['idempotency-key'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length >= 8 && trimmed.length <= 128 ? trimmed : null;
}

export async function writeAuditLog(client, { actorMemberId, action, entityType, entityId = null, oldValues = null, newValues = null, req = null }) {
  const ip = req ? (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || null : null;
  await client.query(
    `INSERT INTO audit_logs (actor_member_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::inet)`,
    [
      actorMemberId || null,
      action,
      entityType,
      entityId,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      ip
    ]
  );
}