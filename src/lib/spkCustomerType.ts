import type { CRMOrder, CustomerType, CustomerItem } from '../types';

type Visit = Pick<CRMOrder, 'customerId' | 'phone' | 'createdAt'> & { id?: string };

function keys(order: Visit) {
  const phone = (order.phone || '').replace(/\D/g, '').replace(/^0/, '62');
  const result: string[] = [];
  if (order.customerId) result.push('id:' + order.customerId);
  if (phone.length >= 8) result.push('phone:' + phone);
  return result;
}

// Use the full history even when the table is filtered by date or status.
export function customerTypeLookup(history: CRMOrder[]) {
  const first = new Map<string, CRMOrder>();
  for (const order of history) {
    if (order.status !== 'completed' || !Number.isFinite(Date.parse(order.createdAt))) continue;
    for (const key of keys(order)) {
      const prior = first.get(key);
      if (!prior || Date.parse(order.createdAt) < Date.parse(prior.createdAt)) first.set(key, order);
    }
  }
  return (order: Visit): CustomerType => {
    const returning = keys(order).some(key => {
      const prior = first.get(key);
      return prior && prior.id !== order.id && Date.parse(prior.createdAt) < Date.parse(order.createdAt);
    });
    return returning ? 'LAMA' : 'BARU';
  };
}

export function serviceHistory(orders: CRMOrder[]) {
  const groups = new Map<string, Map<string, CRMOrder>>();
  for (const order of orders) {
    if (order.status !== 'completed' && order.status !== 'process') continue;
    for (const key of keys(order)) {
      if (!groups.has(key)) groups.set(key, new Map());
      groups.get(key)!.set(order.id, order);
    }
  }
  return (customer: CustomerItem) => {
    const visits = new Map<string, CRMOrder>();
    for (const key of keys({...customer, customerId: customer.id})) {
      groups.get(key)?.forEach((order,id) => visits.set(id, order));
    }
    return [...visits.values()].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  };
}

export function withServiceHistory(customers: CustomerItem[], orders: CRMOrder[]): CustomerItem[] {
  const history = serviceHistory(orders);
  return customers.map(customer => {
    const visits = history(customer);
    const repeat = visits.slice(1).some(o => o.status === 'completed');
    return { ...customer, totalOrdersCount: visits.length, customerType: repeat ? 'LAMA' : 'BARU' };
  });
}
