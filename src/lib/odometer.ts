import type { CRMOrder, CustomerItem } from '../types';

export function kmDigits(value?: string) {
  return String(value ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

export function kmDisplay(value?: string) {
  const digits = kmDigits(value);
  return digits ? Number(digits).toLocaleString('id-ID') + ' km' : 'Belum tercatat';
}

// A correction on the profile takes precedence over older service records.
export function customersWithKm(customers: CustomerItem[], orders: CRMOrder[]) {
  const latest = new Map<string, { time: number; value: string }>();
  for (const order of orders) {
    const value = kmDigits(order.kilometer);
    if (!order.customerId || !value || order.status === 'cancelled') continue;
    const time = Date.parse(order.kmRecordedAt || order.createdAt);
    if (time > (latest.get(order.customerId)?.time ?? 0)) latest.set(order.customerId, { time, value });
  }
  return customers.map(c => {
    const reading = latest.get(c.id);
    if (!reading || reading.time <= (Date.parse(c.kmRecordedAt || '') || 0)) return c;
    return { ...c, kilometer: reading.value, kmRecordedAt: new Date(reading.time).toISOString() };
  });
}
