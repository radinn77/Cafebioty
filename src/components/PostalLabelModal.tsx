import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Edit3, MapPin, Package, Phone, Printer, Save, Scissors, X } from 'lucide-react';
import { acquireScrollLock } from '../lib/scrollLock';
import { formatNumber } from '../i18n/translations';
import { toDigitsOnly, toTelValue } from '../lib/digits';
import type { AdminSenderInfo } from '../lib/storefrontDefaults';
import { BrandLogo } from './BrandLogo';

export interface PrintableOrderData {
  id: number;
  orderNumber: string;
  totalUsd: number;
  totalIrr?: number;
  subtotalIrr?: number;
  discountIrr?: number;
  shippingFeeIrr?: number;
  promoCode?: string | null;
  freeShippingApplied?: boolean;
  paymentMethod?: string;
  paymentStatus?: string;
  zarinpalRefId?: string | null;
  status: string;
  items?: Array<{
    productId: number;
    nameEn?: string;
    nameFa?: string;
    variantLabel?: string;
    quantity: number;
    unitPriceIrr?: number;
    unitIrr?: number;
    unitPriceUsd?: number;
    unitUsd?: number;
  }>;
  shippingDetails?: {
    fullName?: string;
    phone?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    trackingCode?: string;
  };
  createdAt: string;
}

interface PostalLabelModalProps {
  order: PrintableOrderData | null;
  senderInfo: AdminSenderInfo;
  language: 'en' | 'fa';
  onClose: () => void;
  onSaveSenderInfo: (next: AdminSenderInfo) => Promise<void>;
  savingSender?: boolean;
}

const TOMAN_PER_USD_CENT = 680;

