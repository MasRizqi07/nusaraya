export interface ShippingOption {
  id: string;
  category: 'Ojek_Desa' | 'Hub_Konsolidasi' | 'Kargo_Volume' | 'Nasional';
  name: string;
  badge: string;
  cost: number;
  originalCost?: number;
  eta: string;
  description: string;
  driverName?: string;
  hubName?: string;
  isRecommended?: boolean;
}

export interface SmartShippingAnalysis {
  actualWeightGram: number;
  volumetricWeightGram: number;
  chargeableWeightKg: number;
  isSameKabupaten: boolean;
  isSameProvince: boolean;
  isSameIsland: boolean;
  isCargoRecommended: boolean;
  cargoReason?: string;
  options: ShippingOption[];
}

const LOCAL_DRIVERS: Record<string, string> = {
  'kab. aceh tengah': 'Bang Rahmat (Ojek Pangkalan Kec. Lut Tawar)',
  'kab. sleman': 'Mas Bagus (Kurir BUMDes Sleman Sembada)',
  'kota pekalongan': 'Kang Arif (Kurir Lokal Kampung Batik Kauman)',
  'kota padang': 'Uda Riko (Ojek Lokal Pasar Raya Padang)',
  'kab. sumba timur': 'Bli Umbu (Kurir Komunitas Waingapu)',
  'kota banjarmasin': 'Bang Hendra (Kurir Sungai & Darat Kayutangi)',
  'kab. toraja utara': 'Bung Samuel (Ojek Desa Rantepao)',
  'kota ternate': 'Bang Fadel (Kurir Pesisir Gamalama)',
  'kab. jepara': 'Mas Wahyu (Kurir Sentra Ukir Tahunan)',
  'kab. cianjur': 'Kang Deden (Kurir Tani Pandanwangi)',
};

export function calculateVolumetricGram(
  lengthCm: number,
  widthCm: number,
  heightCm: number
): number {
  if (!lengthCm || !widthCm || !heightCm) return 0;
  return Math.round(((lengthCm * widthCm * heightCm) / 6000) * 1000);
}

