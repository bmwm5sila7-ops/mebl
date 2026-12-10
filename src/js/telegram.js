import { FINISH_OPTIONS, formatPriceUZS } from './catalog.js';

const TELEGRAM_BOT_TOKEN = '9184870593:AAE3-nYNS9e3cO0a3ep9Uia3Ctuq_tf3Zg4';
const TELEGRAM_CHANNEL_ID = '-1005792791741';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildOrderMessage(order) {
  const itemLines = order.items
    .map((item, index) => {
      const finishLabel = FINISH_OPTIONS[item.finishId]?.label || item.finishId;
      const lineTotal = formatPriceUZS(item.price * item.qty);
      return `${index + 1}. <b>${escapeHtml(item.name)}</b>\n   • Rang: ${escapeHtml(finishLabel)}\n   • Soni: ${item.qty} dona × ${formatPriceUZS(item.price)} = <b>${lineTotal}</b>`;
    })
    .join('\n\n');

  const noteLine = order.customerNote
    ? `\n📝 <b>Izoh:</b> ${escapeHtml(order.customerNote)}`
    : '';

  return [
    `🛋 <b>YANGI MEBEL BUYURTMASI · ${escapeHtml(order.orderId)}</b>`,
    ``,
    `👤 <b>Mijoz:</b> ${escapeHtml(order.customerName)}`,
    `📞 <b>Telefon:</b> ${escapeHtml(order.customerPhone)}`,
    `📍 <b>Manzil:</b> ${escapeHtml(order.customerAddress)}`,
    `💳 <b>To'lov turi:</b> ${escapeHtml(order.paymentMethod)}${noteLine}`,
    ``,
    `📦 <b>Buyurtma tarkibi:</b>`,
    itemLines,
    ``,
    `💰 <b>Jami summa:</b> <b>${formatPriceUZS(order.total)}</b>`,
    `🕒 <b>Vaqt:</b> ${escapeHtml(order.createdAtLabel)}`,
  ].join('\n');
}

export async function sendOrderToTelegramChannel(order) {
  const endpoint = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const text = buildOrderMessage(order);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: TELEGRAM_CHANNEL_ID,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    const reason =
      payload?.description || `HTTP ${response.status} xatoligi`;
    throw new Error(reason);
  }

  return {
    ok: true,
    messageId: payload.result?.message_id ?? null,
  };
}
