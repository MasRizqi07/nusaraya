import { formatRupiah } from './format';

export function normalizeWaPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '6281200001234';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function buildWaMeUrl(phone: string, message: string): string {
  return `https://wa.me/${normalizeWaPhone(phone)}?text=${encodeURIComponent(message)}`;
}

export function formatOrderWhatsAppMessage(params: {
  orderCode: string;
  storeName: string;
  buyerName: string;
  buyerAddress: string;
  itemsSummary: string;
  courierName: string;
  paymentMethod: string;
  paymentStatus: string;
  grandTotal: number;
}): string {
  return [
    `*[NUSARAYA - PESANAN BARU MASUK]* 🛍️🇮🇩`,
    `Halo *${params.storeName}*, ada pesanan baru dari pembeli!`,
    ``,
    `• *Kode Pesanan:* ${params.orderCode}`,
    `• *Pembeli:* ${params.buyerName}`,
    `• *Produk:* ${params.itemsSummary}`,
    `• *Pengiriman:* ${params.courierName}`,
    `• *Alamat Tujuan:* ${params.buyerAddress}`,
    `• *Pembayaran:* ${params.paymentMethod} (${params.paymentStatus})`,
    `• *Total Nilai:* *${formatRupiah(params.grandTotal)}*`,
    ``,
    `Mohon segera kemas & konfirmasi di Seller Center NusaRaya ya. Terima kasih telah memajukan UMKM Daerah! 🙏`,
  ].join('\n');
}

export async function dispatchWhatsAppNotification(
  db: any,
  params: {
    storeId?: number | null;
    orderCode?: string | null;
    recipientPhone: string;
    recipientName: string;
    eventType: string;
    message: string;
  }
) {
  const cleanPhone = normalizeWaPhone(params.recipientPhone);
  const waUrl = buildWaMeUrl(cleanPhone, params.message);
  let deliveryChannel = 'OUTBOX_READY_WAME';

  const webhookUrl = process.env.WHATSAPP_API_URL;
  const webhookToken = process.env.WHATSAPP_API_TOKEN;
  if (webhookUrl && webhookToken) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${webhookToken}`,
        },
        body: JSON.stringify({
          to: cleanPhone,
          message: params.message,
        }),
      });
      deliveryChannel = res.ok ? 'WEBHOOK_SENT' : 'OUTBOX_FALLBACK';
    } catch {
      deliveryChannel = 'OUTBOX_FALLBACK';
    }
  }

  db.prepare(
    `INSERT INTO whatsapp_logs (store_id, order_code, recipient_phone, recipient_name, event_type, message, wa_me_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.storeId ?? null,
    params.orderCode ?? null,
    cleanPhone,
    params.recipientName,
    params.eventType,
    params.message,
    waUrl,
    deliveryChannel
  );

  return { cleanPhone, waUrl, deliveryChannel };
}
