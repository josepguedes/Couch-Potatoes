import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import { accessEmail, type AccessAction } from './_lib/emails.js';
import { errorResponse, json } from './_lib/http.js';

type Target = { id: string; email: string; display_name: string; preferred_language: string };

const ACTIONS: AccessAction[] = ['accept', 'reject', 'ban', 'contact'];

/**
 * Accept, reject or ban someone, then tell them by email; `contact` only sends the email saying
 * the owner wrote to them in the chat. It acts with the caller's own login, so
 * the database decides who may do this; no server key with full access is needed.
 */
export async function POST(request: Request): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return errorResponse(500, 'Supabase is not configured');

  const authorization = request.headers.get('authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return errorResponse(401, 'Sign in first');

  const input = (await request.json().catch(() => null)) as {
    action?: AccessAction;
    userId?: string;
  } | null;
  const action = input?.action;
  if (!action || !ACTIONS.includes(action) || !input.userId) {
    return errorResponse(400, 'Bad request');
  }

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // This call also refuses anyone who isn't an admin.
  const list = await supabase.rpc('admin_list_users');
  if (list.error) return errorResponse(403, list.error.message);
  const target = (list.data as Target[]).find((u) => u.id === input.userId);
  if (!target) return errorResponse(404, 'User not found');

  if (action === 'contact') {
    // Only to someone who really has a chat waiting for them.
    const chat = await supabase
      .from('access_messages')
      .select('id')
      .eq('user_id', target.id)
      .eq('from_admin', true)
      .limit(1);
    if (chat.error) return errorResponse(400, chat.error.message);
    if (!chat.data.length) return errorResponse(400, 'No message to announce');
    return answer(await send(action, target));
  }

  const { error } =
    action === 'accept'
      ? await supabase.rpc('admin_set_role', { target: target.id, new_role: 'member' })
      : action === 'reject'
        ? await supabase.rpc('admin_reject_access', { target: target.id })
        : await supabase.rpc('admin_ban_user', { target: target.id });
  if (error) return errorResponse(400, error.message);

  return answer(await send(action, target));
}

const answer = (emailed: boolean) =>
  json({ emailed }, { headers: { 'Cache-Control': 'no-store' } });

/** The decision already stands: a failed email is reported, never undone. */
async function send(action: AccessAction, target: Target): Promise<boolean> {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return false;
  try {
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
    });
    const mail = accessEmail(
      action,
      { name: target.display_name, lang: target.preferred_language },
      process.env.SITE_URL || 'https://couch-potatoes.vercel.app',
    );
    await transport.sendMail({
      from: { name: 'Couch Potatoes', address: user },
      to: target.email,
      replyTo: 'couchpotatoes.app.support@gmail.com',
      ...mail,
    });
    return true;
  } catch (err) {
    console.error('[notify] email failed', err);
    return false;
  }
}
