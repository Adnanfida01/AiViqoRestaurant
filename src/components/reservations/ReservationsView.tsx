import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { saveReservationSafe } from '../../lib/restaurantService';
import { todayIsoDate } from '../../lib/utils';
import type { ReservationStatus } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

export const ReservationsView: React.FC = () => {
  const { activeRestaurant, tables, reservations, firebaseUser, toast } = useApp();
  const [dateFilter, setDateFilter] = useState(todayIsoDate());
  const [modalOpen, setModalOpen] = useState(false);

  const [tableId, setTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [timeSlot, setTimeSlot] = useState('19:30');
  const [durationMin, setDurationMin] = useState(90);
  const [partySize, setPartySize] = useState(4);
  const [specialRequests, setSpecialRequests] = useState('');
  const [busy, setBusy] = useState(false);

  const dayReservations = useMemo(
    () =>
      reservations
        .filter((r) => (!dateFilter ? true : r.date === dateFilter))
        .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    [reservations, dateFilter]
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !firebaseUser) return;
    const table = tables.find((t) => t.id === tableId);
    if (!table) {
      toast('Please select a dining table.', 'error');
      return;
    }
    setBusy(true);
    try {
      await saveReservationSafe({
        restaurantId: activeRestaurant.id,
        existingReservations: reservations,
        table,
        customerName,
        customerPhone,
        date,
        timeSlot,
        durationMin,
        partySize,
        specialRequests,
        status: 'confirmed',
        actorUid: firebaseUser.uid,
      });
      setModalOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setSpecialRequests('');
      toast('Reservation confirmed with overlap check.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Booking conflict detected.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (resId: string, status: ReservationStatus) => {
    if (!activeRestaurant) return;
    try {
      await updateDoc(doc(db, 'restaurants', activeRestaurant.id, 'reservations', resId), {
        status,
        updatedAt: serverTimestamp(),
      });
      toast(`Reservation marked ${status.replace('_', ' ')}.`, 'success');
    } catch {
      toast('Could not update reservation.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
            Table Reservations
          </h1>
          <p className="text-xs text-[#5D6078]">
            Prevents overlapping table bookings across date and duration slots
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="min-h-[40px] rounded-2xl border border-[#E7E7F2] bg-white px-3 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              setTableId(tables[0]?.id || '');
              setDate(dateFilter || todayIsoDate());
              setModalOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-2xl bg-[#6E64E6] px-4 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            New Booking
          </button>
        </div>
      </div>

      {/* Table Overview Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tables.map((t) => {
          const bookingsToday = dayReservations.filter(
            (r) => r.tableId === t.id && r.status !== 'cancelled' && r.status !== 'no_show'
          ).length;
          return (
            <div key={t.id} className="rounded-2xl border border-[#E7E7F2] bg-white p-3.5 text-center">
              <p className="font-mono text-sm font-extrabold text-[#1A1A2E]">{t.code}</p>
              <p className="text-[11px] text-[#5D6078]">{t.capacity} seats</p>
              <p className="mt-1 text-[11px] font-semibold text-[#6E64E6] tabular-nums">
                {bookingsToday} booking{bookingsToday === 1 ? '' : 's'}
              </p>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E7F2] bg-white">
        {dayReservations.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5D6078]">No reservations for {dateFilter}.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F6FB] text-xs font-semibold text-[#5D6078]">
                <tr>
                  <th className="px-6 py-3">Time</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Requests</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF7]">
                {dayReservations.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-3.5 font-mono text-xs font-bold tabular-nums">{r.timeSlot}</td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#6E64E6]">{r.tableCode}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#1A1A2E]">{r.customerName}</p>
                      <p className="text-xs text-[#5D6078]">{r.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">{r.partySize} guests</td>
                    <td className="px-4 py-3.5 text-xs text-[#5D6078]">{r.specialRequests || '—'}</td>
                    <td className="px-6 py-3.5 text-right">
                      <select
                        value={r.status}
                        onChange={(e) => setStatus(r.id, e.target.value as ReservationStatus)}
                        className="rounded-xl border border-[#E7E7F2] bg-[#F6F6FB] px-2.5 py-1.5 text-xs font-semibold capitalize"
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="seated">Seated</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="no_show">No-show</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Reservation">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Guest Name *</span>
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Phone *</span>
              <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Table *</span>
              <select required value={tableId} onChange={(e) => setTableId(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] bg-white px-2 text-xs">
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} ({t.capacity}p)
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Date *</span>
              <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-2 text-xs" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Time *</span>
              <input required type="time" value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-2 text-xs" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Party Size</span>
              <input type="number" min={1} max={24} value={partySize} onChange={(e) => setPartySize(Number(e.target.value))} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Duration (min)</span>
              <input type="number" min={30} max={240} step={15} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold">Special Requests</span>
            <input value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-2xl bg-[#6E64E6] text-sm font-bold text-white">
            {busy ? 'Checking Availability...' : 'Confirm Reservation'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
