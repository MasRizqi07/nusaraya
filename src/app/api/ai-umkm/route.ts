import { NextResponse } from 'next/server';
import { authorize, failure } from '@/lib/access';
import {
  asOptionalBool,
  asOptionalInt,
  asOptionalString,
  handleRouteError,
  isPlainObject,
  privateJson,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const actor = await authorize('seller');
  if (actor instanceof NextResponse) return actor;
  const body = await req.json().catch(() => null);
  if (!isPlainObject(body)) return failure('Isi permintaan tidak valid.');

  try {
    const keywords = asOptionalString(body.keywords, 'Kata kunci produk', {
      max: 160,
      fallback: 'Kopi Arabika Sangrai Kayu Bakar',
    });
    const origin = asOptionalString(body.origin, 'Daerah asal', {
      max: 120,
      fallback: 'Kab. Aceh Tengah, Aceh',
    });
    const culturalTag = asOptionalString(body.cultural_tag, 'Kategori budaya', {
      max: 60,
      fallback: 'Rempah_Bumi',
    });
    const basePrice = asOptionalInt(body.base_price, 'Harga dasar', 65000, {
      min: 1000,
      max: 100_000_000,
    });
    const isPreorder = asOptionalBool(body.is_preorder, 'Mode pre-order', false);

    const tagNarratives: Record<
      string,
      { prefix: string; certHint: string; variants: string[] }
    > = {
      Rempah_Bumi: {
        prefix: 'Panen Pilihan',
        certHint: `Komoditas murni petani ${origin}, melewati sortasi ketat tanpa campuran`,
        variants: ['Kemasan Standar 250gr', 'Kemasan Keluarga 500gr', 'Paket Kedai 1 Kg'],
      },
      Kriya_Tenun: {
        prefix: 'Karya Tangan Otentik',
        certHint: `Buatan tangan pengrajin asli ${origin} dengan teknik tradisional`,
        variants: ['Motif Klasik Nusantara', 'Motif Pesisir Modern', 'Edisi Kolektor Box'],
      },
      Oleh_Oleh: {
        prefix: 'Resep Warisan Asli',
        certHint: `Diproduksi segar tanpa pengawet buatan oleh pelaku UMKM ${origin}`,
        variants: ['Rasa Original Khas', 'Varian Pedas Rempah', 'Kemasan Vakum Oleh-Oleh'],
      },
      Kuliner_Segar: {
        prefix: 'Panen Segar Kebun',
        certHint: `Dipetik matang alami dari sentra ${origin} dengan kemasan pangan aman`,
        variants: ['Box Segar 500gr', 'Box Segar 1 Kg'],
      },
      Hasil_Laut: {
        prefix: 'Tangkapan Segar Pesisir',
        certHint: `Hasil nelayan lokal ${origin} dengan kemasan vakum kedap udara`,
        variants: ['Kemasan Vakum Original', 'Kemasan Vakum + Sambal Khas'],
      },
      Grosir_Warung: {
        prefix: 'Paket Hemat Distribusi',
        certHint: `Suplai langsung BUMDes dan koperasi ${origin} untuk kebutuhan warung`,
        variants: ['Satuan Ecer', 'Paket Usaha Warung'],
      },
      Herbal_Jamu: {
        prefix: 'Murni Alam Nusantara',
        certHint: `Bahan alami dari ${origin} tanpa pemanis atau pewarna sintetis`,
        variants: ['Botol Segel 250ml', 'Kemasan Ekonomis'],
      },
    };

    const meta = tagNarratives[culturalTag] || tagNarratives.Rempah_Bumi;
    const cleanWords = keywords
      .split(/\s+/)
      .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    const generatedTitle = `${isPreorder ? '[PO Panen/Produksi] ' : ''}${cleanWords} Asli ${origin.split(',')[0]} (${meta.prefix})`;

    const generatedDescription = [
      `Hadir langsung dari produsen dan pelaku UMKM lokal di ${origin}: ${cleanWords}.`,
      ``,
      `Rincian produk:`,
      `- Keaslian daerah: ${meta.certHint}.`,
      `- Distribusi langsung: pembelian mendukung langsung petani dan pengrajin desa.`,
      `- Pilihan logistik: mendukung kurir lokal 1 kabupaten, konsolidasi Hub BUMDes kecamatan, hingga kargo berat.`,
      isPreorder
        ? `- Sistem pre-order: disiapkan sesuai jadwal panen atau produksi agar diterima segar.`
        : `- Stok tersinkronisasi: siap kirim untuk kebutuhan eceran maupun kulakan grosir warung.`,
    ].join('\n');

    const generatedStory = `Diproduksi mandiri oleh kelompok UMKM di ${origin} untuk menjaga cita rasa dan kearifan lokal Nusantara sekaligus membuka lapangan kerja di daerah.`;

    const suggestedTiers = [
      {
        minQty: 5,
        price: Math.max(500, Math.round((basePrice * 0.9) / 500) * 500),
        label: 'Grosir Warung / Reseller (5+)',
      },
      {
        minQty: 15,
        price: Math.max(500, Math.round((basePrice * 0.82) / 500) * 500),
        label: 'Grosir Agen Kecamatan (15+)',
      },
      {
        minQty: 40,
        price: Math.max(500, Math.round((basePrice * 0.74) / 500) * 500),
        label: 'Partai Besar / Pengepul (40+)',
      },
    ];

    return privateJson({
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
  } catch (err) {
    return handleRouteError(err, 'Gagal menyusun draf deskripsi produk.', 'ai_umkm_failed');
  }
}
