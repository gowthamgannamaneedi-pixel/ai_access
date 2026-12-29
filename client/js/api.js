export class ApiError extends Error {
  constructor(message, fields) {
    super(message);
    Object.assign(this, fields);
  }
}
const unreachable = () => new ApiError('The server cannot be reached.', { offline: true, code: 'OFFLINE' });

export async function api(method, path, body) {
  let res;
  let data;
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: 'same-origin', signal: AbortSignal.timeout(15_000),
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    data = await res.json().catch(() => null);
  } catch {
    throw unreachable();
  }
  if ([502, 503, 504].includes(res.status)) throw unreachable();
  if (!res.ok) {
    if (res.status === 401 && data?.code === 'SIGNED_OUT') window.dispatchEvent(new Event('qb:signed-out'));
    throw new ApiError(data?.message || `Error ${res.status}`, { ...data, status: res.status });
  }
  if (!data) throw unreachable();
  return data;
}
