import { ProductCandidate, SkinProfileInput, evaluateProductSafetyFit } from './scienceEngine.ts';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface FinancialOrderRecord {
  id: number;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  subtotalIrr: number;
  discountIrr: number;
  shippingFeeIrr: number;
  actualShippingCostIrr: number;
  packagingCostIrr: number;
  totalIrr: number;
  createdAt: Date | string;
}

export interface FinancialSnapshotRecord {
  orderId: number;
  productId: number | null;
  productNameFa: string;
  productNameEn: string;
  category: string;
  quantity: number;
  unitCostIrr: number;
  unitSaleIrr: number;
  unitDiscountIrr: number;
  lineRevenueIrr: number;
  lineCostIrr: number;
  lineGrossProfitIrr: number;
  createdAt: Date | string;
}

export interface ProfitReportResult {
  period: ReportPeriod;
  rangeStart: string;
  rangeEnd: string;
  paidOrderCount: number;
  cancelledOrderCount: number;
  returnedOrderCount: number;
  totalUnitsSold: number;
  grossProductRevenueIrr: number;
  totalDiscountsIrr: number;
  shippingCollectedIrr: number;
  actualShippingCostIrr: number;
  packagingCostIrr: number;
  totalProductCostIrr: number;
  grossProfitIrr: number;
  netProfitIrr: number;
  profitMarginPercent: number;
  byCategory: Array<{
    category: string;
    unitsSold: number;
    revenueIrr: number;
    costIrr: number;
    grossProfitIrr: number;
  }>;
  byProduct: Array<{
    productId: number | null;
    productNameFa: string;
    productNameEn: string;
    category: string;
    unitsSold: number;
    revenueIrr: number;
    costIrr: number;
    grossProfitIrr: number;
  }>;
}

export function getPeriodBounds(period: ReportPeriod, nowInput?: Date): {
  currentStart: Date;
  currentEnd: Date;
  prevStart: Date;
  prevEnd: Date;
} {
  const now = nowInput ? new Date(nowInput) : new Date();
  const currentEnd = now;
  let durationMs = 24 * 60 * 60 * 1000;
  if (period === 'weekly') durationMs = 7 * 24 * 60 * 60 * 1000;
  else if (period === 'monthly') durationMs = 30 * 24 * 60 * 60 * 1000;
  else if (period === 'yearly') durationMs = 365 * 24 * 60 * 60 * 1000;

  const currentStart = new Date(currentEnd.getTime() - durationMs);
  const prevEnd = new Date(currentStart.getTime());
  const prevStart = new Date(prevEnd.getTime() - durationMs);
  return { currentStart, currentEnd, prevStart, prevEnd };
}

function isCountedAsSale(order: FinancialOrderRecord): boolean {
  return order.paymentStatus === 'paid' && order.status !== 'cancelled' && order.status !== 'returned';
}

export function computeProfitReport(params: {
  period: ReportPeriod;
  orders: FinancialOrderRecord[];
  snapshots: FinancialSnapshotRecord[];
  now?: Date;
}): ProfitReportResult {
  const { currentStart, currentEnd } = getPeriodBounds(params.period, params.now);
  const inRange = (d: Date | string) => {
    const t = (d instanceof Date ? d : new Date(d)).getTime();
    return t >= currentStart.getTime() && t <= currentEnd.getTime();
  };

  const rangeOrders = params.orders.filter((o) => inRange(o.createdAt));
  const paidOrders = rangeOrders.filter(isCountedAsSale);
  const paidOrderIds = new Set(paidOrders.map((o) => o.id));
  const cancelledOrderCount = rangeOrders.filter((o) => o.status === 'cancelled').length;
  const returnedOrderCount = rangeOrders.filter((o) => o.status === 'returned').length;

  const paidSnapshots = params.snapshots.filter((s) => paidOrderIds.has(s.orderId));

  let totalUnitsSold = 0;
  let grossProductRevenueIrr = 0;
  let totalProductCostIrr = 0;

  const categoryMap = new Map<
    string,
    { category: string; unitsSold: number; revenueIrr: number; costIrr: number; grossProfitIrr: number }
  >();
  const productMap = new Map<
    string,
    {
      productId: number | null;
      productNameFa: string;
      productNameEn: string;
      category: string;
      unitsSold: number;
      revenueIrr: number;
      costIrr: number;
      grossProfitIrr: number;
    }
  >();

  for (const snap of paidSnapshots) {
    const qty = Math.max(0, snap.quantity || 0);
    const rev = snap.lineRevenueIrr || 0;
    const cost = snap.lineCostIrr || 0;
    const gp = rev - cost;
    totalUnitsSold += qty;
    grossProductRevenueIrr += rev;
    totalProductCostIrr += cost;

    const catKey = snap.category || 'general';
    const cat = categoryMap.get(catKey) || {
      category: catKey,
      unitsSold: 0,
      revenueIrr: 0,
      costIrr: 0,
      grossProfitIrr: 0,
    };
    cat.unitsSold += qty;
    cat.revenueIrr += rev;
    cat.costIrr += cost;
    cat.grossProfitIrr += gp;
    categoryMap.set(catKey, cat);

    const pKey = snap.productId != null ? `id:${snap.productId}` : `name:${snap.productNameFa}`;
    const pEntry = productMap.get(pKey) || {
      productId: snap.productId,
      productNameFa: snap.productNameFa,
      productNameEn: snap.productNameEn,
      category: catKey,
      unitsSold: 0,
      revenueIrr: 0,
      costIrr: 0,
      grossProfitIrr: 0,
    };
    pEntry.unitsSold += qty;
    pEntry.revenueIrr += rev;
    pEntry.costIrr += cost;
    pEntry.grossProfitIrr += gp;
    productMap.set(pKey, pEntry);
  }

  // Fallback for legacy paid orders that predated order_financial_snapshots
  const snapshotOrderIds = new Set(paidSnapshots.map((s) => s.orderId));
  for (const order of paidOrders) {
    if (!snapshotOrderIds.has(order.id)) {
      grossProductRevenueIrr += Math.max(0, order.subtotalIrr - order.discountIrr);
    }
  }

  const totalDiscountsIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.discountIrr || 0), 0);
  const shippingCollectedIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.shippingFeeIrr || 0), 0);
  const actualShippingCostIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.actualShippingCostIrr || 0), 0);
  const packagingCostIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.packagingCostIrr || 0), 0);

  const grossProfitIrr = grossProductRevenueIrr - totalProductCostIrr;
  const netProfitIrr =
    grossProfitIrr + shippingCollectedIrr - actualShippingCostIrr - packagingCostIrr;
  const profitMarginPercent =
    grossProductRevenueIrr > 0 ? Math.round((netProfitIrr / grossProductRevenueIrr) * 1000) / 10 : 0;

  return {
    period: params.period,
    rangeStart: currentStart.toISOString(),
    rangeEnd: currentEnd.toISOString(),
    paidOrderCount: paidOrders.length,
    cancelledOrderCount,
    returnedOrderCount,
    totalUnitsSold,
    grossProductRevenueIrr,
    totalDiscountsIrr,
    shippingCollectedIrr,
    actualShippingCostIrr,
    packagingCostIrr,
    totalProductCostIrr,
    grossProfitIrr,
    netProfitIrr,
    profitMarginPercent,
    byCategory: [...categoryMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr),
    byProduct: [...productMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr),
  };
}

