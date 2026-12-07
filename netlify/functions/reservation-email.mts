import type { FormSubmittedEvent } from '@netlify/functions';
import nodemailer from 'nodemailer';

function cleanField(value: string | undefined, limit: number) {
  return typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim().slice(0, limit) : '';
}

export default {
  async formSubmitted({ data }: FormSubmittedEvent) {
    if (data['reservation-source'] !== 'marche-noel-sables') return;

    const reference = data.reference;
    const name = cleanField(data.name, 100);
    const email = cleanField(data.email, 254);
    const cookies = [1, 2, 3, 4].map(number => cleanField(data[`sable-${number}`], 300));

    if (typeof reference !== 'string' || !/^NOEL-[A-F0-9]{10}$/.test(reference) ||
        !name || !/^[^\s@]+@[^\s@]+$/.test(email) || cookies.some(cookie => !cookie)) return;

    const configured = process.env.GMAIL_SMTP_CREDENTIALS?.trim().match(/^([^\s:@]+@gmail\.com):(.+)$/i);
    const mailbox = configured?.[1];
    const password = configured?.[2].replace(/\s+/g, '');
    if (!mailbox || !password || !/^[a-z0-9]{16}$/i.test(password)) {
      throw new Error('Identifiants Gmail manquants ou mal configurés.');
    }

    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: mailbox, pass: password },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    try {
      await transport.sendMail({
        from: { name: 'Marché de Noël', address: mailbox },
        to: mailbox,
        subject: `Nouvelle réservation de sablés · ${reference}`,
        text: [
          `Référence : ${reference}`,
          `Nom pour le retrait : ${name}`,
          `E-mail du client : ${email}`,
          '',
          ...cookies.map((cookie, index) => `${index + 1}. ${cookie}`),
          '',
          'Montant à régler au stand : 6 €',
        ].join('\n'),
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'EAUTH') {
        throw new Error('Gmail a refusé le mot de passe d’application.');
      }
      throw new Error('La notification de réservation n’a pas pu être envoyée par Gmail.');
    }
  },
};
