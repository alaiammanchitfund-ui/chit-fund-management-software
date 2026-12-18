import { reminder, type ReminderDue } from '../shared/reminders';

export function whatsappEnabled() {
  const env = process.env;
  return Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_TEMPLATE && /^\d+$/.test(env.WHATSAPP_PHONE_ID || ''));
}

export async function sendReminder(due: ReminderDue, tamil: boolean) {
  const { phone, values } = reminder(due, tamil);
  if (!whatsappEnabled() || !phone || due.balance_paise <= 0) throw Error('Invalid reminder');
  const result = await fetch('https://graph.facebook.com/v25.0/' + process.env.WHATSAPP_PHONE_ID + '/messages', {
    method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: phone, type: 'template',
      template: { name: process.env.WHATSAPP_TEMPLATE,
        language: { code: tamil ? 'ta' : process.env.WHATSAPP_ENGLISH_CODE || 'en' },
        components: [{ type: 'body', parameters: values.map(text => ({ type: 'text', text })) }] } }),
  });
  if (!result.ok || !(await result.json()).messages?.[0]?.id) throw Error('WhatsApp request failed');
}
