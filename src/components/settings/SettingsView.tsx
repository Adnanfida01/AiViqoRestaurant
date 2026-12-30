import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Banknote,
  Building2,
  CreditCard,
  Database,
  Loader2,
  MessageCircle,
  QrCode,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { compressImageFile } from '../../lib/imageUpload';
import { syncPublicMenu } from '../../lib/restaurantService';
import type { DeliverySettings, PaymentSettings } from '../../types/restaurant';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface QrUploaderProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  onError: (msg: string) => void;
}

const QrImageUploader: React.FC<QrUploaderProps> = ({ label, value, onChange, onError }) => {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const result = await compressImageFile(file, { maxDim: 480, quality: 0.8, preferPng: true });
      onChange(result.dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not process QR image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <span className="text-[11px] font-semibold text-[#1B1B2F]">{label}</span>
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-[#EAE7FD] bg-white p-2.5">
          <img src={value} alt={label} className="h-20 w-20 rounded-lg border border-[#EAE9F4] object-contain bg-white" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[11px] font-semibold text-[#1F7A3E]">QR code ready for checkout</p>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#F5F4FC] px-2.5 py-1.5 text-[11px] font-bold text-[#4E46C6] hover:bg-[#EAE7FD]">
                <Upload className="h-3 w-3" /> Replace
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleFile} />
              </label>
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FDECEC] px-2.5 py-1.5 text-[11px] font-bold text-[#B42318]"
              >
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C7C2F5] bg-white px-3 py-3 text-xs font-bold text-[#4E46C6] hover:bg-[#FAF9FE]">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          <span>{uploading ? 'Optimizing QR image...' : 'Upload QR Code Image (PNG / JPG / WebP)'}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleFile} />
        </label>
      )}
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const {
    activeRestaurant,
    refreshRestaurants,
    language,
    setLanguage,
    isSuperAdmin,
    activeRole,
    seeding,
    resetDemoData,
    toast,
  } = useApp();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [taxRate, setTaxRate] = useState(16);
  const [operatingHours, setOperatingHours] = useState('');
  const [onlineOrdering, setOnlineOrdering] = useState(true);
  const [reservationsEnabled, setReservationsEnabled] = useState(true);

  // Payment settings (isolated per restaurant)
  const [cashEnabled, setCashEnabled] = useState(true);

  const [easypaisaEnabled, setEasypaisaEnabled] = useState(false);
  const [easypaisaAccountName, setEasypaisaAccountName] = useState('');
  const [easypaisaAccountNumber, setEasypaisaAccountNumber] = useState('');
  const [easypaisaInstructions, setEasypaisaInstructions] = useState('');
  const [easypaisaQrUrl, setEasypaisaQrUrl] = useState('');

  const [jazzcashEnabled, setJazzcashEnabled] = useState(false);
  const [jazzcashAccountName, setJazzcashAccountName] = useState('');
  const [jazzcashAccountNumber, setJazzcashAccountNumber] = useState('');
  const [jazzcashInstructions, setJazzcashInstructions] = useState('');
  const [jazzcashQrUrl, setJazzcashQrUrl] = useState('');

  const [bankTransferEnabled, setBankTransferEnabled] = useState(false);
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumberOrIban, setAccountNumberOrIban] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [bankInstructions, setBankInstructions] = useState('');

  const [qrPaymentEnabled, setQrPaymentEnabled] = useState(false);
  const [qrAccountName, setQrAccountName] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [qrInstructions, setQrInstructions] = useState('');

  const [cardEnabled, setCardEnabled] = useState(false);

  // Delivery settings
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [fixedFee, setFixedFee] = useState(200);
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(3000);
  const [minOrderAmount, setMinOrderAmount] = useState(0);
  const [deliveryEtaMin, setDeliveryEtaMin] = useState(20);
  const [deliveryEtaMax, setDeliveryEtaMax] = useState(35);
  const [prepWorkloadBufferMin, setPrepWorkloadBufferMin] = useState(5);
  const [serviceAreas, setServiceAreas] = useState('');

  const [busy, setBusy] = useState(false);
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);

  useEffect(() => {
    if (!activeRestaurant) return;
    setName(activeRestaurant.name);
    setAddress(activeRestaurant.address || '');
    setPhone(activeRestaurant.phone || '');
    setCurrency(activeRestaurant.currency);
    setTaxRate(activeRestaurant.taxRate ?? 0);
    setOperatingHours(activeRestaurant.operatingHours || '');
    setOnlineOrdering(activeRestaurant.onlineOrderingEnabled ?? true);
    setReservationsEnabled(activeRestaurant.reservationsEnabled ?? true);

    const ps = activeRestaurant.paymentSettings;
    setCashEnabled(ps?.cashEnabled ?? true);

    setEasypaisaEnabled(ps?.easypaisaEnabled ?? false);
    setEasypaisaAccountName(ps?.easypaisaAccountName || '');
    setEasypaisaAccountNumber(ps?.easypaisaAccountNumber || '');
    setEasypaisaInstructions(ps?.easypaisaInstructions || '');
    setEasypaisaQrUrl(ps?.easypaisaQrUrl || '');

    setJazzcashEnabled(ps?.jazzcashEnabled ?? false);
    setJazzcashAccountName(ps?.jazzcashAccountName || '');
    setJazzcashAccountNumber(ps?.jazzcashAccountNumber || '');
    setJazzcashInstructions(ps?.jazzcashInstructions || '');
    setJazzcashQrUrl(ps?.jazzcashQrUrl || '');

    setBankTransferEnabled(ps?.bankTransferEnabled ?? false);
    setBankName(ps?.bankName || '');
    setAccountHolderName(ps?.accountHolderName || '');
    setAccountNumberOrIban(ps?.accountNumberOrIban || '');
    setBankBranch(ps?.bankBranch || '');
    setBankInstructions(ps?.bankInstructions || '');

    setQrPaymentEnabled(ps?.qrPaymentEnabled ?? false);
    setQrAccountName(ps?.qrAccountName || '');
    setQrCodeUrl(ps?.qrCodeUrl || '');
    setQrInstructions(ps?.qrInstructions || '');

    setCardEnabled(ps?.cardEnabled ?? false);

    const ds = activeRestaurant.deliverySettings;
    setDeliveryEnabled(ds?.deliveryEnabled ?? true);
    setFixedFee(ds?.fixedFee ?? 200);
    setFreeDeliveryThreshold(ds?.freeDeliveryThreshold ?? 3000);
    setMinOrderAmount(ds?.minOrderAmount ?? 0);
    setDeliveryEtaMin(ds?.deliveryEtaMin ?? 20);
    setDeliveryEtaMax(ds?.deliveryEtaMax ?? 35);
    setPrepWorkloadBufferMin(ds?.prepWorkloadBufferMin ?? 5);
    setServiceAreas(ds?.serviceAreas || '');
  }, [activeRestaurant]);

  if (!activeRestaurant) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (easypaisaEnabled && (!easypaisaAccountName.trim() || !easypaisaAccountNumber.trim())) {
      toast('Enter Easypaisa account holder name and account number before enabling it.', 'error');
      return;
    }
    if (jazzcashEnabled && (!jazzcashAccountName.trim() || !jazzcashAccountNumber.trim())) {
      toast('Enter JazzCash account holder name and account number before enabling it.', 'error');
      return;
    }
    if (bankTransferEnabled && (!bankName.trim() || !accountHolderName.trim() || !accountNumberOrIban.trim())) {
      toast('Enter bank name, account title, and account number / IBAN before enabling Bank Transfer.', 'error');
      return;
    }
    if (qrPaymentEnabled && (!qrCodeUrl.trim() || !qrAccountName.trim())) {
      toast('Upload a QR code image and enter receiver name before enabling QR Code Payment.', 'error');
      return;
    }
    if (!cashEnabled && !easypaisaEnabled && !jazzcashEnabled && !bankTransferEnabled && !qrPaymentEnabled && !cardEnabled) {
      toast('Enable at least one payment method so customers can check out.', 'error');
      return;
    }

    setBusy(true);
    try {
      const paymentSettings: PaymentSettings = {
        cashEnabled,
        easypaisaEnabled,
        ...(easypaisaAccountName.trim() ? { easypaisaAccountName: easypaisaAccountName.trim().slice(0, 120) } : {}),
        ...(easypaisaAccountNumber.trim() ? { easypaisaAccountNumber: easypaisaAccountNumber.trim().slice(0, 40) } : {}),
        ...(easypaisaInstructions.trim() ? { easypaisaInstructions: easypaisaInstructions.trim().slice(0, 400) } : {}),
        ...(easypaisaQrUrl ? { easypaisaQrUrl } : {}),
        jazzcashEnabled,
        ...(jazzcashAccountName.trim() ? { jazzcashAccountName: jazzcashAccountName.trim().slice(0, 120) } : {}),
        ...(jazzcashAccountNumber.trim() ? { jazzcashAccountNumber: jazzcashAccountNumber.trim().slice(0, 40) } : {}),
        ...(jazzcashInstructions.trim() ? { jazzcashInstructions: jazzcashInstructions.trim().slice(0, 400) } : {}),
        ...(jazzcashQrUrl ? { jazzcashQrUrl } : {}),
        bankTransferEnabled,
        ...(bankName.trim() ? { bankName: bankName.trim().slice(0, 100) } : {}),
        ...(accountHolderName.trim() ? { accountHolderName: accountHolderName.trim().slice(0, 120) } : {}),
        ...(accountNumberOrIban.trim() ? { accountNumberOrIban: accountNumberOrIban.trim().slice(0, 80) } : {}),
        ...(bankBranch.trim() ? { bankBranch: bankBranch.trim().slice(0, 120) } : {}),
        ...(bankInstructions.trim() ? { bankInstructions: bankInstructions.trim().slice(0, 400) } : {}),
        qrPaymentEnabled,
        ...(qrAccountName.trim() ? { qrAccountName: qrAccountName.trim().slice(0, 120) } : {}),
        ...(qrCodeUrl ? { qrCodeUrl } : {}),
        ...(qrInstructions.trim() ? { qrInstructions: qrInstructions.trim().slice(0, 400) } : {}),
        onlinePaymentEnabled: false,
        cardEnabled,
        cardGatewayConnected: false,
      };
      const safeEtaMin = Math.max(5, Math.min(240, Math.round(Number(deliveryEtaMin) || 20)));
      const safeEtaMax = Math.max(safeEtaMin + 5, Math.min(360, Math.round(Number(deliveryEtaMax) || 35)));
      const deliverySettings: DeliverySettings = {
        deliveryEnabled,
        fixedFee: Math.max(0, Math.round(Number(fixedFee) || 0)),
        freeDeliveryThreshold: Math.max(0, Math.round(Number(freeDeliveryThreshold) || 0)),
        minOrderAmount: Math.max(0, Math.round(Number(minOrderAmount) || 0)),
        deliveryEtaMin: safeEtaMin,
        deliveryEtaMax: safeEtaMax,
        prepWorkloadBufferMin: Math.max(0, Math.min(180, Math.round(Number(prepWorkloadBufferMin) || 0))),
        ...(serviceAreas.trim() ? { serviceAreas: serviceAreas.trim().slice(0, 400) } : {}),
      };

      await updateDoc(doc(db, 'restaurants', activeRestaurant.id), {
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        currency: currency.trim().toUpperCase(),
        taxRate: Math.max(0, Math.min(50, Number(taxRate))),
        operatingHours: operatingHours.trim(),
        onlineOrderingEnabled: onlineOrdering,
        reservationsEnabled,
        paymentSettings,
        deliverySettings,
        updatedAt: serverTimestamp(),
      });
      await syncPublicMenu(activeRestaurant.id);
      await refreshRestaurants();
      toast('Settings saved & QR menu synced.', 'success');
    } catch (err) {
      console.error(err);
      toast('Could not save settings. Check image sizes and Firestore permissions.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1A1A2E]">
          Restaurant Settings
        </h1>
        <p className="text-xs text-[#5D6078]">
          Configure branding, tax rate, isolated payment methods, delivery fees, ETA windows, and channels
        </p>
      </div>

      <form onSubmit={save} className="space-y-6">
        {/* Core profile */}
        <div className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-extrabold text-[#1A1A2E]">Profile &amp; Channels</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold">Restaurant Name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Phone (WhatsApp)</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Address</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold">Currency</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
                <option value="PKR">PKR (Rs)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AED">AED</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Tax Rate (%)</span>
              <input type="number" min={0} max={50} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Display Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ur')} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-sm">
                <option value="en">English</option>
                <option value="ur">English + اردو (Urdu)</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Operating Hours</span>
            <input value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={onlineOrdering} onChange={(e) => setOnlineOrdering(e.target.checked)} />
              Enable QR &amp; Online Ordering
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={reservationsEnabled} onChange={(e) => setReservationsEnabled(e.target.checked)} />
              Enable Table Reservations
            </label>
          </div>
        </div>

        {/* Configurable Online Payment Methods */}
        <div className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#1A1A2E]">Payment Methods</h2>
            <p className="text-xs text-[#5D6078]">
              Each restaurant configures its own accounts. Only enabled methods appear at checkout. Manual online payments always start as Pending Payment / Awaiting Verification until staff reviews and approves them.
            </p>
          </div>

          {/* A. Cash on Delivery */}
          <label className="flex items-start gap-3 rounded-2xl border border-[#E7E7F2] bg-[#FAF9FE] p-4 cursor-pointer">
            <input type="checkbox" checked={cashEnabled} onChange={(e) => setCashEnabled(e.target.checked)} className="mt-0.5" />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                <Banknote className="h-4 w-4 text-[#1F7A3E]" /> A. Cash on Delivery / Counter
              </p>
              <p className="mt-0.5 text-[11px] text-[#5D6078]">Customer pays cash upon delivery, takeaway pickup, or table service.</p>
            </div>
          </label>

          {/* B. Easypaisa */}
          <div className="rounded-2xl border border-[#E7E7F2] bg-[#FAF9FE] p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={easypaisaEnabled} onChange={(e) => setEasypaisaEnabled(e.target.checked)} className="mt-0.5" />
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                  <Smartphone className="h-4 w-4 text-[#1F7A3E]" /> B. Easypaisa
                </p>
                <p className="mt-0.5 text-[11px] text-[#5D6078]">Show your Easypaisa account &amp; collect transaction ID or receipt screenshot.</p>
              </div>
            </label>
            {easypaisaEnabled && (
              <div className="space-y-3 border-t border-[#EAE9F4] pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold">Account Holder Name *</span>
                    <input value={easypaisaAccountName} onChange={(e) => setEasypaisaAccountName(e.target.value)} placeholder="e.g. Ayesha Malik" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold">Easypaisa Account Number *</span>
                    <input value={easypaisaAccountNumber} onChange={(e) => setEasypaisaAccountNumber(e.target.value)} placeholder="03XX-XXXXXXX" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 font-mono text-xs" />
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11px] font-semibold">Payment Instructions (optional)</span>
                  <input value={easypaisaInstructions} onChange={(e) => setEasypaisaInstructions(e.target.value)} placeholder="Send exact order total and upload screenshot." className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </label>
                <QrImageUploader
                  label="Easypaisa QR Code (optional)"
                  value={easypaisaQrUrl}
                  onChange={setEasypaisaQrUrl}
                  onError={(m) => toast(m, 'error')}
                />
              </div>
            )}
          </div>

          {/* C. JazzCash */}
          <div className="rounded-2xl border border-[#E7E7F2] bg-[#FAF9FE] p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={jazzcashEnabled} onChange={(e) => setJazzcashEnabled(e.target.checked)} className="mt-0.5" />
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                  <Smartphone className="h-4 w-4 text-[#B83268]" /> C. JazzCash
                </p>
                <p className="mt-0.5 text-[11px] text-[#5D6078]">Show your JazzCash account &amp; collect transaction ID or receipt screenshot.</p>
              </div>
            </label>
            {jazzcashEnabled && (
              <div className="space-y-3 border-t border-[#EAE9F4] pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold">Account Holder Name *</span>
                    <input value={jazzcashAccountName} onChange={(e) => setJazzcashAccountName(e.target.value)} placeholder="e.g. Olive Kitchen" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold">JazzCash Account Number *</span>
                    <input value={jazzcashAccountNumber} onChange={(e) => setJazzcashAccountNumber(e.target.value)} placeholder="03XX-XXXXXXX" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 font-mono text-xs" />
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11px] font-semibold">Payment Instructions (optional)</span>
                  <input value={jazzcashInstructions} onChange={(e) => setJazzcashInstructions(e.target.value)} placeholder="Send exact order total and attach screenshot." className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </label>
                <QrImageUploader
                  label="JazzCash QR Code (optional)"
                  value={jazzcashQrUrl}
                  onChange={setJazzcashQrUrl}
                  onError={(m) => toast(m, 'error')}
                />
              </div>
            )}
          </div>

          {/* D. Bank Transfer */}
          <div className="rounded-2xl border border-[#E7E7F2] bg-[#FAF9FE] p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={bankTransferEnabled} onChange={(e) => setBankTransferEnabled(e.target.checked)} className="mt-0.5" />
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                  <Building2 className="h-4 w-4 text-[#4E46C6]" /> D. Bank Transfer
                </p>
                <p className="mt-0.5 text-[11px] text-[#5D6078]">Show your bank account title, IBAN, and branch details for direct transfer.</p>
              </div>
            </label>
            {bankTransferEnabled && (
              <div className="space-y-3 border-t border-[#EAE9F4] pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold">Bank Name *</span>
                    <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. Meezan Bank" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold">Account Title *</span>
                    <input value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} placeholder="e.g. Olive & Ember Kitchen" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold">Account Number / IBAN *</span>
                    <input value={accountNumberOrIban} onChange={(e) => setAccountNumberOrIban(e.target.value)} placeholder="PK00 MEZN 0000 0000 0000 0000" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 font-mono text-xs" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold">Branch Details (optional)</span>
                    <input value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} placeholder="e.g. Gulberg III Branch, Lahore" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11px] font-semibold">Payment Instructions (optional)</span>
                  <input value={bankInstructions} onChange={(e) => setBankInstructions(e.target.value)} placeholder="Transfer exact amount and upload receipt screenshot." className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </label>
              </div>
            )}
          </div>

          {/* E. QR Code Payment */}
          <div className="rounded-2xl border border-[#E7E7F2] bg-[#FAF9FE] p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={qrPaymentEnabled} onChange={(e) => setQrPaymentEnabled(e.target.checked)} className="mt-0.5" />
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                  <QrCode className="h-4 w-4 text-[#655BD6]" /> E. QR Code Payment
                </p>
                <p className="mt-0.5 text-[11px] text-[#5D6078]">Display a universal Raast / bank / wallet QR code for customers to scan and pay.</p>
              </div>
            </label>
            {qrPaymentEnabled && (
              <div className="space-y-3 border-t border-[#EAE9F4] pt-3">
                <label className="block">
                  <span className="text-[11px] font-semibold">Receiver / Account Name *</span>
                  <input value={qrAccountName} onChange={(e) => setQrAccountName(e.target.value)} placeholder="e.g. Olive & Ember Kitchen" className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </label>
                <QrImageUploader
                  label="Payment QR Code Image *"
                  value={qrCodeUrl}
                  onChange={setQrCodeUrl}
                  onError={(m) => toast(m, 'error')}
                />
                <label className="block">
                  <span className="text-[11px] font-semibold">Payment Instructions (optional)</span>
                  <input value={qrInstructions} onChange={(e) => setQrInstructions(e.target.value)} placeholder="Scan with any Raast / banking app and attach receipt." className="mt-1 min-h-[38px] w-full rounded-xl border border-[#E7E7F2] bg-white px-3 text-xs" />
                </label>
              </div>
            )}
          </div>

          {/* F. Card / Payment Gateway */}
          <div className="rounded-2xl border border-[#EAE9F4] bg-[#F8F8FB] p-4 space-y-2.5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={cardEnabled} onChange={(e) => setCardEnabled(e.target.checked)} className="mt-0.5" />
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A2E]">
                  <CreditCard className="h-4 w-4 text-[#5D6078]" /> F. Card on Delivery / Counter (Physical POS)
                </p>
                <p className="mt-0.5 text-[11px] text-[#5D6078]">Driver or counter brings a card machine. No raw card details are ever collected in the browser.</p>
              </div>
            </label>
            <div className="flex items-start gap-2 rounded-xl bg-[#FEF7E0] px-3 py-2 text-[11px] text-[#9C6500]">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>Online Card Gateway: Not Connected.</strong> Live automated card charging (e.g. Stripe / PayFast / Safepay) requires server-side API credentials &amp; webhook verification and is disabled until configured.
              </span>
            </div>
          </div>

          <p className="text-[11px] text-[#5D6078]">
            QR images are automatically optimized and stored securely in Firestore. For high-resolution long-term storage, enable Firebase Storage and deploy <span className="font-mono">storage.rules</span>.
          </p>
        </div>

        {/* Delivery Charges & ETA */}
        <div className="rounded-3xl border border-[#E7E7F2] bg-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-extrabold text-[#1A1A2E]">
                <Truck className="h-4 w-4 text-[#7E75E6]" /> Delivery Charges &amp; ETA Window
              </h2>
              <p className="text-xs text-[#5D6078]">
                Configure fees, free-delivery threshold, minimum order, and realistic prep + rider time ranges.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-[#1A1A2E] shrink-0">
              <input type="checkbox" checked={deliveryEnabled} onChange={(e) => setDeliveryEnabled(e.target.checked)} />
              Delivery Active
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold">Fixed Delivery Fee ({currency})</span>
              <input type="number" min={0} value={fixedFee} onChange={(e) => setFixedFee(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Free Delivery Above (0 = off)</span>
              <input type="number" min={0} value={freeDeliveryThreshold} onChange={(e) => setFreeDeliveryThreshold(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Min Order Amount (0 = none)</span>
              <input type="number" min={0} value={minOrderAmount} onChange={(e) => setMinOrderAmount(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold">Rider Travel Min (mins)</span>
              <input type="number" min={5} max={240} value={deliveryEtaMin} onChange={(e) => setDeliveryEtaMin(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Rider Travel Max (mins)</span>
              <input type="number" min={10} max={360} value={deliveryEtaMax} onChange={(e) => setDeliveryEtaMax(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Kitchen Workload Buffer (mins)</span>
              <input type="number" min={0} max={180} value={prepWorkloadBufferMin} onChange={(e) => setPrepWorkloadBufferMin(Number(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 font-mono text-sm" />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Delivery Service Areas</span>
            <input value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} placeholder="e.g. Gulberg, DHA Phase 1–6, Model Town, Garden Town" className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E7E7F2] px-3 text-sm" />
          </label>
        </div>

        <button type="submit" disabled={busy} className="btn-press min-h-[46px] rounded-2xl bg-[#6E64E6] px-6 text-sm font-bold text-white hover:bg-[#5A50D4] disabled:opacity-60">
          {busy ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {(isSuperAdmin || activeRole === 'owner') && (
        <div className="rounded-3xl border border-[#DCD8FC] bg-[#F5F4FC] p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAE7FD] text-[#655BD6]">
              <Database className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold text-[#1B1B2F]">
                Client Showcase Dataset (Olive &amp; Ember Kitchen)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5F627A]">
                Populate this workspace (<span className="font-mono font-semibold text-[#1B1B2F]">{activeRestaurant.id}</span>) with
                8 categories, 32 menu items, 23 ingredients (with low-stock alerts &amp; recipes), 30 orders,
                18 customers with matched loyalty balances, 10 tables, 10 non-overlapping reservations,
                18 expenses, and 2 live QR tracking links. Existing non-demo records are preserved.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={seeding}
              onClick={() => setConfirmSeedOpen(true)}
              className="btn-press inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-[#7E75E6] px-4 text-xs font-bold text-white shadow-soft hover:bg-[#655BD6] disabled:opacity-60"
            >
              {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {seeding ? 'Populating Showcase Data...' : 'Populate / Refresh Showcase Data'}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-3xl bg-[#E9F7EC] p-5 flex items-start gap-3">
        <MessageCircle className="h-5 w-5 text-[#1F7A3E] shrink-0 mt-0.5" />
        <div className="text-xs text-[#1B4332] leading-relaxed">
          <p className="font-bold">WhatsApp Integration Status</p>
          <p className="mt-1">
            Click-to-chat WhatsApp order summaries and guest outreach links are live across POS, Orders, Customers, and the Public QR Menu. Automated server-side WhatsApp messages require connecting an official WhatsApp Business Cloud API token in a future server deployment.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSeedOpen}
        onClose={() => setConfirmSeedOpen(false)}
        onConfirm={async () => {
          setConfirmSeedOpen(false);
          await resetDemoData();
        }}
        title="Populate Olive & Ember Kitchen Showcase Data?"
        description="This uses deterministic demo IDs to add or refresh 32 dishes, 23 ingredients, 30 orders, 18 customers, 10 reservations, and 18 expenses in Firestore without deleting your real non-demo records."
        confirmLabel="Populate Showcase Data"
        cancelLabel="Cancel"
        tone="primary"
        busy={seeding}
      />
    </div>
  );
};
