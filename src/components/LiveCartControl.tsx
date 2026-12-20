import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatNumber } from '../i18n/translations';
import { useLiveCart } from '../hooks/useLiveCart';

interface LiveCartControlProps {
  productId: number;
  variantLabel?: string;
  isAvailable: boolean;
  stock?: number;
  size?: 'compact' | 'default' | 'modal' | 'pill';
  buyLabel?: string;
  outOfStockLabel?: string;
  onRequireAuth: (fn: () => void) => void;
  className?: string;
}

export const LiveCartControl: React.FC<LiveCartControlProps> = ({
  productId,
  variantLabel = 'Standard',
  isAvailable,
  stock = 10,
  size = 'default',
  buyLabel,
  outOfStockLabel,
  onRequireAuth,
  className = '',
}) => {
  const { language, t } = useApp();
  const { getQty, increment, decrement } = useLiveCart();
  const qty = getQty(productId);
  const available = isAvailable && stock > 0;

  const stop = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  if (!available) {
    return (
      <button
        type="button"
        disabled
        className={`inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold opacity-45 cursor-not-allowed whitespace-nowrap ${
          size === 'compact'
            ? 'min-h-[32px] sm:min-h-[36px] px-2.5 text-[11px]'
            : size === 'modal'
            ? 'min-h-[42px] px-5 text-xs'
            : size === 'pill'
            ? 'min-h-[34px] px-3.5 text-[11px]'
            : 'min-h-[38px] px-4 text-xs'
        } ${className}`}
      >
        <span>{outOfStockLabel || t.products.outOfStock}</span>
      </button>
    );
  }

  const label =
    buyLabel ||
    (size === 'compact' || size === 'pill'
      ? language === 'fa'
        ? 'افزودن'
        : 'Add'
      : t.products.addToCart);

  if (qty === 0) {
    return (
      <motion.button
        key="buy-btn"
        type="button"
        whileTap={{ scale: 0.94 }}
        onPointerDown={stop}
        onTouchStart={stop}
        onTouchMove={stop}
        onTouchEnd={stop}
        onClick={(e) => {
          e.stopPropagation();
          onRequireAuth(() => increment(productId, variantLabel));
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white font-bold shadow-sm shadow-[#E27396]/22 cursor-pointer transition-all whitespace-nowrap ${
          size === 'compact'
            ? 'min-h-[32px] sm:min-h-[36px] px-2.5 text-[11px] sm:text-xs'
            : size === 'modal'
            ? 'min-h-[42px] px-5 text-xs shadow-md'
            : size === 'pill'
            ? 'min-h-[34px] px-3.5 text-[11px]'
            : 'min-h-[38px] px-3.5 sm:px-4 text-xs'
        } ${className}`}
      >
        <ShoppingBag
          className={size === 'compact' || size === 'pill' ? 'w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0' : 'w-3.5 h-3.5 shrink-0'}
        />
        <span className="truncate">{label}</span>
      </motion.button>
    );
  }

  const heightCls =
    size === 'compact'
      ? 'min-h-[32px] sm:min-h-[36px] text-[11px] sm:text-xs'
      : size === 'modal'
      ? 'min-h-[42px] text-xs'
      : size === 'pill'
      ? 'min-h-[34px] text-[11px]'
      : 'min-h-[38px] text-xs';

  const iconBtnCls =
    size === 'compact' || size === 'pill'
      ? 'w-7 h-7 sm:w-8 sm:h-8'
      : size === 'modal'
      ? 'w-9 h-9'
      : 'w-8 h-8';

  return (
    <div
      key="live-stepper"
      onPointerDown={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onClick={stop}
      className={`inline-flex items-center justify-between gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold shadow-md shadow-emerald-500/25 ring-1 ring-emerald-300/60 p-0.5 select-none ${heightCls} ${className}`}
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => onRequireAuth(() => decrement(productId, variantLabel))}
        aria-label={
          qty === 1
            ? language === 'fa'
              ? 'حذف از سبد خرید'
              : 'Remove from cart'
            : language === 'fa'
            ? 'کاهش تعداد'
            : 'Decrease quantity'
        }
        title={
          qty === 1
            ? language === 'fa'
              ? 'حذف از سبد'
              : 'Remove'
            : language === 'fa'
            ? 'کم کردن'
            : 'Decrease'
        }
        className={`${iconBtnCls} rounded-full bg-white/18 hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer shrink-0`}
      >
        {qty === 1 ? (
          <Trash2 className={size === 'compact' || size === 'pill' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        ) : (
          <Minus className={size === 'compact' || size === 'pill' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        )}
      </motion.button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={() => onRequireAuth(() => increment(productId, variantLabel))}
        className="flex-1 px-1.5 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap tabular-nums"
      >
        {size === 'modal' || size === 'default' ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
        ) : null}
        <span className="font-extrabold">{formatNumber(qty, language)}</span>
        {size === 'modal' && (
          <span className="text-[11px] font-semibold opacity-90">
            {language === 'fa' ? 'در سبد' : 'in bag'}
          </span>
        )}
      </motion.button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => onRequireAuth(() => increment(productId, variantLabel))}
        aria-label={language === 'fa' ? 'افزودن یک عدد دیگر' : 'Increase quantity'}
        className={`${iconBtnCls} rounded-full bg-white/18 hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer shrink-0`}
      >
        <Plus className={size === 'compact' || size === 'pill' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      </motion.button>
    </div>
  );
};
