import { failure, validBody } from '@/lib/access';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!validBody(body)) return failure('Isi permintaan tidak valid.');
  const keywords = (body.keywords || 'Kopi Arabika Sangrai Kayu Bakar').trim();
  const origin = (body.origin || 'Kab. Aceh Tengah, Aceh').trim();
  const culturalTag = body.cultural_tag || 'Rempah_Bumi';
  const basePrice = Math.max(10000, Number(body.base_price || 65000));
  const isPreorder = Boolean(body.is_preorder);

  const tagNarratives: Record<string, { prefix: string; certHint: string; variants: string[] }> = {
    Rempah_Bumi: {
      prefix: 'Panen Pilihan',
      certHint: `100% Komoditas Murni Petani ${origin} — Bebas Campuran & Sortasi Ketat`,
      variants: ['Kemasan Standar 250gr', 'Kemasan Keluarga 500gr', 'Paket Kedai 1 Kg'],
    },
    Kriya_Tenun: {
      prefix: 'Karya Tangan Otentik',
      certHint: `Buatan Tangan Pengrajin Asli ${origin} (Handmade Tradisional, Bukan Pabrikan Massal)`,
      variants: ['Motif Klasik Nusantara', 'Motif Pesisir Modern', 'Edisi Kolektor Box'],
    },
    Oleh_Oleh: {
      prefix: 'Resep Warisan Asli',
      certHint: `Diproduksi Segar Tanpa Pengawet Buatan — Higienis & Terdaftar UMKM ${origin}`,
      variants: ['Rasa Original Khas', 'Varian Pedas Rempah', 'Kemasan Vakum Oleh-Oleh'],
    },
    Kuliner_Segar: {
      prefix: 'Panen Segar Kebun',
      certHint: `Dipetik Matang Alami dari Kebun/Sentra ${origin} dengan Kemasan Food-Grade`,
      variants: ['Box Segar 500gr', 'Box Segar 1 Kg'],
    },
    Hasil_Laut: {
      prefix: 'Tangkapan Segar Pesisir',
      certHint: `Hasil Nelayan Lokal ${origin} — Vakum Kedap Udara Standar Kelayakan Pangan`,
      variants: ['Kemasan Vakum Original', 'Kemasan Vakum + Sambal Khas'],
    },
    Grosir_Warung: {
      prefix: 'Paket Hemat Distribusi',
      certHint: `Suplai Langsung BUMDes & Koperasi ${origin} — Harga Bersahabat untuk Warung`,
      variants: ['Satuan Ecer', 'Paket Usaha Warung'],
    },
    Herbal_Jamu: {
      prefix: 'Murni Alam Nusantara',
      certHint: `100% Bahan Alami Berkhasiat dari ${origin} — Tanpa Pemanis/Pewarna Sintetis`,
      variants: ['Botol Segel 250ml', 'Kemasan Ekonomis'],
    },
  };

  const meta = tagNarratives[culturalTag] || tagNarratives.Rempah_Bumi;
  const cleanWords = keywords
    .split(/\s+/)
    .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const generatedTitle = `${isPreorder ? '[PO Panen/Produksi] ' : ''}${cleanWords} Asli ${origin.split(',')[0]} — ${meta.prefix} Kualitas Unggulan`;

  const generatedDescription = [
    `Nikmati keaslian ${cleanWords} yang dihadirkan langsung dari tangan produsen dan pelaku UMKM lokal di ${origin}.`,
    ``,
    `Keunggulan Produk Kami:`,
    `• Kualitas Otentik Daerah: ${meta.certHint}.`,
    `• Tanpa Rantai Tengkulak Panjang: Setiap pembelian langsung mendukung ekonomi keluarga petani/pengrajin desa.`,
    `• Pengemasan Aman Lintas Pulau: Mendukung pengiriman Ojek Desa (1 Kabupaten), Titik Kumpul Hub BUMDes (Hemat Ongkir 40%), hingga Ekspedisi Kargo.`,
    isPreorder
      ? `• Sistem Pre-Order Segar: Produk disiapkan khusus sesuai batch panen/produksi agar diterima dalam kondisi paling prima.`
      : `• Stok Tersinkronisasi Real-Time: Siap kirim cepat untuk pesanan eceran maupun kulakan grosir warung.`,
  ].join('\n');

  const generatedStory = `Diproduksi secara mandiri oleh kelompok UMKM di ${origin} untuk melestarikan cita rasa dan kearifan lokal Nusantara sekaligus membuka lapangan kerja di desa.`;

  const suggestedTiers = [
    {
      minQty: 5,
      price: Math.round((basePrice * 0.9) / 500) * 500,
      label: 'Grosir Warung / Reseller (5+)',
    },
    {
      minQty: 15,
      price: Math.round((basePrice * 0.82) / 500) * 500,
      label: 'Grosir Agen Kecamatan (15+)',
    },
    {
      minQty: 40,
      price: Math.round((basePrice * 0.74) / 500) * 500,
      label: 'Partai Besar / Pengepul (40+)',
    },
  ];

  return NextResponse.json({
    ok: true,
    generated: {
      title: generatedTitle,
      description: generatedDescription,
      story_origin: generatedStory,
      authenticity_claim: meta.certHint,
      variants: meta.variants,
      wholesale_tiers: suggestedTiers,
      recommended_original_price: Math.round((basePrice * 1.25) / 500) * 500,
    },
  });
}
