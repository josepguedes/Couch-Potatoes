/** The emails about someone's access. Supabase only sends the sign-in ones, so these are ours. */

export type AccessAction = 'accept' | 'reject' | 'ban';

const ICON =
  'https://raw.githubusercontent.com/josepguedes/Couch-Potatoes/main/desktop/assets/icon.png';

const COPY = {
  en: {
    hi: 'Hi, {name}!',
    accept: {
      subject: 'Couch Potatoes: you’re in 🍿',
      body: 'Your request was accepted. You can now download the app and sign in.',
      button: 'Download the app',
    },
    reject: {
      subject: 'Couch Potatoes: about your request',
      body: 'Your request for access was not accepted. Your account stays open, but downloads are off. If you think this is a mistake, use the Support page.',
      button: 'Open Support',
    },
    ban: {
      subject: 'Couch Potatoes: your account was removed',
      body: 'You were banned from Couch Potatoes. Your account and its data have been deleted.',
      button: '',
    },
  },
  pt: {
    hi: 'Olá, {name}!',
    accept: {
      subject: 'Couch Potatoes: já estás dentro 🍿',
      body: 'O teu pedido foi aceite. Já podes descarregar a app e entrar.',
      button: 'Descarregar a app',
    },
    reject: {
      subject: 'Couch Potatoes: sobre o teu pedido',
      body: 'O teu pedido de acesso não foi aceite. A conta continua aberta, mas os downloads ficam desligados. Se achas que é engano, usa a página de Suporte.',
      button: 'Abrir o Suporte',
    },
    ban: {
      subject: 'Couch Potatoes: a tua conta foi removida',
      body: 'Foste banido da Couch Potatoes. A tua conta e os dados dela foram apagados.',
      button: '',
    },
  },
} as const;

const PATHS: Record<AccessAction, string> = { accept: '/download', reject: '/support', ban: '' };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function accessEmail(
  action: AccessAction,
  to: { name: string; lang: string },
  siteUrl: string,
): { subject: string; html: string; text: string } {
  const copy = COPY[to.lang === 'pt' ? 'pt' : 'en'];
  const { subject, body, button } = copy[action];
  const hi = copy.hi.replace('{name}', () => to.name);
  const link = button ? `${siteUrl}${PATHS[action]}` : '';
  const cta = link
    ? `<a href="${escapeHtml(link)}" style="display:inline-block;background:#f4b544;color:#0b0d12;font-size:16px;font-weight:700;text-decoration:none;padding:16px 40px;border-radius:999px;">${button}</a>`
    : '';
  const html = `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#0b0d12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0b0d12">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#151923;border:1px solid #262b38;border-radius:24px;">
        <tr><td align="center" style="padding:36px 32px;">
          <img src="${ICON}" width="96" height="96" alt="Couch Potatoes" style="display:block;border:0;">
          <h1 style="margin:24px 0 12px;font-size:26px;line-height:1.3;color:#ffffff;">${escapeHtml(hi)}</h1>
          <p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:#b7bccb;">${body}</p>
          ${cta}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text: [hi, body, link].filter(Boolean).join('\n\n') };
}
