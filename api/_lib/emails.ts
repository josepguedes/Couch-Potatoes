/** The emails about someone's access. Supabase only sends the sign-in ones, so these are ours. */

export type AccessAction = 'accept' | 'reject' | 'ban' | 'contact';

const ICON =
  'https://raw.githubusercontent.com/josepguedes/Couch-Potatoes/main/desktop/assets/icon.png';

const COPY = {
  en: {
    accept: {
      subject: 'Couch Potatoes: you’re in 🍿',
      title: 'You’re in, {name}! 🎉',
      body: 'Your request was accepted: there’s a seat on the couch for you. Download the app, sign in with this email and press play.',
      button: 'Download the app',
      note: 'The app is for Mac and Windows. You sign in with the same account you already have.',
    },
    reject: {
      subject: 'Couch Potatoes: about your request',
      title: 'Hi, {name} 🛋️',
      body: 'Your request for access was not accepted this time. Your account stays open, but downloads are off.',
      button: 'Contact support',
      note: 'If you think this is a mistake, write to us from the Support page.',
    },
    ban: {
      subject: 'Couch Potatoes: your account was removed',
      title: 'Your account was removed 🚫',
      body: '{name}, you were banned from Couch Potatoes. You no longer have access to the app or the website account.',
      button: '',
      note: 'Your account, list and watch history have been deleted.',
    },
    contact: {
      subject: 'Couch Potatoes: the owner is trying to reach you 💬',
      title: 'Hi, {name} 👋',
      body: 'The owner is trying to get in touch with you. Sign in and answer in the Chat.',
      button: 'Open the chat',
      note: 'Sign in with the same account you already have.',
    },
    fallback: 'Button not working? Copy this link:',
  },
  pt: {
    accept: {
      subject: 'Couch Potatoes: já estás dentro 🍿',
      title: 'Estás dentro, {name}! 🎉',
      body: 'O teu pedido foi aceite: já tens lugar no sofá. Descarrega a app, entra com este email e carrega no play.',
      button: 'Descarregar a app',
      note: 'A app é para Mac e Windows. Entras com a mesma conta que já tens.',
    },
    reject: {
      subject: 'Couch Potatoes: sobre o teu pedido',
      title: 'Olá, {name} 🛋️',
      body: 'O teu pedido de acesso não foi aceite desta vez. A tua conta continua aberta, mas os downloads ficam desligados.',
      button: 'Falar com o suporte',
      note: 'Se achas que é engano, escreve-nos na página de Suporte.',
    },
    ban: {
      subject: 'Couch Potatoes: a tua conta foi removida',
      title: 'A tua conta foi removida 🚫',
      body: '{name}, foste banido da Couch Potatoes. Deixas de ter acesso à app e à conta no site.',
      button: '',
      note: 'A tua conta, a lista e o histórico foram apagados.',
    },
    contact: {
      subject: 'Couch Potatoes: o dono está a tentar entrar em contacto contigo 💬',
      title: 'Olá, {name} 👋',
      body: 'O dono está a tentar entrar em contacto contigo. Entra na tua conta e responde no Chat.',
      button: 'Abrir o chat',
      note: 'Entra com a mesma conta que já tens.',
    },
    fallback: 'O botão não funciona? Copia este link:',
  },
} as const;

const PATHS: Record<AccessAction, string> = {
  accept: '/download',
  reject: '/support',
  ban: '',
  contact: '/chat',
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function accessEmail(
  action: AccessAction,
  to: { name: string; lang: string },
  siteUrl: string,
): { subject: string; html: string; text: string } {
  const copy = COPY[to.lang === 'pt' ? 'pt' : 'en'];
  const { subject, title, body, button, note } = copy[action];
  const fill = (line: string) => line.replace('{name}', () => to.name);
  const link = button ? `${siteUrl}${PATHS[action]}` : '';
  const href = escapeHtml(link);
  const cta = link
    ? `<a href="${href}" style="display:inline-block;background:#f4b544;color:#0b0d12;font-size:16px;font-weight:700;text-decoration:none;padding:16px 40px;border-radius:999px;">${button}</a>`
    : '';
  const fallback = link
    ? `<p style="margin:12px 0 0;font-size:12px;line-height:1.6;color:#8a90a2;word-break:break-all;">${copy.fallback}<br><a href="${href}" style="color:#f4b544;">${href}</a></p>`
    : '';
  // Same card as the confirmation email Supabase sends (supabase/templates).
  const html = `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#0b0d12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0b0d12" style="background:#0b0d12;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#151923;border:1px solid #262b38;border-radius:24px;">
        <tr><td align="center" style="padding:36px 32px 0;">
          <img src="${ICON}" width="96" height="96" alt="Couch Potatoes" style="display:block;border:0;">
          <p style="margin:12px 0 24px;color:#f4b544;font-size:13px;font-weight:700;letter-spacing:3px;">COUCH POTATOES</p>
        </td></tr>
        <tr><td align="center" style="padding:0 32px 36px;">
          <h1 style="margin:0 0 12px;font-size:26px;line-height:1.3;color:${action === 'ban' ? '#f87171' : '#ffffff'};">${escapeHtml(fill(title))}</h1>
          <p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:#b7bccb;">${escapeHtml(fill(body))}</p>
          ${cta}
          <p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #262b38;font-size:13px;line-height:1.6;color:#8a90a2;">${note}</p>
          ${fallback}
        </td></tr>
      </table>
      <p style="margin:20px 0 0;font-size:12px;color:#5d6375;">Couch Potatoes · Beta</p>
    </td></tr>
  </table>
</body>
</html>`;
  const text = [fill(title), fill(body), link, note].filter(Boolean).join('\n\n');
  return { subject, html, text };
}