export interface AccountingOrderRecord extends FinancialOrderRecord {
  paymentMethod: string;
  customerName?: string;
}

export interface AccountingEntryRecord {
  id: number;
  entryType: string; // 'expense' | 'income'
  category: string;
  title: string;
  amountIrr: number;
  entryDate: string;
  notes: string;
  createdAt: Date | string;
}

export interface AccountingSummaryResult extends ProfitReportResult {
  totalCollectedIrr: number;
  averageOrderValueIrr: number;
  cancelledValueIrr: number;
  returnedValueIrr: number;
  extraIncomeIrr: number;
  operatingExpensesIrr: number;
  finalNetProfitIrr: number;
  finalMarginPercent: number;
  paymentBreakdown: Array<{
    method: string;
    orderCount: number;
    totalIrr: number;
  }>;
  expenseByCategory: Array<{
    category: string;
    amountIrr: number;
  }>;
  timeline: Array<{
    label: string;
    revenueIrr: number;
    costIrr: number;
    profitIrr: number;
    orderCount: number;
  }>;
  orderLedger: Array<{
    id: number;
    orderNumber: string;
    createdAt: string;
    customerName: string;
    paymentMethod: string;
    status: string;
    subtotalIrr: number;
    discountIrr: number;
    shippingFeeIrr: number;
    totalIrr: number;
    cogsIrr: number;
    packagingCostIrr: number;
    actualShippingCostIrr: number;
    netProfitIrr: number;
  }>;
  entries: AccountingEntryRecord[];
}