export const PostalLabelModal: React.FC<PostalLabelModalProps> = ({
  order,
  senderInfo,
  language,
  onClose,
  onSaveSenderInfo,
  savingSender = false,
}) => {
  const [printMode, setPrintMode] = useState<'full' | 'label-only'>('full');
  const [editingSender, setEditingSender] = useState(false);
  const [senderDraft, setSenderDraft] = useState<AdminSenderInfo>(senderInfo);

  useEffect(() => {
    setSenderDraft(senderInfo);
  }, [senderInfo]);

  useEffect(() => {
    if (!order) return;
    document.body.classList.add('printing-postal-label');
    const release = acquireScrollLock();
    return () => {
      document.body.classList.remove('printing-postal-label');
      release();
    };
  }, [order]);

  if (!order || typeof document === 'undefined') return null;

  const isFa = language === 'fa';
  const totalIrr =
    order.totalIrr && order.totalIrr > 0
      ? order.totalIrr
      : order.totalUsd * TOMAN_PER_USD_CENT;
  const subtotalIrr =
    order.subtotalIrr && order.subtotalIrr > 0
      ? order.subtotalIrr
      : Math.max(0, totalIrr - (order.shippingFeeIrr || 0) + (order.discountIrr || 0));
  const shippingIrr = order.freeShippingApplied ? 0 : order.shippingFeeIrr || 0;
  const discountIrr = order.discountIrr || 0;

  const missingSender = !senderInfo.senderAddress.trim() || !senderInfo.senderPhone.trim();

  const handleSaveInlineSender = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSenderInfo(senderDraft);
    setEditingSender(false);
  };

  return createPortal(
    <div
      id="cafebioty-postal-print-portal"
      dir={isFa ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-md flex flex-col items-center justify-start sm:justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl space-y-3 my-auto"
      >
        {/* Screen-only Action Toolbar */}
        <div className="print:hidden rounded-2xl bg-white/95 border border-[#E27396]/25 px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPrintMode('full')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold cursor-pointer transition-all ${
                printMode === 'full'
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                  : 'bg-[#FAF7FA] text-[#5C3848] border border-black/10'
              }`}
            >
              {isFa ? 'برچسب پستی + فاکتور اقلام' : 'Postal Label + Invoice'}
            </button>
            <button
              type="button"
              onClick={() => setPrintMode('label-only')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold cursor-pointer transition-all ${
                printMode === 'label-only'
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                  : 'bg-[#FAF7FA] text-[#5C3848] border border-black/10'
              }`}
            >
              {isFa ? 'فقط برچسب روی بسته' : 'Sticker Only'}
            </button>
            <button
              type="button"
              onClick={() => setEditingSender((v) => !v)}
              className="min-h-[34px] px-3 rounded-full text-xs font-bold bg-[#FAF7FA] text-[#1A0F15] border border-black/15 inline-flex items-center gap-1.5 cursor-pointer hover:border-[#E27396]"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#D45D83]" />
              <span>{isFa ? 'ویرایش آدرس و شماره من' : 'Edit My Sender Info'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-[#E27396]/25 cursor-pointer active:scale-95 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>{isFa ? 'چاپ برگه پست / PDF' : 'Print Postal Label'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="w-9 h-9 rounded-full bg-[#FAF7FA] border border-black/10 flex items-center justify-center cursor-pointer hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Inline Sender Edit Form (Hidden on Print) */}
        {(editingSender || missingSender) && (
          <form
            onSubmit={handleSaveInlineSender}
            className="print:hidden rounded-2xl bg-white/95 border border-amber-400/50 p-4 shadow-md space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-extrabold text-[#1A0F15] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#D45D83]" />
                {missingSender
                  ? isFa
                    ? 'اطلاعات فرستنده (آدرس و شماره تماس شما) را تکمیل کنید تا روی بسته چاپ شود:'
                    : 'Enter your sender address & phone number for the postal label:'
                  : isFa
                  ? 'ویرایش مشخصات فرستنده (آدرس و شماره تماس من)'
                  : 'Edit Sender Address & Phone'}
              </p>
              {editingSender && !missingSender && (
                <button
                  type="button"
                  onClick={() => setEditingSender(false)}
                  className="text-[11px] font-bold text-[#5C3848] cursor-pointer"
                >
                  {isFa ? 'بستن' : 'Hide'}
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isFa ? 'نام فرستنده / فروشگاه' : 'Sender / Store Name'}
                </label>
                <input
                  required
                  value={senderDraft.senderName}
                  onChange={(e) => setSenderDraft({ ...senderDraft, senderName: e.target.value })}
                  placeholder="cafebioty"
                  className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs bg-[#FAF7FA]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isFa ? 'شماره تماس من (فرستنده)' : 'My Phone'}
                </label>
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={senderDraft.senderPhone}
                  onChange={(e) =>
                    setSenderDraft({ ...senderDraft, senderPhone: toTelValue(e.target.value) })
                  }
                  placeholder="09120000000"
                  className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono bg-[#FAF7FA]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isFa ? 'شهر مبدا' : 'Origin City'}
                </label>
                <input
                  value={senderDraft.senderCity}
                  onChange={(e) => setSenderDraft({ ...senderDraft, senderCity: e.target.value })}
                  placeholder={isFa ? 'مثلاً تهران' : 'e.g. Tehran'}
                  className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs bg-[#FAF7FA]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isFa ? 'کد پستی فرستنده' : 'Sender Postal Code'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={senderDraft.senderPostalCode}
                  onChange={(e) =>
                    setSenderDraft({
                      ...senderDraft,
                      senderPostalCode: toDigitsOnly(e.target.value, 20),
                    })
                  }
                  placeholder="1234567890"
                  className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono bg-[#FAF7FA]"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <div className="flex-1">
                <label className="block text-[11px] font-bold mb-1">
                  {isFa ? 'آدرس کامل من (فرستنده)' : 'My Full Sender Address'}
                </label>
                <input
                  required
                  value={senderDraft.senderAddress}
                  onChange={(e) =>
                    setSenderDraft({ ...senderDraft, senderAddress: e.target.value })
                  }
                  placeholder={
                    isFa
                      ? 'استان، شهر، خیابان، کوچه، پلاک، واحد…'
                      : 'Full dispatch street address…'
                  }
                  className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs bg-[#FAF7FA]"
                />
              </div>
              <button
                type="submit"
                disabled={savingSender}
                className="min-h-[36px] px-4 rounded-xl bg-[#1A0F15] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSender ? '...' : isFa ? 'ذخیره آدرس و شماره من' : 'Save Sender Info'}</span>
              </button>
            </div>
          </form>
        )}

        {/* ================= PRINTABLE POSTAL STICKER & INVOICE SHEET ================= */}
        <div
          id="cafebioty-postal-print-sheet"
          className="bg-white text-black rounded-2xl border-2 border-black p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
        >
          {/* Sheet Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black">
            <div className="flex items-center gap-3">
              <BrandLogo size="sm" layout="icon" shape="circle" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-['Plus_Jakarta_Sans',sans-serif] font-bold text-base lowercase tracking-[0.12em]">
                    cafebioty
                  </span>
                  <span className="text-black/40">|</span>
                  <span className="font-extrabold text-sm">
                    {isFa ? 'برگه ارسال پستی مرسوله (اداره پست)' : 'POSTAL SHIPPING LABEL'}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-700 mt-0.5 tabular-nums">
                  {isFa ? 'تاریخ ثبت سفارش:' : 'Order Date:'}{' '}
                  {new Date(order.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                  {order.zarinpalRefId ? ` · کد پیگیری پرداخت: ${order.zarinpalRefId}` : ''}
                </p>
              </div>
            </div>

            <div className="text-end space-y-1">
              <div className="border-2 border-black px-3 py-1 rounded-lg inline-block">
                <p className="text-[10px] font-bold text-neutral-600">
                  {isFa ? 'شماره سفارش' : 'ORDER NO.'}
                </p>
                <p dir="ltr" className="font-mono font-black text-base tracking-wider">
                  {order.orderNumber}
                </p>
              </div>
              <p className="text-[10px] font-bold">
                {order.paymentStatus === 'paid'
                  ? isFa
                    ? '✓ پرداخت کامل تایید شده'
                    : '✓ PAYMENT VERIFIED'
                  : isFa
                  ? 'در انتظار تایید پرداخت'
                  : 'PAYMENT PENDING'}
              </p>
            </div>
          </div>

          {/* Sender vs. Recipient Postal Sticker Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* SENDER BOX (FROM ME) */}
            <div className="rounded-xl border border-black p-3.5 space-y-2 bg-neutral-50/70">
              <div className="flex items-center justify-between border-b border-black/25 pb-1.5">
                <span className="font-black text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  {isFa ? 'مشخصات فرستنده (از طرف):' : 'FROM (SENDER):'}
                </span>
                {senderInfo.senderCity && (
                  <span className="text-[11px] font-bold">{senderInfo.senderCity}</span>
                )}
              </div>

              <div className="space-y-1.5 leading-relaxed">
                <p className="text-sm font-extrabold">{senderInfo.senderName || 'cafebioty'}</p>
                <p className="flex items-center gap-1.5 font-bold">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'تلفن:' : 'Tel:'}</span>
                  <span dir="ltr" className="font-mono text-[13px]">
                    {senderInfo.senderPhone || (isFa ? '— (تنظیم نشده)' : '— (Not set)')}
                  </span>
                </p>
                <p>
                  <span className="font-bold">{isFa ? 'نشانی فرستنده:' : 'Address:'} </span>
                  <span>
                    {senderInfo.senderAddress ||
                      (isFa ? 'لطفاً آدرس فرستنده را از پنل ثبت کنید.' : 'Please set sender address.')}
                  </span>
                </p>
                {senderInfo.senderPostalCode && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="font-bold">{isFa ? 'کد پستی فرستنده:' : 'Postal Code:'}</span>
                    <span
                      dir="ltr"
                      className="font-mono font-extrabold text-xs border border-black px-2 py-0.5 rounded bg-white"
                    >
                      {senderInfo.senderPostalCode}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* RECIPIENT BOX (TO CUSTOMER) */}
            <div className="rounded-xl border-2 border-black p-3.5 space-y-2 bg-white">
              <div className="flex items-center justify-between border-b-2 border-black/30 pb-1.5">
                <span className="font-black text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {isFa ? 'مشخصات گیرنده (تحویل به):' : 'TO (RECIPIENT):'}
                </span>
                {order.shippingDetails?.city && (
                  <span className="text-xs font-black border border-black px-2 py-0.5 rounded">
                    {order.shippingDetails.city}
                  </span>
                )}
              </div>

              <div className="space-y-1.5 leading-relaxed">
                <p className="text-sm font-black">
                  {order.shippingDetails?.fullName || (isFa ? 'مشتری فروشگاه' : 'Customer')}
                </p>
                <p className="flex items-center gap-1.5 font-extrabold">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'شماره تماس:' : 'Mobile:'}</span>
                  <span dir="ltr" className="font-mono text-sm">
                    {order.shippingDetails?.phone || '—'}
                  </span>
                </p>
                <p className="text-[12.5px]">
                  <span className="font-bold">{isFa ? 'نشانی دقیق:' : 'Address:'} </span>
                  <span className="font-semibold">{order.shippingDetails?.address || '—'}</span>
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-black/30 mt-1">
                  <span className="font-black text-xs">
                    {isFa ? 'کد پستی گیرنده:' : 'POSTAL CODE:'}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono font-black text-base tracking-[0.14em] border-2 border-black px-3 py-0.5 rounded bg-neutral-50"
                  >
                    {order.shippingDetails?.postalCode || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {order.shippingDetails?.trackingCode && (
            <div className="rounded-lg border border-black px-3 py-2 flex items-center justify-between bg-neutral-50">
              <span className="font-bold">
                {isFa ? 'کد رهگیری مرسوله پستی:' : 'Postal Tracking Code:'}
              </span>
              <span dir="ltr" className="font-mono font-black text-sm tracking-wider">
                {order.shippingDetails.trackingCode}
              </span>
            </div>
          )}

          {/* Optional Cut Line + Order Items Invoice */}
          {printMode === 'full' && (
            <>
              <div className="flex items-center gap-2 py-0.5 text-neutral-600">
                <Scissors className="w-3.5 h-3.5 shrink-0" />
                <div className="flex-1 border-t border-dashed border-black/50" />
                <span className="text-[10px] font-bold">
                  {isFa ? 'فاکتور اقلام داخل بسته' : 'PACKING SLIP & INVOICE'}
                </span>
                <div className="flex-1 border-t border-dashed border-black/50" />
              </div>

              <div className="border border-black rounded-xl overflow-hidden">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-neutral-100 border-b border-black font-bold">
                      <th className="py-1.5 px-2.5 text-start w-8">#</th>
                      <th className="py-1.5 px-2.5 text-start">
                        {isFa ? 'نام محصول / مشخصه' : 'Product'}
                      </th>
                      <th className="py-1.5 px-2.5 text-center w-16">{isFa ? 'تعداد' : 'Qty'}</th>
                      <th className="py-1.5 px-2.5 text-end w-28">{isFa ? 'مبلغ کل' : 'Amount'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items || []).map((item, idx) => {
                      const unitIrr =
                        item.unitPriceIrr && item.unitPriceIrr > 0
                          ? item.unitPriceIrr
                          : item.unitIrr && item.unitIrr > 0
                          ? item.unitIrr
                          : (item.unitPriceUsd || item.unitUsd || 0) * TOMAN_PER_USD_CENT;
                      const lineIrr = unitIrr * item.quantity;
                      return (
                        <tr key={`${item.productId}-${idx}`} className="border-b border-black/20 last:border-b-0">
                          <td className="py-1.5 px-2.5 tabular-nums font-bold">
                            {formatNumber(idx + 1, language)}
                          </td>
                          <td className="py-1.5 px-2.5 font-semibold">
                            <span>
                              {isFa ? item.nameFa || item.nameEn : item.nameEn || item.nameFa}
                            </span>
                            {item.variantLabel && (
                              <span className="text-neutral-600 ms-1.5">({item.variantLabel})</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-center tabular-nums font-bold">
                            ×{formatNumber(item.quantity, language)}
                          </td>
                          <td className="py-1.5 px-2.5 text-end tabular-nums font-bold">
                            {lineIrr > 0
                              ? `${formatNumber(lineIrr, language)} ${isFa ? 'تومان' : 'T'}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                <div className="text-neutral-700 space-x-3 space-x-reverse">
                  <span>
                    {isFa ? 'روش پرداخت:' : 'Payment:'}{' '}
                    <strong>
                      {order.paymentMethod === 'wallet'
                        ? isFa
                          ? 'کیف پول'
                          : 'Wallet'
                        : isFa
                        ? 'درگاه آنلاین زرین‌پال'
                        : 'Zarinpal Online'}
                    </strong>
                  </span>
                  {order.promoCode && (
                    <span>
                      · {isFa ? 'کد تخفیف:' : 'Promo:'} <strong dir="ltr">{order.promoCode}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span>
                    {isFa ? 'جمع کالاها:' : 'Subtotal:'}{' '}
                    <strong>{formatNumber(subtotalIrr, language)}</strong>
                  </span>
                  {discountIrr > 0 && (
                    <span>
                      {isFa ? 'تخفیف:' : 'Discount:'}{' '}
                      <strong>-{formatNumber(discountIrr, language)}</strong>
                    </span>
                  )}
                  <span>
                    {isFa ? 'هزینه پست:' : 'Shipping:'}{' '}
                    <strong>
                      {shippingIrr === 0
                        ? isFa
                          ? 'رایگان'
                          : 'Free'
                        : formatNumber(shippingIrr, language)}
                    </strong>
                  </span>
                  <span className="border border-black rounded px-2.5 py-0.5 bg-neutral-100 font-black text-xs">
                    {isFa ? 'مبلغ پرداخت‌شده:' : 'Total Paid:'}{' '}
                    {formatNumber(totalIrr, language)} {isFa ? 'تومان' : 'Toman'}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
