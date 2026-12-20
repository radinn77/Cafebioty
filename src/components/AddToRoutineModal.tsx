import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';

interface CatalogProduct {
  id: number;
  nameEn: string;
  nameFa: string;
  category: string;
  imageUrl: string;
  intendedConcerns: string[];
  applicationMethodEn: string;
  applicationMethodFa: string;
  isAvailable: boolean;
}

interface AddToRoutineModalProps {
  open: boolean;
  onClose: () => void;
}

export const AddToRoutineModal: React.FC<AddToRoutineModalProps> = ({ open, onClose }) => {
  const { isAuthenticated, language, showToast } = useApp();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [period, setPeriod] = useState<'morning' | 'evening'>('morning');

  const { data: products = [] } = useQuery<CatalogProduct[]>({
    queryKey: ['products'],
    queryFn: () => apiFetch<CatalogProduct[]>('/api/products'),
    enabled: open,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.nameEn.toLowerCase().includes(q) ||
        p.nameFa.includes(search) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search]);

  const addMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ alreadyExists?: boolean }>('/api/routines/add-product', {
        method: 'POST',
        body: JSON.stringify({ productId: selectedId, period }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      showToast(
        res.alreadyExists
          ? language === 'fa'
            ? 'این محصول هم‌اکنون در این نوبت روتین وجود دارد'
            : 'Already in this routine period'
          : language === 'fa'
          ? 'محصول با موفقیت به روتین اضافه شد'
          : 'Added to your routine'
      );
      onClose();
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4">
      <div className="w-full max-w-md max-h-[90vh] flex flex-col rounded-[28px] glass-panel p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={onClose}
            aria-label="Back"
            className="w-10 h-10 flex items-center justify-center rounded-full glass-sub active:scale-95 transition-transform cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <h2 className="text-base font-bold">
            {language === 'fa' ? 'افزودن محصول به روتین' : 'Add Product'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-transform cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-4" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={language === 'fa' ? 'جستجو' : 'Search'}
            className="w-full min-h-[42px] rounded-full glass-sub ps-10 pe-10 text-sm focus:outline-none"
          />
          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 end-4 rtl:rotate-180" />
        </div>

        {/* Soft Rose Pink Tab Switcher */}
        <div className="flex gap-1.5 p-1 rounded-full glass-sub mb-3">
          {(['morning', 'evening'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`flex-1 min-h-[36px] rounded-full text-xs font-semibold transition-all cursor-pointer ${
                period === p
                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/20'
                  : 'text-[#C8537A] dark:text-[#F2A0BA]'
              }`}
            >
              {p === 'morning'
                ? language === 'fa'
                  ? 'روتین صبح'
                  : 'Morning'
                : language === 'fa'
                ? 'روتین شب'
                : 'Evening'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pe-0.5">
          {filtered.map((prod) => {
            const active = selectedId === prod.id;
            return (
              <button
                key={prod.id}
                onClick={() => setSelectedId(prod.id)}
                className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-start transition-all cursor-pointer border ${
                  active
                    ? 'bg-[#E27396]/12 border-[#E27396]/60'
                    : 'glass-sub hover:opacity-90'
                }`}
              >
                <img
                  src={prod.imageUrl}
                  alt={language === 'fa' ? prod.nameFa : prod.nameEn}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {language === 'fa' ? prod.nameFa : prod.nameEn}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {language === 'fa' ? prod.applicationMethodFa : prod.applicationMethodEn}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 rtl:rotate-180" />
              </button>
            );
          })}
        </div>

        <button
          disabled={!selectedId || addMutation.isPending}
          onClick={() => {
            if (!isAuthenticated) {
              showToast(
                language === 'fa'
                  ? 'ابتدا از بخش پروفایل وارد حساب خود شوید'
                  : 'Please sign in first from Profile'
              );
              return;
            }
            addMutation.mutate();
          }}
          className="mt-4 w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white px-5 flex items-center justify-between text-sm font-semibold shadow-md shadow-[#E27396]/22 transition-all active:scale-[0.97] disabled:opacity-45 cursor-pointer"
        >
          <span className="mx-auto">
            {language === 'fa' ? 'افزودن به روتین' : 'Add to Routine'}
          </span>
          <ChevronRight className="w-4 h-4 rtl:rotate-180" />
        </button>
      </div>
    </div>
  );
};
