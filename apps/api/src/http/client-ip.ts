import { Request } from 'express';

/**
 * Behind a load balancer every request comes from the balancer's address, and the visitor's is in
 * X-Forwarded-For. That header can be faked by the client, so Express only reads it for as many
 * proxy hops as TRUST_PROXY says (e.g. 1 on Render). Default: no proxy, use the socket address.
 */
export function trustProxyFromEnv(value = process.env.TRUST_PROXY): number | boolean {
  if (!value) return false;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0) throw new Error(`TRUST_PROXY must be a number of proxy hops, got "${value}"`);
  return hops;
}

export function clientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}