export function calculateSmartShippingOptions(params: {
  buyerKabupaten: string;
  buyerProvince: string;
  buyerIsland: string;
  storeKabupaten: string;
  storeProvince: string;
  storeIsland: string;
  storeHubName: string;
  totalActualWeightGram: number;
  totalVolumetricWeightGram: number;
}): SmartShippingAnalysis {
  const actual = Math.max(100, params.totalActualWeightGram);
  const volumetric = Math.max(0, params.totalVolumetricWeightGram);
  const maxGram = Math.max(actual, volumetric);
  const chargeableWeightKg = Math.max(1, Math.ceil(maxGram / 1000));

  const isSameKabupaten =
    params.buyerKabupaten.trim().toLowerCase() === params.storeKabupaten.trim().toLowerCase();
  const isSameProvince =
    params.buyerProvince.trim().toLowerCase() === params.storeProvince.trim().toLowerCase();
  const isSameIsland =
    params.buyerIsland.trim().toLowerCase() === params.storeIsland.trim().toLowerCase();

  let baseRatePerKg = 28000;
  if (isSameKabupaten) baseRatePerKg = 7000;
  else if (isSameProvince) baseRatePerKg = 11000;
  else if (isSameIsland) baseRatePerKg = 16000;
  else if (
    params.storeIsland === 'Maluku_Papua' ||
    params.buyerIsland === 'Maluku_Papua'
  ) {
    baseRatePerKg = 38000;
  }

  const isCargoRecommended = chargeableWeightKg >= 5;
  const cargoReason = isCargoRecommended
    ? volumetric > actual
      ? `Dimensi produk besar (Berat Volumetrik ${chargeableWeightKg} kg > Berat Aktual ${(actual / 1000).toFixed(1)} kg). Sistem menyarankan Ekspedisi Kargo agar hemat hingga 62%!`
      : `Total muatan pesanan mencapai ${chargeableWeightKg} kg (>= 5 kg). Ekspedisi Kargo / Trucking otomatis diprioritaskan!`
    : undefined;

  const options: ShippingOption[] = [];

  // 1. Hyper-local Village / Ojek Pangkalan Courier (Same Kabupaten/Kota)
  if (isSameKabupaten) {
    const driver =
      LOCAL_DRIVERS[params.storeKabupaten.trim().toLowerCase()] ||
      `Driver Ojek Desa ${params.storeKabupaten}`;
    const localCost = Math.min(25000, 6000 + Math.max(0, chargeableWeightKg - 2) * 2000);
    options.push({
      id: 'ojek_desa_instan',
      category: 'Ojek_Desa',
      name: 'Ojek Pangkalan / Kurir Lokal Desa',
      badge: 'HIPER-LOKAL 1-3 JAM',
      cost: localCost,
      eta: 'Tiba 1 - 3 Jam Hari Ini',
      description: `Diantar langsung dalam ${params.storeKabupaten} tanpa transit gudang kota.`,
      driverName: driver,
      isRecommended: !isCargoRecommended,
    });
  }

  // 2. Consolidation Shipping via Titik Kumpul Hub Kecamatan / BUMDes (Saves ~40%)
  const regularNationalCost = baseRatePerKg * chargeableWeightKg;
  const hubCost = Math.max(6000, Math.round((regularNationalCost * 0.6) / 500) * 500);
  const hubName = params.storeHubName || `Hub BUMDes ${params.storeKabupaten}`;
  options.push({
    id: 'hub_bumdes_konsolidasi',
    category: 'Hub_Konsolidasi',
    name: `Titik Kumpul Kolektif (${hubName})`,
    badge: 'HEMAT ONGKIR 40%',
    cost: hubCost,
    originalCost: regularNationalCost,
    eta: isSameIsland ? '2 - 4 Hari (Kloter Hub)' : '4 - 6 Hari (Konsolidasi Hub)',
    description:
      'Pesanan dikumpulkan bersama paket UMKM satu kecamatan di Hub BUMDes sebelum dikirim kolektif ke kota tujuan.',
    hubName,
    isRecommended: !isSameKabupaten && !isCargoRecommended,
  });

  // 3. Smart Cargo / Trucking & Sea Freight (Auto-recommended when >= 5 kg, always available when >= 3 kg)
  if (chargeableWeightKg >= 3) {
    const cargoRatePerKg = isSameIsland ? 5500 : 10500;
    const minCargoBase = isSameIsland ? 25000 : 45000;
    const jtrCost = Math.max(minCargoBase, cargoRatePerKg * chargeableWeightKg);
    options.push({
      id: 'kargo_jtr_indah',
      category: 'Kargo_Volume',
      name: isSameIsland ? 'JNE Trucking (JTR) & Indah Cargo Darat' : 'Kargo Nusantara & Tol Laut Logistik',
      badge: isCargoRecommended ? 'REKOMENDASI KARGO HEMAT' : 'OPSI PARTAI BESAR',
      cost: jtrCost,
      originalCost: regularNationalCost,
      eta: isSameIsland ? '3 - 5 Hari' : '6 - 9 Hari',
      description: `Tarif khusus barang bervolume besar / komoditas pangan partai grosir (${chargeableWeightKg} kg).`,
      isRecommended: isCargoRecommended,
    });
  }

  // 4. National Couriers (Pos Indonesia Pelosok, JNE, J&T)
  options.push({
    id: 'pos_pelosok_nusantara',
    category: 'Nasional',
    name: 'Pos Indonesia — Jaringan Pelosok Nusantara',
    badge: 'JANGKAU 38 PROVINSI',
    cost: Math.round((regularNationalCost * 0.9) / 500) * 500,
    eta: isSameIsland ? '2 - 3 Hari' : '3 - 5 Hari',
    description: 'Menjangkau seluruh kode pos desa dan pulau terluar Indonesia.',
  });

  options.push({
    id: 'jne_jnt_reguler',
    category: 'Nasional',
    name: 'JNE / J&T Express Reguler',
    badge: 'STANDAR CEPAT',
    cost: regularNationalCost,
    eta: isSameIsland ? '1 - 2 Hari' : '2 - 4 Hari',
    description: 'Pengiriman reguler langsung jemput dari lokasi UMKM.',
  });

  return {
    actualWeightGram: actual,
    volumetricWeightGram: volumetric,
    chargeableWeightKg,
    isSameKabupaten,
    isSameProvince,
    isSameIsland,
    isCargoRecommended,
    cargoReason,
    options,
  };
}
