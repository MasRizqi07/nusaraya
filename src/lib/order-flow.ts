const transitions = [
  'DIKEMAS_UMKM',
  'DIJEMPUT_KURIR',
  'DALAM_PENGIRIMAN',
  'TIBA_DI_TUJUAN',
  'SELESAI',
] as const;

export const orderSteps = ['DIPROSES', ...transitions] as const;

export type OrderStep = typeof orderSteps[number];

export const stepLabels: Record<OrderStep, string> = {
  DIPROSES: 'Diproses',
  DIKEMAS_UMKM: 'Dikemas',
  DIJEMPUT_KURIR: 'Dijemput kurir',
  DALAM_PENGIRIMAN: 'Dalam perjalanan',
  TIBA_DI_TUJUAN: 'Paket tiba',
  SELESAI: 'Selesai',
};

export function nextOrderStep(current: string) {
  const index = orderSteps.findIndex(step => step === current);
  return index < 0 || index >= transitions.length ? undefined : transitions[index];
}
