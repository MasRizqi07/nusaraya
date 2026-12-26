const ratingFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

export function formatRating(rating: number): string {
  return ratingFormat.format(rating);
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

export function formatCompact(num: number): string {
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace('.', ',') + ' jt';
  if (num >= 1_000) return (num / 1_000).toFixed(1).replace(',0', '').replace('.', ',') + ' rb';
  return String(num);
}

export interface IslandRegion {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  tagline: string;
  provinces: {
    name: string;
    kabupatens: string[];
  }[];
}

export const ISLAND_REGIONS: IslandRegion[] = [
  {
    id: 'Sumatera',
    label: 'Kepulauan Sumatera',
    shortLabel: 'Sumatera',
    emoji: '🏔️',
    tagline: 'Kopi Gayo, Songket Palembang, Rendang Minang & Rempah Andalas',
    provinces: [
      { name: 'Aceh', kabupatens: ['Kab. Aceh Tengah', 'Kota Banda Aceh', 'Kab. Bener Meriah'] },
      { name: 'Sumatera Barat', kabupatens: ['Kota Padang', 'Kota Bukittinggi', 'Kab. Tanah Datar'] },
      { name: 'Sumatera Utara', kabupatens: ['Kota Medan', 'Kab. Toba', 'Kab. Mandailing Natal'] },
      { name: 'Sumatera Selatan', kabupatens: ['Kota Palembang', 'Kab. Ogan Ilir'] },
      { name: 'Lampung', kabupatens: ['Kota Bandar Lampung', 'Kab. Lampung Barat'] },
    ],
  },
  {
    id: 'Jawa',
    label: 'Pulau Jawa',
    shortLabel: 'Jawa',
    emoji: '🏛️',
    tagline: 'Batik Tulis Pesisir, Beras Organik, Ukir Jepara & Kuliner Tradisi',
    provinces: [
      { name: 'DI Yogyakarta', kabupatens: ['Kab. Sleman', 'Kota Yogyakarta', 'Kab. Bantul', 'Kab. Kulon Progo'] },
      { name: 'Jawa Tengah', kabupatens: ['Kota Pekalongan', 'Kab. Jepara', 'Kab. Banyumas', 'Kota Surakarta'] },
      { name: 'Jawa Barat', kabupatens: ['Kab. Cianjur', 'Kota Bandung', 'Kab. Garut', 'Kota Cirebon'] },
      { name: 'Jawa Timur', kabupatens: ['Kota Surabaya', 'Kota Malang', 'Kab. Banyuwangi', 'Kab. Sidoarjo'] },
      { name: 'DKI Jakarta', kabupatens: ['Jakarta Selatan', 'Jakarta Pusat', 'Jakarta Barat'] },
    ],
  },
  {
    id: 'Bali_Nusa',
    label: 'Bali & Nusa Tenggara',
    shortLabel: 'Bali & Nusra',
    emoji: '🌺',
    tagline: 'Tenun Ikat Sumba, Madu Hutan Sumbawa, Perak Celuk & Kopi Kintamani',
    provinces: [
      { name: 'Bali', kabupatens: ['Kab. Gianyar', 'Kota Denpasar', 'Kab. Bangli'] },
      { name: 'Nusa Tenggara Barat', kabupatens: ['Kab. Sumbawa', 'Kota Mataram', 'Kab. Lombok Tengah'] },
      { name: 'Nusa Tenggara Timur', kabupatens: ['Kab. Sumba Timur', 'Kota Kupang', 'Kab. Manggarai'] },
    ],
  },
  {
    id: 'Kalimantan',
    label: 'Pulau Kalimantan',
    shortLabel: 'Kalimantan',
    emoji: '🌿',
    tagline: 'Anyaman Rotan Dayak, Sasirangan Banjar, Madu Kelulut & Lada Borneo',
    provinces: [
      { name: 'Kalimantan Selatan', kabupatens: ['Kota Banjarmasin', 'Kab. Banjar', 'Kota Banjarbaru'] },
      { name: 'Kalimantan Barat', kabupatens: ['Kota Pontianak', 'Kab. Kapuas Hulu'] },
      { name: 'Kalimantan Timur', kabupatens: ['Kota Samarinda', 'Kota Balikpapan'] },
    ],
  },
  {
    id: 'Sulawesi',
    label: 'Pulau Sulawesi',
    shortLabel: 'Sulawesi',
    emoji: '⛵',
    tagline: 'Kopi Toraja, Sutera Sengkang, Durian Parigi & Hasil Laut Makassar',
    provinces: [
      { name: 'Sulawesi Selatan', kabupatens: ['Kab. Toraja Utara', 'Kota Makassar', 'Kab. Wajo'] },
      { name: 'Sulawesi Tengah', kabupatens: ['Kab. Parigi Moutong', 'Kota Palu'] },
      { name: 'Sulawesi Utara', kabupatens: ['Kota Manado', 'Kota Bitung'] },
    ],
  },
  {
    id: 'Maluku_Papua',
    label: 'Maluku & Papua',
    shortLabel: 'Maluku & Papua',
    emoji: '🦜',
    tagline: 'Pala & Cengkeh Ternate, Cakalang Fufu, Noken, Sagu & Kopi Wamena',
    provinces: [
      { name: 'Maluku Utara', kabupatens: ['Kota Ternate', 'Kota Tidore Kepulauan'] },
      { name: 'Maluku', kabupatens: ['Kota Ambon', 'Kab. Maluku Tengah'] },
      { name: 'Papua', kabupatens: ['Kota Jayapura', 'Kab. Jayawijaya'] },
    ],
  },
];

export const CULTURAL_CATEGORIES = [
  { id: 'Rempah_Bumi', label: 'Rempah, Kopi & Hasil Bumi', emoji: '☕' },
  { id: 'Kriya_Tenun', label: 'Wastra Batik, Tenun & Kriya', emoji: '🧶' },
  { id: 'Oleh_Oleh', label: 'Oleh-Oleh & Kuliner Khas', emoji: '🍱' },
  { id: 'Kuliner_Segar', label: 'Panen Segar & Makanan Basah', emoji: '🥭' },
  { id: 'Hasil_Laut', label: 'Hasil Laut & Olahan Nelayan', emoji: '🐟' },
  { id: 'Grosir_Warung', label: 'Sembako & Grosir Warung', emoji: '📦' },
  { id: 'Herbal_Jamu', label: 'Madu Hutan, Herbal & Jamu', emoji: '🍯' },
];

export const BUYER_LOCATIONS = [
  { kabupaten: 'Kab. Sleman', province: 'DI Yogyakarta', island: 'Jawa' },
  { kabupaten: 'Kab. Aceh Tengah', province: 'Aceh', island: 'Sumatera' },
  { kabupaten: 'Kota Pekalongan', province: 'Jawa Tengah', island: 'Jawa' },
  { kabupaten: 'Jakarta Selatan', province: 'DKI Jakarta', island: 'Jawa' },
  { kabupaten: 'Kota Surabaya', province: 'Jawa Timur', island: 'Jawa' },
  { kabupaten: 'Kota Padang', province: 'Sumatera Barat', island: 'Sumatera' },
  { kabupaten: 'Kab. Sumba Timur', province: 'Nusa Tenggara Timur', island: 'Bali_Nusa' },
  { kabupaten: 'Kota Banjarmasin', province: 'Kalimantan Selatan', island: 'Kalimantan' },
  { kabupaten: 'Kota Makassar', province: 'Sulawesi Selatan', island: 'Sulawesi' },
  { kabupaten: 'Kota Ternate', province: 'Maluku Utara', island: 'Maluku_Papua' },
  { kabupaten: 'Kota Jayapura', province: 'Papua', island: 'Maluku_Papua' },
];
