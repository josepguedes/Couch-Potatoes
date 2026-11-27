/** A rough 0–4 score for the strength meter: it guides the viewer, it doesn't enforce anything. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  let points = 0;
  if (password.length >= 8) points++;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password)) points++;
  if (/[^A-Za-z0-9]/.test(password)) points++;
  // Very common patterns never count as strong.
  if (/^(.)\1+$/.test(password) || /^(1234|password|qwert|abcd)/i.test(password))
    points = Math.min(points, 1);
  return Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;
}
