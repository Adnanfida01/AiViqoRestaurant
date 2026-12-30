import React, { useMemo, useState } from 'react';
import { Bike, Loader2, Phone, RefreshCw, UserCheck } from 'lucide-react';
import { assignDeliveryStaff } from '../../lib/restaurantService';
import {
  computeDriverAvailability,
  formatCurrency,
  getDriverAvailabilityBadgeClass,
  getDriverAvailabilityLabel,
} from '../../lib/utils';
import type { Order, RestaurantMember } from '../../types/restaurant';
import { Modal } from '../ui/Modal';

interface AssignDriverModalProps {
  open: boolean;
  onClose: () => void;
  order: Order | null;
  restaurantId: string;
  restaurantName: string;
  currency: string;
  members: RestaurantMember[];
  orders: Order[];
  actorUid: string;
  actorName: string;
  onAssigned: (driverName: string, isReassign: boolean) => void;
  onError: (message: string) => void;
}

export const AssignDriverModal: React.FC<AssignDriverModalProps> = ({
  open,
  onClose,
  order,
  restaurantId,
  restaurantName,
  currency,
  members,
  orders,
  actorUid,
  actorName,
  onAssigned,
  onError,
}) => {
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const driverRows = useMemo(() => {
    return members
      .filter((m) => m.role === 'delivery')
      .map((member) => {
        const stats = computeDriverAvailability(member, orders);
        const isCurrent = Boolean(order?.deliveryStaffUid && order.deliveryStaffUid === member.uid);
        const eligible = member.status === 'active' && member.availabilityStatus !== 'offline';
        return { member, stats, isCurrent, eligible };
      })
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        if (a.stats.activeCount !== b.stats.activeCount) return a.stats.activeCount - b.stats.activeCount;
        return a.member.displayName.localeCompare(b.member.displayName);
      });
  }, [members, orders, order?.deliveryStaffUid]);

  const eligibleCount = driverRows.filter((r) => r.eligible).length;
  const activeSelection = driverRows.find((r) => r.member.uid === selectedUid);

  const handleConfirm = async () => {
    if (!order || !activeSelection || !activeSelection.eligible) return;
    setBusy(true);
    try {
      const isReassign = Boolean(order.deliveryStaffUid && order.deliveryStaffUid !== activeSelection.member.uid);
      await assignDeliveryStaff({
        restaurantId,
        restaurantName,
        order,
        staffMember: activeSelection.member,
        actorUid,
        actorName,
        expectedPreviousDriverUid: order.deliveryStaffUid || '',
      });
      onAssigned(activeSelection.member.displayName, isReassign);
      setSelectedUid('');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not assign driver. Please retry.';
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open && Boolean(order)}
      onClose={() => {
        if (!busy) {
          setSelectedUid('');
          onClose();
        }
      }}
      title={order?.deliveryStaffUid ? `Reassign Driver · #${order.orderNumber}` : `Assign Driver · #${order?.orderNumber || ''}`}
      subtitle={
        order
          ? `${order.customerName || 'Customer'}${order.deliveryArea ? ` · ${order.deliveryArea}` : ''} · ${formatCurrency(order.total, currency)}`
          : undefined
      }
    >
      {order && (
        <div className="space-y-4">
          {order.deliveryStaffName && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCD8FC] bg-[#F5F4FC] px-3.5 py-2.5 text-xs">
              <span className="text-[#5F627A]">
                Currently assigned to <strong className="text-[#1B1B2F]">{order.deliveryStaffName}</strong>
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EAE7FD] px-2 py-0.5 text-[10px] font-bold text-[#4E46C6]">
                <RefreshCw className="h-3 w-3" /> Reassign notifies both drivers
              </span>
            </div>
          )}

          {driverRows.length === 0 ? (
            <div className="rounded-2xl border border-[#EAE9F4] bg-[#FAF9FE] px-4 py-8 text-center">
              <Bike className="mx-auto h-7 w-7 text-[#8A8DA4]" />
              <p className="mt-2.5 text-sm font-bold text-[#1B1B2F]">No delivery drivers added yet</p>
              <p className="mt-1 text-xs text-[#5F627A]">
                This order will stay <strong>Accepted — Awaiting Driver</strong>. Add a driver from the Deliveries page or invite one from Staff &amp; Roles.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5F627A]">
                <span>Restaurant Drivers ({eligibleCount} online)</span>
                <span>Workload</span>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {driverRows.map(({ member, stats, isCurrent, eligible }) => {
                  const isPicked = selectedUid === member.uid;
                  const isInactive = member.status !== 'active';
                  return (
                    <button
                      key={member.uid}
                      type="button"
                      disabled={!eligible || busy}
                      onClick={() => setSelectedUid(member.uid)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        !eligible
                          ? 'cursor-not-allowed border-[#EAE9F4] bg-[#F8F8FB] opacity-60'
                          : isPicked
                          ? 'border-[#7E75E6] bg-[#EAE7FD]/70 ring-1 ring-[#7E75E6]'
                          : 'border-[#EAE9F4] bg-white hover:border-[#CCC6FC] hover:bg-[#FAF9FE]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#1B1B2F]">
                            {member.displayName}
                          </span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${getDriverAvailabilityBadgeClass(stats.status, isInactive)}`}>
                            {getDriverAvailabilityLabel(stats.status, isInactive)}
                          </span>
                          {isCurrent && (
                            <span className="rounded-md bg-[#EAE7FD] px-1.5 py-0.5 text-[10px] font-bold text-[#4E46C6]">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#5F627A]">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {member.phone || 'No phone saved'}
                          </span>
                          {member.vehicleType && <span>{member.vehicleType}</span>}
                          {member.deliveryZones && <span className="truncate">{member.deliveryZones}</span>}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-sm font-extrabold text-[#1B1B2F] tabular-nums">
                          {stats.activeCount}
                        </p>
                        <p className="text-[10px] font-medium text-[#5F627A]">active</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {eligibleCount === 0 && (
                <p className="rounded-xl bg-[#FEF7E0] px-3 py-2 text-[11px] font-semibold text-[#9C6500]">
                  All drivers are currently Offline or Inactive. Order stays Accepted &amp; Awaiting Driver until a driver goes Available.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSelectedUid('');
                onClose();
              }}
              className="min-h-[42px] rounded-2xl border border-[#EAE9F4] bg-white px-4 text-xs font-bold text-[#5F627A] hover:bg-[#F5F4FC]"
            >
              Keep Unassigned
            </button>
            {eligibleCount > 0 && (
              <button
                type="button"
                disabled={!activeSelection || !activeSelection.eligible || busy}
                onClick={handleConfirm}
                className="btn-press inline-flex min-h-[42px] items-center justify-center gap-2 rounded-2xl bg-[#7E75E6] px-5 text-xs font-bold text-white hover:bg-[#655BD6] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
                {order.deliveryStaffUid ? 'Confirm Reassignment' : 'Assign Driver'}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
