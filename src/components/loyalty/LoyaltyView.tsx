import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Gift } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { makeId } from '../../lib/utils';

export const LoyaltyView: React.FC = () => {
  const { activeRestaurant, customers, loyaltyTransactions, firebaseUser, toast } = useApp();
  const [earnRate, setEarnRate] = useState(activeRestaurant?.loyaltyEarnPer100 ?? 5);
  const [redeemVal, setRedeemVal] = useState(activeRestaurant?.loyaltyRedeemValue ?? 2);
  const [custId, setCustId] = useState(customers[0]?.id || '');
  const [deltaPts, setDeltaPts] = useState(50);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id), {
        loyaltyEarnPer100: Math.max(0, Number(earnRate)),
        loyaltyRedeemValue: Math.max(0, Number(redeemVal)),
        updatedAt: serverTimestamp(),
      });
      toast('Loyalty earning & redemption rules updated.', 'success');
    } catch {
      toast('Could not update loyalty rules.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const adjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser) return;
    const cust = customers.find((c) => c.id === custId);
    if (!cust) {
      toast('Select a customer first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const nextBal = Math.max(0, cust.loyaltyPoints + Number(deltaPts));
      const txId = makeId('ltx');
      const batch = writeBatch(db);
      batch.update(doc(db, 'restaurants', activeRestaurant.id, 'customers', cust.id), {
        loyaltyPoints: nextBal,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'restaurants', activeRestaurant.id, 'loyaltyTransactions', txId), {
        id: txId,
        restaurantId: activeRestaurant.id,
        customerId: cust.id,
        customerName: cust.name,
        type: 'adjust',
        points: Number(deltaPts),
        balanceAfter: nextBal,
        note: note.trim() || 'Manual loyalty adjustment',
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setNote('');
      toast(`Adjusted ${cust.name}'s balance to ${nextBal} pts.`, 'success');
    } catch {
      toast('Could not adjust points.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
          Loyalty &amp; Rewards
        </h1>
        <p className="text-xs text-[#5D6078]">
          Automated points on paid orders with duplicate protection and immutable audit ledger
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={saveRules} className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A1A2E]">
            <Gift className="h-4 w-4 text-[#6E64E6]" />
            Program Rules
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Points earned per 100 {activeRestaurant?.currency || 'PKR'}</span>
            <input
              type="number"
              min={0}
              value={earnRate}
              onChange={(e) => setEarnRate(Number(e.target.value))}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Value per 1 redeemed point ({activeRestaurant?.currency || 'PKR'})</span>
            <input
              type="number"
              min={0}
              value={redeemVal}
              onChange={(e) => setRedeemVal(Number(e.target.value))}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
            />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            Save Rules
          </button>
        </form>

        <form onSubmit={adjustPoints} className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
          <p className="text-sm font-bold text-[#1A1A2E]">Manual Point Adjustment</p>
          <label className="block">
            <span className="text-xs font-semibold">Customer</span>
            <select
              value={custId}
              onChange={(e) => setCustId(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.loyaltyPoints} pts)
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Points (+/-)</span>
              <input
                type="number"
                value={deltaPts}
                onChange={(e) => setDeltaPts(Number(e.target.value))}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Reason</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Birthday bonus"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm"
              />
            </label>
          </div>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#1A1A2E] text-sm font-bold text-white">
            Apply Adjustment
          </button>
        </form>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        <div className="border-b border-[#EFEFF7] px-6 py-4">
          <h2 className="font-display text-base font-bold text-[#1A1A2E]">Points Audit History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
              <tr>
                <th className="px-6 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Points</th>
                <th className="px-4 py-3">Balance After</th>
                <th className="px-6 py-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF7]">
              {loyaltyTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-6 py-3 font-semibold text-[#1A1A2E]">{tx.customerName}</td>
                  <td className="px-4 py-3 text-xs capitalize text-[#5D6078]">{tx.type}</td>
                  <td className={`px-4 py-3 font-mono text-xs font-bold tabular-nums ${tx.points >= 0 ? 'text-[#1F7A3E]' : 'text-[#B42318]'}`}>
                    {tx.points > 0 ? `+${tx.points}` : tx.points}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">{tx.balanceAfter}</td>
                  <td className="px-6 py-3 text-xs text-[#5D6078]">{tx.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
