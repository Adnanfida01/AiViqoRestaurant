import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportToCsv, formatCurrency } from '../../lib/utils';

export const ReportsView: React.FC = () => {
  const { activeRestaurant, orders, expenses, categories, products, toast } = useApp();
  const currency = activeRestaurant?.currency || 'PKR';

  const summary = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'cancelled');
    const paid = valid.filter((o) => o.paymentStatus === 'paid' || o.status === 'completed');
    const refunded = orders.filter((o) => o.paymentStatus === 'refunded');

    const grossRevenue = paid.reduce((s, o) => s + o.subtotal, 0);
    const discounts = paid.reduce((s, o) => s + (o.discountAmount || 0), 0);
    const taxCollected = paid.reduce((s, o) => s + o.taxAmount, 0);
    const refundTotal = refunded.reduce((s, o) => s + o.total, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netSales = Math.max(0, grossRevenue - discounts - refundTotal);
    const estimatedOperatingResult = netSales - totalExpenses;

    const paymentMap = new Map<string, number>();
    paid.forEach((o) => {
      const m = o.paymentMethod || 'cash';
      paymentMap.set(m, (paymentMap.get(m) || 0) + o.total);
    });

    const categoryMap = new Map<string, number>();
    paid.forEach((o) => {
      o.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const catName = categories.find((c) => c.id === prod?.categoryId)?.name || 'Other';
        categoryMap.set(catName, (categoryMap.get(catName) || 0) + item.lineTotal);
      });
    });

    const prodMap = new Map<string, { name: string; qty: number; revenue: number }>();
    paid.forEach((o) => {
      o.items.forEach((item) => {
        const prev = prodMap.get(item.productId) || { name: item.productName, qty: 0, revenue: 0 };
        prodMap.set(item.productId, {
          name: item.productName,
          qty: prev.qty + item.qty,
          revenue: prev.revenue + item.lineTotal,
        });
      });
    });

    return {
      grossRevenue,
      discounts,
      taxCollected,
      refundTotal,
      totalExpenses,
      netSales,
      estimatedOperatingResult,
      cancelledCount: orders.filter((o) => o.status === 'cancelled').length,
      paymentRows: Array.from(paymentMap.entries()).map(([method, total]) => ({ method, total })),
      categoryRows: Array.from(categoryMap.entries()).map(([category, revenue]) => ({ category, revenue })),
      productRows: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue),
    };
  }, [orders, expenses, categories, products]);

  const handleExport = () => {
    exportToCsv(
      `${activeRestaurant?.slug || 'restaurant'}-orders-report.csv`,
      ['Order #', 'Date', 'Type', 'Source', 'Status', 'Payment Status', 'Method', 'Subtotal', 'Discount', 'Tax', 'Total'],
      orders.map((o) => [
        o.orderNumber,
        o.orderedAt.slice(0, 10),
        o.orderType,
        o.source,
        o.status,
        o.paymentStatus,
        o.paymentMethod || '',
        o.subtotal,
        o.discountAmount || 0,
        o.taxAmount,
        o.total,
      ])
    );
    toast('CSV report downloaded.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs text-[#5D6078]">
            Gross revenue minus discounts, refunds, and expenses equals estimated operating result
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#1A1A2E] px-5 text-xs font-bold text-white hover:bg-[#6E64E6]"
        >
          <Download className="h-4 w-4" />
          Export Orders CSV
        </button>
      </div>

      {/* Explicit Profit Calculation Waterfall */}
      <section className="rounded-3xl border border-[#E7E7F2] bg-white p-6">
        <h2 className="font-display text-base font-bold text-[#1A1A2E]">Estimated Operating Result</h2>
        <p className="text-xs text-[#5D6078]">
          Cancelled orders excluded ({summary.cancelledCount} cancelled). Revenue is not reported as profit.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-2xl bg-[#EAE7FD] p-4">
            <p className="text-[11px] font-semibold text-[#4E46C6]">Gross Revenue</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(summary.grossRevenue, currency)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FEF7E0] p-4">
            <p className="text-[11px] font-semibold text-[#9C6500]">− Discounts</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(summary.discounts, currency)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FCEEF4] p-4">
            <p className="text-[11px] font-semibold text-[#B83268]">− Refunds</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(summary.refundTotal, currency)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FDECEC] p-4">
            <p className="text-[11px] font-semibold text-[#B42318]">− Expenses</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(summary.totalExpenses, currency)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 col-span-2 lg:col-span-1 ${summary.estimatedOperatingResult >= 0 ? 'bg-[#E9F7EC]' : 'bg-[#FDECEC]'}`}>
            <p className={`text-[11px] font-semibold ${summary.estimatedOperatingResult >= 0 ? 'text-[#1F7A3E]' : 'text-[#B42318]'}`}>
              = Operating Result
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-[#1A1A2E] tabular-nums">
              {formatCurrency(summary.estimatedOperatingResult, currency)}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#E7E7F2] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#1A1A2E]">Category Performance</h3>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.categoryRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF7" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#5D6078' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#5D6078' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(val: unknown) => [formatCurrency(Number(val), currency), 'Revenue']} />
                <Bar dataKey="revenue" fill="#6E64E6" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E7E7F2] bg-white p-6">
          <h3 className="font-display text-base font-bold text-[#1A1A2E]">Payment Methods</h3>
          <div className="mt-4 divide-y divide-[#EFEFF7]">
            {summary.paymentRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5D6078]">No paid orders yet.</p>
            ) : (
              summary.paymentRows.map((row) => (
                <div key={row.method} className="flex items-center justify-between py-3 text-sm">
                  <span className="font-semibold capitalize text-[#1A1A2E]">{row.method}</span>
                  <span className="font-mono font-bold tabular-nums text-[#6E64E6]">
                    {formatCurrency(row.total, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="border-b border-[#EFEFF7] px-6 py-4">
          <h3 className="font-display text-base font-bold text-[#1A1A2E]">Product Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
              <tr>
                <th className="px-6 py-3">Dish</th>
                <th className="px-4 py-3 text-right">Qty Sold</th>
                <th className="px-6 py-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF7]">
              {summary.productRows.map((row) => (
                <tr key={row.name}>
                  <td className="px-6 py-3 font-semibold text-[#1A1A2E]">{row.name}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{row.qty}</td>
                  <td className="px-6 py-3 text-right font-mono font-bold tabular-nums text-[#1A1A2E]">
                    {formatCurrency(row.revenue, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
