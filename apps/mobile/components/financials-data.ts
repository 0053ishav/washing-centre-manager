import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';

export type FinancialWash = {
  id: string;
  price: number | string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  completed_at: string | null;
  created_at: string;
  customer_id: string | null;
  vehicle_id: string | null;
  service_name: string;
  vehicle_category: string | null;
};
export type FinancialPayment = {
  id: string;
  wash_record_id: string;
  amount: number | string;
  payment_method: 'cash' | 'upi' | 'card' | 'other';
  paid_at: string;
  reversed_at: string | null;
  reversal_reason: string | null;
};
export type FinancialCustomer = { id: string; name: string; phone: string | null };

export function useFinancialData(supabase: SupabaseClient, workspaceId?: string) {
  return useQuery({
    queryKey: ['financial-data', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const [washResult, paymentResult, customerResult, vehicleResult] = await Promise.all([
        supabase.from('wash_records')
          .select('id, price, status, completed_at, created_at, customer_id, vehicle_id, service_name, vehicle_category')
          .eq('workspace_id', workspaceId!),
        supabase.from('payments')
          .select('id, wash_record_id, amount, payment_method, paid_at, reversed_at, reversal_reason')
          .eq('workspace_id', workspaceId!)
          .order('paid_at', { ascending: false }),
        supabase.from('customers')
          .select('id, name, phone')
          .eq('workspace_id', workspaceId!),
        supabase.from('vehicles')
          .select('id, customer_id')
          .eq('workspace_id', workspaceId!),
      ]);
      if (washResult.error) throw washResult.error;
      if (paymentResult.error) throw paymentResult.error;
      if (customerResult.error) throw customerResult.error;
      if (vehicleResult.error) throw vehicleResult.error;
      return {
        washes: (washResult.data ?? []) as FinancialWash[],
        payments: (paymentResult.data ?? []) as FinancialPayment[],
        customers: (customerResult.data ?? []) as FinancialCustomer[],
        vehicleCustomerIds: Object.fromEntries((vehicleResult.data ?? []).filter(v=>v.customer_id).map(v=>[v.id,v.customer_id as string])) as Record<string,string>,
      };
    },
  });
}

export function inRange(value: string | null | undefined, start: Date, end: Date) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return time >= start.getTime() && time < end.getTime();
}

export function money(value: number) {
  const formatted = Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return value < 0 ? `−₹${formatted}` : `₹${formatted}`;
}

export function rangeFromParams(start?: string, end?: string) {
  const now = new Date();
  const startDate = start ? new Date(start) : new Date(now.getFullYear(), now.getMonth(), 1);
  const endDate = end ? new Date(end) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { start: startDate, end: endDate };
}

export function dateLabel(start: Date, end: Date) {
  const inclusiveEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  const a = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const b = inclusiveEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${a} – ${b}`;
}
