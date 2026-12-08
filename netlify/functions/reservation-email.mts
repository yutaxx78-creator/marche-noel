import type { FormSubmittedEvent } from '@netlify/functions';
import nodemailer from 'nodemailer';

const reservationMailbox = 'matheo42420@gmail.com';
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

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
        !name || !emailPattern.test(email) || cookies.some(cookie => !cookie)) return;

    const password = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
    if (!password || !/^[a-z0-9]{16}$/i.test(password)) {
      throw new Error('Mot de passe d’application Gmail manquant ou au mauvais format.');
    }

    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: reservationMailbox, pass: password },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const delivery = await transport.sendMail({
      from: { name: 'Marché de Noël', address: reservationMailbox },
      to: reservationMailbox,
      replyTo: { name, address: email },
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
    }).catch((error: unknown) => {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      if (code === 'EAUTH') {
        throw new Error('Gmail a refusé le mot de passe d’application.');
      }
      if (code === 'EENVELOPE') {
        throw new Error('Le serveur SMTP a refusé le destinataire de la réservation.');
      }
      throw new Error('La notification de réservation n’a pas pu être envoyée par Gmail.');
    });

    if (!delivery.accepted.some(address => address.toLowerCase() === reservationMailbox)) {
      throw new Error('Le serveur SMTP n’a pas accepté le destinataire de la réservation.');
    }
    console.info('Notification de réservation acceptée par Gmail.');
  },
};
