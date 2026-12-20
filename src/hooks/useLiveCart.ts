import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';

export interface LiveCartProductSnapshot {
  id: number;
  nameEn: string;
  nameFa: string;
  brand: string;
  imageUrl: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
  stock: number;
}

export interface LiveCartRow {
  id: number;
  productId: number;
  variantLabel: string;
  quantity: number;
  product?: LiveCartProductSnapshot;
}

export function useLiveCart() {
  const { isAuthenticated, authUid, language, showToast } = useApp();
  const queryClient = useQueryClient();

  const { data: cartRows = [] } = useQuery<LiveCartRow[]>({
    queryKey: ['cart', authUid],
    queryFn: () => apiFetch<LiveCartRow[]>('/api/cart'),
    enabled: Boolean(isAuthenticated),
  });

  const qtyByProduct = useMemo(() => {
    const map = new Map<number, number>();
    for (const row of cartRows) {
      map.set(row.productId, (map.get(row.productId) || 0) + row.quantity);
    }
    return map;
  }, [cartRows]);

  const incrementMutation = useMutation({
    mutationFn: ({ productId, variantLabel }: { productId: number; variantLabel: string }) =>
      apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ productId, variantLabel, quantity: 1 }),
      }),
    onMutate: async ({ productId, variantLabel }) => {
      await queryClient.cancelQueries({ queryKey: ['cart', authUid] });
      const prevCart = queryClient.getQueryData<LiveCartRow[]>(['cart', authUid]);
      const cachedProducts = queryClient.getQueryData<Array<Partial<LiveCartProductSnapshot> & { id: number }>>(['products']);
      const matched = cachedProducts?.find((p) => p.id === productId);
      const productSnapshot: LiveCartProductSnapshot = {
        id: productId,
        nameEn: matched?.nameEn || '',
        nameFa: matched?.nameFa || '',
        brand: matched?.brand || '',
        imageUrl: matched?.imageUrl || '',
        priceUsd: matched?.priceUsd ?? 0,
        priceIrr: matched?.priceIrr ?? 0,
        discountPercent: matched?.discountPercent ?? 0,
        stock: matched?.stock ?? 10,
      };
      queryClient.setQueryData<LiveCartRow[]>(['cart', authUid], (old = []) => {
        const idx = old.findIndex(
          (r) => r.productId === productId && r.variantLabel === variantLabel
        );
        if (idx >= 0) {
          const copy = [...old];
          copy[idx] = {
            ...copy[idx],
            quantity: copy[idx].quantity + 1,
            product: copy[idx].product || productSnapshot,
          };
          return copy;
        }
        return [
          ...old,
          { id: -Date.now(), productId, variantLabel, quantity: 1, product: productSnapshot },
        ];
      });
      return { prevCart };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prevCart) {
        queryClient.setQueryData(['cart', authUid], ctx.prevCart);
      }
      showToast(err.message);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  const decrementMutation = useMutation({
    mutationFn: ({ productId, variantLabel }: { productId: number; variantLabel?: string }) =>
      apiFetch('/api/cart/decrement', {
        method: 'POST',
        body: JSON.stringify({ productId, variantLabel }),
      }),
    onMutate: async ({ productId, variantLabel }) => {
      await queryClient.cancelQueries({ queryKey: ['cart', authUid] });
      const prevCart = queryClient.getQueryData<LiveCartRow[]>(['cart', authUid]);
      queryClient.setQueryData<LiveCartRow[]>(['cart', authUid], (old = []) => {
        let idx = variantLabel
          ? old.findIndex((r) => r.productId === productId && r.variantLabel === variantLabel)
          : -1;
        if (idx === -1) {
          idx = old.findIndex((r) => r.productId === productId);
        }
        if (idx === -1) return old;
        const copy = [...old];
        if (copy[idx].quantity <= 1) {
          copy.splice(idx, 1);
        } else {
          copy[idx] = { ...copy[idx], quantity: copy[idx].quantity - 1 };
        }
        return copy;
      });
      return { prevCart };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prevCart) {
        queryClient.setQueryData(['cart', authUid], ctx.prevCart);
      }
      showToast(err.message);
    },
    onSuccess: (_res, vars) => {
      const remaining = (queryClient.getQueryData<LiveCartRow[]>(['cart', authUid]) || []).some(
        (r) => r.productId === vars.productId
      );
      if (!remaining) {
        showToast(language === 'fa' ? 'از سبد خرید حذف شد' : 'Removed from bag');
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  return {
    cartRows,
    qtyByProduct,
    getQty: (productId: number) => qtyByProduct.get(productId) || 0,
    increment: (productId: number, variantLabel = 'Standard') =>
      incrementMutation.mutate({ productId, variantLabel }),
    decrement: (productId: number, variantLabel?: string) =>
      decrementMutation.mutate({ productId, variantLabel }),
    isBusy: false,
  };
}
