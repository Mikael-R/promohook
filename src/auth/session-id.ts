/** The sign-in id carried on the access token, or null when this token has none. */
export function sessionId(session: unknown): string | null {
  if (!session || typeof session !== 'object' || !('sid' in session)) return null;
  const sid = session.sid;
  return typeof sid === 'string' && sid.length > 0 && sid.length <= 64 ? sid : null;
}