export function computeAccountingSummary(params: {
  period: ReportPeriod;
  orders: AccountingOrderRecord[];
  snapshots: FinancialSnapshotRecord[];
  entries: AccountingEntryRecord[];
  fromDate?: string;
  toDate?: string;
  now?: Date;
}): AccountingSummaryResult {
  const defaultBounds = getPeriodBounds(params.period, params.now);
  let rangeStart = defaultBounds.currentStart;
  let rangeEnd = defaultBounds.currentEnd;

  if (params.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(params.fromDate)) {
    const parsed = new Date(`${params.fromDate}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) rangeStart = parsed;
  }
  if (params.toDate && /^\d{4}-\d{2}-\d{2}$/.test(params.toDate)) {
    const parsed = new Date(`${params.toDate}T23:59:59.999Z`);
    if (!Number.isNaN(parsed.getTime())) rangeEnd = parsed;
  }

  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();
  const inRange = (d: Date | string) => {
    const t = (d instanceof Date ? d : new Date(d)).getTime();
    return t >= startMs && t <= endMs;
  };
  const inDateStrRange = (dateStr: string) => {
    const t = new Date(`${dateStr}T12:00:00.000Z`).getTime();
    return !Number.isNaN(t) && t >= startMs && t <= endMs;
  };

  const rangeOrders = params.orders.filter((o) => inRange(o.createdAt));
  const hasCustomRange = Boolean(params.fromDate || params.toDate);
  const baseProfit = hasCustomRange
    ? (() => {
        const paid = rangeOrders.filter(isCountedAsSale);
        const paidIds = new Set(paid.map((o) => o.id));
        const paidSnaps = params.snapshots.filter((s) => paidIds.has(s.orderId));
        const snapOrderIds = new Set(paidSnaps.map((s) => s.orderId));
        let totalUnitsSold = 0;
        let grossProductRevenueIrr = 0;
        let totalProductCostIrr = 0;
        const catMap = new Map<
          string,
          { category: string; unitsSold: number; revenueIrr: number; costIrr: number; grossProfitIrr: number }
        >();
        const prodMap = new Map<
          string,
          {
            productId: number | null;
            productNameFa: string;
            productNameEn: string;
            category: string;
            unitsSold: number;
            revenueIrr: number;
            costIrr: number;
            grossProfitIrr: number;
          }
        >();
        for (const s of paidSnaps) {
          const qty = Math.max(0, s.quantity || 0);
          const rev = s.lineRevenueIrr || 0;
          const cost = s.lineCostIrr || 0;
          const gp = rev - cost;
          totalUnitsSold += qty;
          grossProductRevenueIrr += rev;
          totalProductCostIrr += cost;
          const ck = s.category || 'general';
          const c = catMap.get(ck) || { category: ck, unitsSold: 0, revenueIrr: 0, costIrr: 0, grossProfitIrr: 0 };
          c.unitsSold += qty;
          c.revenueIrr += rev;
          c.costIrr += cost;
          c.grossProfitIrr += gp;
          catMap.set(ck, c);
          const pk = s.productId != null ? `id:${s.productId}` : `name:${s.productNameFa}`;
          const p = prodMap.get(pk) || {
            productId: s.productId,
            productNameFa: s.productNameFa,
            productNameEn: s.productNameEn,
            category: ck,
            unitsSold: 0,
            revenueIrr: 0,
            costIrr: 0,
            grossProfitIrr: 0,
          };
          p.unitsSold += qty;
          p.revenueIrr += rev;
          p.costIrr += cost;
          p.grossProfitIrr += gp;
          prodMap.set(pk, p);
        }
        for (const o of paid) {
          if (!snapOrderIds.has(o.id)) {
            grossProductRevenueIrr += Math.max(0, (o.subtotalIrr || 0) - (o.discountIrr || 0));
          }
        }
        const totalDiscountsIrr = paid.reduce((sum, o) => sum + Math.max(0, o.discountIrr || 0), 0);
        const shippingCollectedIrr = paid.reduce((sum, o) => sum + Math.max(0, o.shippingFeeIrr || 0), 0);
        const actualShippingCostIrr = paid.reduce((sum, o) => sum + Math.max(0, o.actualShippingCostIrr || 0), 0);
        const packagingCostIrr = paid.reduce((sum, o) => sum + Math.max(0, o.packagingCostIrr || 0), 0);
        const grossProfitIrr = grossProductRevenueIrr - totalProductCostIrr;
        const netProfitIrr = grossProfitIrr + shippingCollectedIrr - actualShippingCostIrr - packagingCostIrr;
        const profitMarginPercent =
          grossProductRevenueIrr > 0 ? Math.round((netProfitIrr / grossProductRevenueIrr) * 1000) / 10 : 0;
        return {
          period: params.period,
          rangeStart: rangeStart.toISOString(),
          rangeEnd: rangeEnd.toISOString(),
          paidOrderCount: paid.length,
          cancelledOrderCount: rangeOrders.filter((o) => o.status === 'cancelled').length,
          returnedOrderCount: rangeOrders.filter((o) => o.status === 'returned').length,
          totalUnitsSold,
          grossProductRevenueIrr,
          totalDiscountsIrr,
          shippingCollectedIrr,
          actualShippingCostIrr,
          packagingCostIrr,
          totalProductCostIrr,
          grossProfitIrr,
          netProfitIrr,
          profitMarginPercent,
          byCategory: [...catMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr),
          byProduct: [...prodMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr),
        };
      })()
    : computeProfitReport({
        period: params.period,
        orders: rangeOrders,
        snapshots: params.snapshots,
        now: rangeEnd,
      });

  const paidOrders = rangeOrders.filter(isCountedAsSale);
  const cancelledValueIrr = rangeOrders
    .filter((o) => o.status === 'cancelled')
    .reduce((s, o) => s + Math.max(0, o.totalIrr || 0), 0);
  const returnedValueIrr = rangeOrders
    .filter((o) => o.status === 'returned')
    .reduce((s, o) => s + Math.max(0, o.totalIrr || 0), 0);

  const totalCollectedIrr = paidOrders.reduce((s, o) => s + Math.max(0, o.totalIrr || 0), 0);
  const averageOrderValueIrr =
    paidOrders.length > 0 ? Math.round(totalCollectedIrr / paidOrders.length) : 0;

  // Group snapshots by orderId for fast per-order ledger lookup
  const cogsByOrder = new Map<number, number>();
  const revenueByOrder = new Map<number, number>();
  for (const snap of params.snapshots) {
    cogsByOrder.set(snap.orderId, (cogsByOrder.get(snap.orderId) || 0) + (snap.lineCostIrr || 0));
    revenueByOrder.set(
      snap.orderId,
      (revenueByOrder.get(snap.orderId) || 0) + (snap.lineRevenueIrr || 0)
    );
  }

  // Payment method breakdown
  const payMap = new Map<string, { method: string; orderCount: number; totalIrr: number }>();
  for (const o of paidOrders) {
    const key = (o.paymentMethod || 'zarinpal').toLowerCase();
    const cur = payMap.get(key) || { method: key, orderCount: 0, totalIrr: 0 };
    cur.orderCount += 1;
    cur.totalIrr += Math.max(0, o.totalIrr || 0);
    payMap.set(key, cur);
  }

  // Manual accounting entries in range
  const rangeEntries = params.entries
    .filter((e) => inDateStrRange(e.entryDate))
    .sort((a, b) => (a.entryDate < b.entryDate ? 1 : a.entryDate > b.entryDate ? -1 : b.id - a.id));

  let extraIncomeIrr = 0;
  let operatingExpensesIrr = 0;
  const expCatMap = new Map<string, number>();

  for (const e of rangeEntries) {
    const amt = Math.max(0, Math.round(e.amountIrr || 0));
    if (e.entryType === 'income') {
      extraIncomeIrr += amt;
    } else {
      operatingExpensesIrr += amt;
      expCatMap.set(e.category || 'other', (expCatMap.get(e.category || 'other') || 0) + amt);
    }
  }

  // True final net profit = Order Net Profit + Extra Income - Operating Expenses
  const finalNetProfitIrr = baseProfit.netProfitIrr + extraIncomeIrr - operatingExpensesIrr;
  const totalInflow = baseProfit.grossProductRevenueIrr + extraIncomeIrr;
  const finalMarginPercent =
    totalInflow > 0 ? Math.round((finalNetProfitIrr / totalInflow) * 1000) / 10 : 0;

  // Build time-series timeline buckets (YYYY-MM for yearly, YYYY-MM-DD otherwise)
  const useMonthlyBuckets = params.period === 'yearly' && !params.fromDate && !params.toDate;
  const bucketMap = new Map<
    string,
    { label: string; revenueIrr: number; costIrr: number; profitIrr: number; orderCount: number }
  >();
  for (const o of paidOrders) {
    const d = o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt);
    const iso = d.toISOString();
    const label = useMonthlyBuckets ? iso.slice(0, 7) : iso.slice(0, 10);
    const rev = revenueByOrder.has(o.id)
      ? revenueByOrder.get(o.id)!
      : Math.max(0, (o.subtotalIrr || 0) - (o.discountIrr || 0));
    const cogs = cogsByOrder.get(o.id) || 0;
    const profit =
      rev - cogs + Math.max(0, o.shippingFeeIrr || 0) - Math.max(0, o.actualShippingCostIrr || 0) - Math.max(0, o.packagingCostIrr || 0);
    const cur = bucketMap.get(label) || { label, revenueIrr: 0, costIrr: 0, profitIrr: 0, orderCount: 0 };
    cur.revenueIrr += rev;
    cur.costIrr += cogs + Math.max(0, o.actualShippingCostIrr || 0) + Math.max(0, o.packagingCostIrr || 0);
    cur.profitIrr += profit;
    cur.orderCount += 1;
    bucketMap.set(label, cur);
  }

  const orderLedger = rangeOrders
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 120)
    .map((o) => {
      const rev = revenueByOrder.has(o.id)
        ? revenueByOrder.get(o.id)!
        : Math.max(0, (o.subtotalIrr || 0) - (o.discountIrr || 0));
      const cogs = cogsByOrder.get(o.id) || 0;
      const counted = isCountedAsSale(o);
      const netProfit = counted
        ? rev -
          cogs +
          Math.max(0, o.shippingFeeIrr || 0) -
          Math.max(0, o.actualShippingCostIrr || 0) -
          Math.max(0, o.packagingCostIrr || 0)
        : 0;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        createdAt: (o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt)).toISOString(),
        customerName: o.customerName || '—',
        paymentMethod: o.paymentMethod || 'zarinpal',
        status: o.status,
        subtotalIrr: o.subtotalIrr || 0,
        discountIrr: o.discountIrr || 0,
        shippingFeeIrr: o.shippingFeeIrr || 0,
        totalIrr: o.totalIrr || 0,
        cogsIrr: cogs,
        packagingCostIrr: o.packagingCostIrr || 0,
        actualShippingCostIrr: o.actualShippingCostIrr || 0,
        netProfitIrr: netProfit,
      };
    });

  return {
    ...baseProfit,
    rangeStart: rangeStart.toISOString(),
    rangeEnd: rangeEnd.toISOString(),
    totalCollectedIrr,
    averageOrderValueIrr,
    cancelledValueIrr,
    returnedValueIrr,
    extraIncomeIrr,
    operatingExpensesIrr,
    finalNetProfitIrr,
    finalMarginPercent,
    paymentBreakdown: [...payMap.values()].sort((a, b) => b.totalIrr - a.totalIrr),
    expenseByCategory: [...expCatMap.entries()]
      .map(([category, amountIrr]) => ({ category, amountIrr }))
      .sort((a, b) => b.amountIrr - a.amountIrr),
    timeline: [...bucketMap.values()].sort((a, b) => a.label.localeCompare(b.label)),
    orderLedger,
    entries: rangeEntries,
  };
}

export interface ProductAnalyticsItem {
  productId: number;
  nameFa: string;
  nameEn: string;
  category: string;
  stock: number;
  unitsSold: number;
  prevUnitsSold: number;
  growthPercent: number | null;
  revenueIrr: number;
  profitIrr: number;
}

export function computeProductSalesAnalytics(params: {
  period: ReportPeriod;
  catalog: Array<{ id: number; nameFa: string; nameEn: string; category: string; stock: number; status: string }>;
  orders: FinancialOrderRecord[];
  snapshots: FinancialSnapshotRecord[];
  now?: Date;
}): {
  period: ReportPeriod;
  rangeStart: string;
  rangeEnd: string;
  bestSellers: ProductAnalyticsItem[];
  slowMovers: ProductAnalyticsItem[];
  zeroSales: ProductAnalyticsItem[];
  popularByCategory: Array<{ category: string; topProduct: ProductAnalyticsItem }>;
} {
  const { currentStart, currentEnd, prevStart, prevEnd } = getPeriodBounds(params.period, params.now);
  const validOrderIds = new Set(params.orders.filter(isCountedAsSale).map((o) => o.id));
  const orderTime = new Map(
    params.orders.map((o) => [o.id, (o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt)).getTime()])
  );

  const stats = new Map<number, { units: number; prevUnits: number; revenue: number; profit: number }>();
  for (const s of params.snapshots) {
    if (s.productId == null || !validOrderIds.has(s.orderId)) continue;
    const t = orderTime.get(s.orderId) ?? 0;
    const entry = stats.get(s.productId) || { units: 0, prevUnits: 0, revenue: 0, profit: 0 };
    if (t >= currentStart.getTime() && t <= currentEnd.getTime()) {
      entry.units += Math.max(0, s.quantity || 0);
      entry.revenue += s.lineRevenueIrr || 0;
      entry.profit += (s.lineRevenueIrr || 0) - (s.lineCostIrr || 0);
    } else if (t >= prevStart.getTime() && t < prevEnd.getTime()) {
      entry.prevUnits += Math.max(0, s.quantity || 0);
    }
    stats.set(s.productId, entry);
  }

  const allItems: ProductAnalyticsItem[] = params.catalog
    .filter((p) => p.status === 'active')
    .map((p) => {
      const st = stats.get(p.id) || { units: 0, prevUnits: 0, revenue: 0, profit: 0 };
      const growthPercent =
        st.prevUnits > 0
          ? Math.round(((st.units - st.prevUnits) / st.prevUnits) * 100)
          : st.units > 0
          ? 100
          : null;
      return {
        productId: p.id,
        nameFa: p.nameFa,
        nameEn: p.nameEn,
        category: p.category,
        stock: p.stock,
        unitsSold: st.units,
        prevUnitsSold: st.prevUnits,
        growthPercent,
        revenueIrr: st.revenue,
        profitIrr: st.profit,
      };
    });

  const sold = allItems.filter((i) => i.unitsSold > 0).sort((a, b) => b.unitsSold - a.unitsSold || b.revenueIrr - a.revenueIrr);
  const zeroSales = allItems.filter((i) => i.unitsSold === 0).sort((a, b) => b.stock - a.stock);
  const slowMovers = [...sold].sort((a, b) => a.unitsSold - b.unitsSold || a.revenueIrr - b.revenueIrr).slice(0, 10);

  const catTop = new Map<string, ProductAnalyticsItem>();
  for (const item of sold) {
    if (!catTop.has(item.category)) {
      catTop.set(item.category, item);
    }
  }

  return {
    period: params.period,
    rangeStart: currentStart.toISOString(),
    rangeEnd: currentEnd.toISOString(),
    bestSellers: sold.slice(0, 10),
    slowMovers,
    zeroSales,
    popularByCategory: [...catTop.entries()].map(([category, topProduct]) => ({ category, topProduct })),
  };
}

export interface RefillEstimateResult {
  volumeMl: number;
  dailyUsageMl: number;
  totalEstimatedDays: number;
  daysElapsed: number;
  estimatedRemainingDays: number;
  estimatedDepletionDate: string;
  shouldNotify: boolean;
  progressPercent: number;
  disclaimerFa: string;
  disclaimerEn: string;
}

export function calculateSmartRefill(params: {
  volumeMl: number;
  firstUsedDate: string;
  usesPerDay: number;
  doseMlPerUse: number;
  notifyBeforeDays: number;
  now?: Date;
}): RefillEstimateResult {
  const volumeMl = Math.max(1, Number(params.volumeMl) || 50);
  const usesPerDay = Math.max(1, Number(params.usesPerDay) || 1);
  const doseMlPerUse = Math.max(0.05, Number(params.doseMlPerUse) || 1);
  const notifyBeforeDays = Math.max(1, Math.min(60, Math.round(Number(params.notifyBeforeDays) || 7)));

  const dailyUsageMl = Math.round(usesPerDay * doseMlPerUse * 100) / 100;
  const totalEstimatedDays = Math.max(1, Math.round(volumeMl / dailyUsageMl));

  const start = new Date(params.firstUsedDate);
  const now = params.now ? new Date(params.now) : new Date();
  const validStart = Number.isNaN(start.getTime()) ? now : start;
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - validStart.getTime()) / (24 * 60 * 60 * 1000)));
  const estimatedRemainingDays = Math.max(0, totalEstimatedDays - daysElapsed);
  const depletionDate = new Date(validStart.getTime() + totalEstimatedDays * 24 * 60 * 60 * 1000);
  const progressPercent = Math.min(100, Math.max(0, Math.round((daysElapsed / totalEstimatedDays) * 100)));

  return {
    volumeMl,
    dailyUsageMl,
    totalEstimatedDays,
    daysElapsed,
    estimatedRemainingDays,
    estimatedDepletionDate: depletionDate.toISOString().slice(0, 10),
    shouldNotify: estimatedRemainingDays <= notifyBeforeDays,
    progressPercent,
    disclaimerFa: 'این محاسبه بر اساس میزان مصرف اعلام‌شده شما کاملاً تقریبی است و هر زمان می‌توانید آن را ویرایش کنید.',
    disclaimerEn: 'This depletion forecast is an approximate estimate based on your reported usage and can be edited anytime.',
  };
}

export interface RoutineOptimizeInput {
  profile: SkinProfileInput | null;
  currentProductIds: number[];
  ownedProductIds: number[];
  satisfaction: number; // 1..5
  dryness: boolean;
  oiliness: boolean;
  redness: boolean;
  sensitivity: boolean;
  irritation: boolean;
  severeReaction: boolean;
  weeksOnRoutine: number;
  notes?: string;
}

export interface RoutineOptimizeChange {
  type: 'pause' | 'reduce_frequency' | 'reorder' | 'move_period' | 'add_hydration' | 'conflict_warning' | 'swap_alternative';
  productId?: number;
  productNameFa?: string;
  productNameEn?: string;
  messageFa: string;
  messageEn: string;
  rationaleFa: string;
  rationaleEn: string;
}

export interface RoutineOptimizeResult {
  severeWarningFa: string | null;
  severeWarningEn: string | null;
  overallStatusFa: string;
  overallStatusEn: string;
  incompatiblePairs: Array<{ aNameFa: string; bNameFa: string; warningFa: string; warningEn: string }>;
  amOrder: Array<{ productId: number; nameFa: string; nameEn: string; category: string }>;
  pmOrder: Array<{ productId: number; nameFa: string; nameEn: string; category: string }>;
  changes: RoutineOptimizeChange[];
  alternatives: Array<{
    productId: number;
    nameFa: string;
    nameEn: string;
    category: string;
    priceIrr: number;
    stock: number;
    reasonFa: string;
    reasonEn: string;
  }>;
  disclaimerFa: string;
  disclaimerEn: string;
}

const AM_STEP_ORDER: Record<string, number> = {
  cleansers: 1,
  toners: 2,
  serums: 3,
  treatments: 4,
  moisturizers: 5,
  sunscreens: 6,
};

const PM_STEP_ORDER: Record<string, number> = {
  cleansers: 1,
  toners: 2,
  exfoliants: 3,
  serums: 4,
  treatments: 5,
  masks: 6,
  moisturizers: 7,
};

export function optimizeRoutineDeterministically(
  input: RoutineOptimizeInput,
  catalog: ProductCandidate[]
): RoutineOptimizeResult {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const uniqueIds = [...new Set([...input.currentProductIds, ...input.ownedProductIds])];
  const currentProducts = uniqueIds.map((id) => byId.get(id)).filter((p): p is ProductCandidate => Boolean(p));

  const changes: RoutineOptimizeChange[] = [];
  const incompatiblePairs: RoutineOptimizeResult['incompatiblePairs'] = [];

  let severeWarningFa: string | null = null;
  let severeWarningEn: string | null = null;
  if (input.severeReaction || (input.irritation && input.redness && input.sensitivity)) {
    severeWarningFa =
      'هشدار ایمنی: در صورت بروز واکنش شدید (سوزش شدید، تورم، کهیر یا تاول)، مصرف محصول مشکوک را فوراً متوقف کرده و برای بررسی تخصصی به پزشک یا متخصص پوست مراجعه کنید.';
    severeWarningEn =
      'Safety notice: If experiencing a severe reaction (intense burning, swelling, hives, or blistering), stop the suspected product immediately and consult a dermatologist or physician.';
  }

  // Pairwise deterministic conflict detection (retinoid + strong acid)
  const retinoids = currentProducts.filter((p) => p.contraindicatedFlags.includes('retinoid_conflict'));
  const acids = currentProducts.filter((p) => p.contraindicatedFlags.includes('acid_conflict'));
  for (const r of retinoids) {
    for (const a of acids) {
      if (r.id === a.id) continue;
      incompatiblePairs.push({
        aNameFa: r.nameFa,
        bNameFa: a.nameFa,
        warningFa: `«${r.nameFa}» و «${a.nameFa}» نباید در یک شب هم‌زمان استفاده شوند؛ آن‌ها را در شب‌های متناوب قرار دهید.`,
        warningEn: `Avoid layering "${r.nameEn}" and "${a.nameEn}" on the same night; alternate evenings.`,
      });
      changes.push({
        type: 'conflict_warning',
        productId: r.id,
        productNameFa: r.nameFa,
        productNameEn: r.nameEn,
        messageFa: `تفکیک شبانه بین ${r.nameFa} و ${a.nameFa}`,
        messageEn: `Separate ${r.nameEn} and ${a.nameEn} onto alternating nights`,
        rationaleFa: 'استفاده هم‌زمان رتینوئید و اسید لایه‌بردار ریسک تحریک سد دفاعی و خشکی را افزایش می‌دهد.',
        rationaleEn: 'Layering retinoids and exfoliating acids increases irritation and barrier stress.',
      });
    }
  }

  // Check contraindications via scienceEngine
  for (const p of currentProducts) {
    const fit = evaluateProductSafetyFit(input.profile, currentProducts.filter((x) => x.id !== p.id), p);
    if (fit.status === 'avoid') {
      changes.push({
        type: 'pause',
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `توقف موقت «${p.nameFa}»`,
        messageEn: `Pause "${p.nameEn}"`,
        rationaleFa: fit.reasonsFa.join(' '),
        rationaleEn: fit.reasonsEn.join(' '),
      });
    }
  }

  // Irritation / sensitivity / redness -> reduce frequency of potent actives
  if (input.irritation || input.redness || input.sensitivity || input.dryness) {
    for (const p of [...retinoids, ...acids]) {
      changes.push({
        type: 'reduce_frequency',
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `کاهش دفعات مصرف «${p.nameFa}» به ۱ تا ۲ شب در هفته`,
        messageEn: `Reduce "${p.nameEn}" frequency to 1-2 nights per week`,
        rationaleFa: 'گزارش قرمزی، خشکی یا حساسیت نشان می‌دهد پوست نیاز به فرصت بیشتر برای ترمیم سد دفاعی دارد.',
        rationaleEn: 'Reported redness, dryness, or sensitivity indicates your skin barrier needs more recovery time.',
      });
    }
  }

  // Ensure sunscreen is AM and exfoliants/retinoids are PM
  for (const p of currentProducts) {
    if (p.category === 'sunscreens') {
      changes.push({
        type: 'move_period',
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `«${p.nameFa}» را آخرین مرحله روتین صبح قرار دهید`,
        messageEn: `Keep "${p.nameEn}" as the final AM step`,
        rationaleFa: 'ضدآفتاب باید روی مرطوب‌کننده و به‌عنوان آخرین لایه محافظتی صبح استفاده شود.',
        rationaleEn: 'Sunscreen must be layered last in the morning routine for even UV protection.',
      });
    }
    if (p.category === 'exfoliants' || p.contraindicatedFlags.includes('retinoid_conflict')) {
      changes.push({
        type: 'move_period',
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `«${p.nameFa}» فقط در روتین شب مصرف شود`,
        messageEn: `Reserve "${p.nameEn}" for PM only`,
        rationaleFa: 'این ترکیب می‌تواند حساسیت پوست به نور آفتاب را افزایش دهد و در شب اثربخشی ایمن‌تری دارد.',
        rationaleEn: 'These actives can heighten UV sensitivity and are best tolerated overnight.',
      });
    }
  }

  const amOrder = currentProducts
    .filter((p) => Object.prototype.hasOwnProperty.call(AM_STEP_ORDER, p.category) && !p.contraindicatedFlags.includes('retinoid_conflict'))
    .sort((a, b) => (AM_STEP_ORDER[a.category] ?? 99) - (AM_STEP_ORDER[b.category] ?? 99))
    .map((p) => ({ productId: p.id, nameFa: p.nameFa, nameEn: p.nameEn, category: p.category }));

  const pmOrder = currentProducts
    .filter((p) => Object.prototype.hasOwnProperty.call(PM_STEP_ORDER, p.category) && p.category !== 'sunscreens')
    .sort((a, b) => (PM_STEP_ORDER[a.category] ?? 99) - (PM_STEP_ORDER[b.category] ?? 99))
    .map((p) => ({ productId: p.id, nameFa: p.nameFa, nameEn: p.nameEn, category: p.category }));

  // Suggest in-stock alternatives if barrier support / sunscreen / calming product is missing
  const existingCategories = new Set(currentProducts.map((p) => p.category));
  const currentIdSet = new Set(uniqueIds);
  const inStockSafe = catalog.filter((p) => {
    if (p.status !== 'active' || !p.isAvailable || p.stock <= 0) return false;
    if (currentIdSet.has(p.id)) return false;
    const fit = evaluateProductSafetyFit(input.profile, currentProducts, p);
    return fit.status !== 'avoid';
  });

  const alternatives: RoutineOptimizeResult['alternatives'] = [];
  const pushAlt = (categories: string[], reasonFa: string, reasonEn: string) => {
    const match = inStockSafe.find(
      (p) =>
        categories.includes(p.category) &&
        !alternatives.some((x) => x.productId === p.id) &&
        (!input.dryness && !input.sensitivity ? true : !p.contraindicatedFlags.includes('high_sensitivity'))
    );
    if (match) {
      alternatives.push({
        productId: match.id,
        nameFa: match.nameFa,
        nameEn: match.nameEn,
        category: match.category,
        priceIrr: match.priceIrr,
        stock: match.stock,
        reasonFa,
        reasonEn,
      });
    }
  };

  if (!existingCategories.has('sunscreens')) {
    pushAlt(['sunscreens'], 'برای محافظت روزانه و جلوگیری از لک و تحریک، ضدآفتاب در روتین موجود نیست.', 'No sunscreen detected for daily UV defense.');
  }
  if ((input.dryness || input.redness || input.irritation) && !existingCategories.has('moisturizers')) {
    pushAlt(['moisturizers'], 'برای ترمیم سد دفاعی و کاهش خشکی یا قرمزی، مرطوب‌کننده ملایم پیشنهاد می‌شود.', 'A gentle barrier moisturizer is recommended to calm dryness/redness.');
  } else if (input.dryness || input.irritation) {
    pushAlt(['serums', 'moisturizers'], 'جایگزین آبرسان و ترمیم‌کننده موجود در انبار برای کاهش التهاب.', 'In-stock soothing alternative to reinforce your barrier.');
  }
  if (input.oiliness && !existingCategories.has('cleansers')) {
    pushAlt(['cleansers'], 'شوینده ملایم کنترل چربی برای متعادل‌سازی پوست در روتین نیست.', 'A gentle balancing cleanser is missing.');
  }
  if (input.satisfaction <= 2 && input.weeksOnRoutine >= 4 && alternatives.length < 3) {
    pushAlt(['serums', 'treatments'], 'پس از چند هفته عدم رضایت، می‌توانید یک گزینه هدفمند موجود در انبار را با مشورت بررسی کنید.', 'Consider reviewing a targeted in-stock option after 4+ weeks without satisfaction.');
  }

  if (changes.length === 0) {
    changes.push({
      type: 'reorder',
      messageFa: 'ساختار روتین شما از نظر ایمنی و ترتیب لایه‌گذاری متعادل است.',
      messageEn: 'Your routine structure looks balanced and safe.',
      rationaleFa: 'تداخل خطرناک یا علامت تحریک جدی در ورودی‌ها شناسایی نشد؛ استمرار ملایم پیشنهاد می‌شود.',
      rationaleEn: 'No harsh conflicts or severe irritation signals were detected.',
    });
  }

  return {
    severeWarningFa,
    severeWarningEn,
    overallStatusFa:
      severeWarningFa
        ? 'نیازمند احتیاط فوری و بازبینی تخصصی'
        : input.irritation || incompatiblePairs.length > 0
        ? 'نیازمند تعدیل و ساده‌سازی روتین'
        : 'مناسب با امکان بهینه‌سازی جزئی',
    overallStatusEn:
      severeWarningEn
        ? 'Requires immediate caution and professional review'
        : input.irritation || incompatiblePairs.length > 0
        ? 'Adjustment and simplification recommended'
        : 'Balanced with minor optimization tips',
    incompatiblePairs,
    amOrder,
    pmOrder,
    changes,
    alternatives,
    disclaimerFa: 'این پیشنهادها آموزشی و الگوریتمی هستند و تشخیص یا نسخه پزشکی محسوب نمی‌شوند.',
    disclaimerEn: 'These suggestions are educational guidance, not medical diagnosis or prescription.',
  };
}

export interface SmartFinderInput {
  skinType?: string;
  concerns?: string[];
  goals?: string[];
  budgetMaxIrr?: number;
  allergies?: string[];
  desiredIngredients?: string[];
  avoidedIngredients?: string[];
  preferredCategories?: string[];
  currentProductIds?: number[];
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  sensitivityLevel?: string;
  limit?: number;
}

export interface SmartFinderMatch {
  productId: number;
  sku: string;
  nameFa: string;
  nameEn: string;
  brand: string;
  category: string;
  imageUrl: string;
  priceIrr: number;
  stock: number;
  matchScore: number;
  keyIngredients: string[];
  routineCompatibility: 'compatible' | 'caution';
  reasonsFa: string[];
  reasonsEn: string[];
}

/**
 * Strict in-stock product finder — out-of-stock or inactive products are never returned.
 */
export function findSmartProducts(
  input: SmartFinderInput,
  catalog: ProductCandidate[]
): {
  matches: SmartFinderMatch[];
  excludedOutOfStockCount: number;
  excludedSafetyCount: number;
} {
  const allergies = (input.allergies || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const avoided = (input.avoidedIngredients || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const desired = (input.desiredIngredients || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const concerns = new Set([...(input.concerns || []), ...(input.goals || [])].map((c) => c.toLowerCase().trim()).filter(Boolean));
  const preferredCats = new Set((input.preferredCategories || []).map((c) => c.toLowerCase().trim()).filter(Boolean));
  const budgetMax = input.budgetMaxIrr && input.budgetMaxIrr > 0 ? input.budgetMaxIrr : Infinity;

  const byId = new Map(catalog.map((p) => [p.id, p]));
  const currentProducts = (input.currentProductIds || [])
    .map((id) => byId.get(id))
    .filter((p): p is ProductCandidate => Boolean(p));

  const syntheticProfile: SkinProfileInput | null =
    input.skinType || input.isPregnant || input.isBreastfeeding || allergies.length > 0 || input.sensitivityLevel
      ? {
          skinType: input.skinType || 'combination',
          sensitivityLevel: input.sensitivityLevel || 'moderate',
          concerns: [...concerns],
          allergies,
          isPregnant: Boolean(input.isPregnant),
          isBreastfeeding: Boolean(input.isBreastfeeding),
          activeMedications: '',
          budgetMin: 0,
          budgetPreferred: Number.isFinite(budgetMax) ? budgetMax : 10_000_000,
          budgetMax: Number.isFinite(budgetMax) ? budgetMax : 10_000_000,
          routineTier: 'balanced',
        }
      : null;

  let excludedOutOfStockCount = 0;
  let excludedSafetyCount = 0;
  const matches: SmartFinderMatch[] = [];

  for (const p of catalog) {
    if (p.status !== 'active' || !p.isAvailable || p.stock <= 0) {
      excludedOutOfStockCount += 1;
      continue;
    }

    const effectivePriceIrr = p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680);
    if (effectivePriceIrr > budgetMax) {
      continue;
    }

    const allIngLower = [
      ...p.fullIngredients,
      ...p.activeIngredients.map((a) => `${a.name} ${a.slug}`),
    ].map((x) => x.toLowerCase());

    if (avoided.some((av) => allIngLower.some((ing) => ing.includes(av)))) {
      excludedSafetyCount += 1;
      continue;
    }

    const fit = evaluateProductSafetyFit(syntheticProfile, currentProducts, p);
    if (fit.status === 'avoid') {
      excludedSafetyCount += 1;
      continue;
    }

    let score = 40;
    const reasonsFa: string[] = [];
    const reasonsEn: string[] = [];

    if (input.skinType && p.skinSuitability.includes(input.skinType)) {
      score += 22;
      reasonsFa.push(`مناسب تیپ پوستی ${input.skinType}`);
      reasonsEn.push(`Suitable for ${input.skinType} skin`);
    }

    let concernHits = 0;
    for (const c of p.intendedConcerns) {
      if (concerns.has(c.toLowerCase())) {
        concernHits += 1;
      }
    }
    if (concernHits > 0) {
      score += Math.min(24, concernHits * 12);
      reasonsFa.push(`هم‌راستا با ${concernHits} هدف پوستی شما`);
      reasonsEn.push(`Matches ${concernHits} of your skin goals`);
    }

    let desiredHits = 0;
    for (const d of desired) {
      if (allIngLower.some((ing) => ing.includes(d))) desiredHits += 1;
    }
    if (desiredHits > 0) {
      score += Math.min(14, desiredHits * 7);
      reasonsFa.push('حاوی ترکیب دلخواه شما');
      reasonsEn.push('Contains your preferred active ingredient');
    }

    if (preferredCats.size > 0 && preferredCats.has(p.category.toLowerCase())) {
      score += 10;
    }

    if (fit.status === 'caution') {
      score -= 8;
      reasonsFa.push(...fit.reasonsFa);
      reasonsEn.push(...fit.reasonsEn);
    } else {
      reasonsFa.push('موجود در انبار و سازگار با روتین');
      reasonsEn.push('In stock & routine-compatible');
    }

    matches.push({
      productId: p.id,
      sku: p.sku,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      brand: p.brand,
      category: p.category,
      imageUrl: p.imageUrl,
      priceIrr: effectivePriceIrr,
      stock: p.stock,
      matchScore: Math.max(1, Math.min(99, score)),
      keyIngredients: p.activeIngredients.map((a) => `${a.name}${a.concentration ? ` (${a.concentration})` : ''}`),
      routineCompatibility: fit.status === 'caution' ? 'caution' : 'compatible',
      reasonsFa,
      reasonsEn,
    });
  }

  matches.sort((a, b) => b.matchScore - a.matchScore || a.priceIrr - b.priceIrr);
  const limit = Math.max(1, Math.min(20, input.limit || 8));

  return {
    matches: matches.slice(0, limit),
    excludedOutOfStockCount,
    excludedSafetyCount,
  };
}
