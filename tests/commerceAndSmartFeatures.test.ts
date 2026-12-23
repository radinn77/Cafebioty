import assert from 'node:assert/strict';
import {
  calculateShippingQuote,
  canTransitionOrderStatus,
  ORDER_STATUS_LIST,
} from '../src/lib/orderWorkflow.ts';
import {
  calculateSmartRefill,
  computeAccountingSummary,
  computeProductSalesAnalytics,
  computeProfitReport,
  findSmartProducts,
  optimizeRoutineDeterministically,
} from '../server/services/commerceEngine.ts';
import {
  getCarrierStatuses,
  submitShipmentToCarrier,
} from '../server/services/postalCarrier.ts';
import { formatAdminNewOrderSms } from '../server/services/smsDispatcher.ts';
import {
  buildEntryAccountingPayload,
  buildOrderAccountingPayload,
  DEFAULT_ACCOUNTING_INTEGRATION,
  getAccountingConnectorStatuses,
  signAccountingWebhookPayload,
  testAccountingConnection,
  validateSafeExternalUrl,
} from '../server/services/externalAccounting.ts';
import type { ProductCandidate } from '../server/services/scienceEngine.ts';

function makeProduct(overrides: Partial<ProductCandidate> = {}): ProductCandidate {
  return {
    id: 1,
    sku: 'SKU-1',
    nameEn: 'Gentle Ceramide Cream',
    nameFa: 'کرم سرامید ملایم',
    brand: 'cafebioty Lab',
    category: 'moisturizers',
    imageUrl: '/test.jpg',
    fullIngredients: ['Aqua', 'Glycerin', 'Ceramide NP'],
    activeIngredients: [{ name: 'Ceramide', concentration: '2%', slug: 'ceramide' }],
    skinSuitability: ['dry', 'sensitive', 'combination'],
    intendedConcerns: ['dryness', 'redness'],
    applicationMethodEn: 'Apply gently.',
    applicationMethodFa: 'به آرامی استفاده شود.',
    quantityEn: 'Pea size',
    quantityFa: 'یک نخود',
    frequency: 'daily_am_pm',
    waitingSeconds: 0,
    warningsEn: '',
    warningsFa: '',
    contraindicatedFlags: [],
    priceUsd: 2000,
    priceIrr: 1_200_000,
    stock: 12,
    isAvailable: true,
    status: 'active',
    ...overrides,
  };
}

async function run() {
  // 1. Order Lifecycle (9 statuses & transition guard)
  assert.equal(ORDER_STATUS_LIST.length, 9, 'Must define all 9 order statuses');
  assert.equal(canTransitionOrderStatus('awaiting_payment', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'preparing'), true);
  assert.equal(canTransitionOrderStatus('preparing', 'handed_to_carrier'), true);
  assert.equal(canTransitionOrderStatus('handed_to_carrier', 'shipped'), true);
  assert.equal(canTransitionOrderStatus('shipped', 'out_for_delivery'), true);
  assert.equal(canTransitionOrderStatus('out_for_delivery', 'delivered'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'returned'), true);
  assert.equal(canTransitionOrderStatus('awaiting_payment', 'delivered'), false, 'Illegal jump must be blocked');
  assert.equal(canTransitionOrderStatus('cancelled', 'shipped'), false, 'Cancelled order cannot ship');
  assert.equal(canTransitionOrderStatus('returned', 'confirmed'), false, 'Returned order cannot re-confirm');

  // 2. Smart Shipping Calculator (city > province > default, weight, free threshold)
  const rules = [
    {
      nameFa: 'پیش‌فرض پیشتاز',
      nameEn: 'Default Pishtaz',
      methodCode: 'pishtaz',
      province: '',
      city: '',
      baseFeeIrr: 65_000,
      perKgFeeIrr: 30_000,
      freeThresholdIrr: 2_000_000,
      estimatedDaysFa: '۲ تا ۴ روز',
      estimatedDaysEn: '2-4 days',
      isActive: true,
      isDefault: true,
    },
    {
      nameFa: 'پیشتاز استان تهران',
      nameEn: 'Tehran Province',
      methodCode: 'pishtaz',
      province: 'تهران',
      city: '',
      baseFeeIrr: 50_000,
      perKgFeeIrr: 20_000,
      freeThresholdIrr: 1_500_000,
      estimatedDaysFa: '۱ تا ۲ روز',
      estimatedDaysEn: '1-2 days',
      isActive: true,
      isDefault: false,
    },
    {
      nameFa: 'پیک ویژه کرج',
      nameEn: 'Karaj City',
      methodCode: 'pishtaz',
      province: 'البرز',
      city: 'کرج',
      baseFeeIrr: 45_000,
      perKgFeeIrr: 10_000,
      freeThresholdIrr: 0,
      estimatedDaysFa: '۱ روز',
      estimatedDaysEn: '1 day',
      isActive: true,
      isDefault: false,
    },
  ];
  const karajQuote = calculateShippingQuote({
    rules,
    province: 'البرز',
    city: 'کرج',
    methodCode: 'pishtaz',
    subtotalIrr: 500_000,
    totalWeightGrams: 1200, // billableKg = 1.5 -> extraKg = 1.0
  });
  assert.equal(karajQuote.matchedRuleScope, 'city');
  assert.equal(karajQuote.weightFeeIrr, 10_000);
  assert.equal(karajQuote.finalShippingIrr, 55_000);

  const freeTehranQuote = calculateShippingQuote({
    rules,
    province: 'تهران',
    city: 'تهران',
    methodCode: 'pishtaz',
    subtotalIrr: 1_600_000,
    totalWeightGrams: 400,
  });
  assert.equal(freeTehranQuote.matchedRuleScope, 'province');
  assert.equal(freeTehranQuote.freeShippingApplied, true);
  assert.equal(freeTehranQuote.finalShippingIrr, 0);

  // 3. Postal Carrier adapter honesty (no fake tracking codes)
  const statuses = getCarrierStatuses();
  assert.ok(statuses.some((s) => s.provider === 'iran_post'));
  assert.ok(statuses.some((s) => s.provider === 'tipax'));
  const origKey = process.env.IRAN_POST_API_KEY;
  delete process.env.IRAN_POST_API_KEY;
  const unconfiguredRes = await submitShipmentToCarrier({
    provider: 'iran_post',
    orderNumber: 'CB-TEST-1',
    senderName: 'cafebioty',
    senderPhone: '09120000000',
    senderAddress: 'Tehran',
    senderPostalCode: '1234567890',
    recipientName: 'Sara',
    recipientPhone: '09121111111',
    recipientProvince: 'تهران',
    recipientCity: 'تهران',
    recipientAddress: 'Valiasr',
    recipientPostalCode: '1234567899',
    weightGrams: 350,
    declaredValueIrr: 1_000_000,
  });
  assert.equal(unconfiguredRes.ok, false);
  assert.equal(unconfiguredRes.status, 'requires_credentials');
  assert.equal(unconfiguredRes.trackingCode, undefined);
  if (origKey) process.env.IRAN_POST_API_KEY = origKey;

  const manualRes = await submitShipmentToCarrier({
    provider: 'manual',
    orderNumber: 'CB-TEST-1',
    senderName: 'cafebioty',
    senderPhone: '09120000000',
    senderAddress: 'Tehran',
    senderPostalCode: '1234567890',
    recipientName: 'Sara',
    recipientPhone: '09121111111',
    recipientProvince: 'تهران',
    recipientCity: 'تهران',
    recipientAddress: 'Valiasr',
    recipientPostalCode: '1234567899',
    weightGrams: 350,
    declaredValueIrr: 1_000_000,
    manualTrackingCode: '240987654321',
  });
  assert.equal(manualRes.ok, true);
  assert.equal(manualRes.trackingCode, '240987654321');

  // 4. Real Profit Report & Product Analytics (best/slow/zero-sale)
  const now = new Date('2026-12-20T12:00:00Z');
  const orderRecords = [
    {
      id: 1,
      orderNumber: 'CB-1',
      status: 'delivered',
      paymentStatus: 'paid',
      subtotalIrr: 1_000_000,
      discountIrr: 100_000,
      shippingFeeIrr: 60_000,
      actualShippingCostIrr: 70_000,
      packagingCostIrr: 15_000,
      totalIrr: 960_000,
      createdAt: new Date('2026-12-18T12:00:00Z'),
    },
    {
      id: 2,
      orderNumber: 'CB-2',
      status: 'cancelled',
      paymentStatus: 'failed',
      subtotalIrr: 500_000,
      discountIrr: 0,
      shippingFeeIrr: 0,
      actualShippingCostIrr: 0,
      packagingCostIrr: 0,
      totalIrr: 500_000,
      createdAt: new Date('2026-12-19T12:00:00Z'),
    },
  ];
  const snapshots = [
    {
      orderId: 1,
      productId: 10,
      productNameFa: 'سرم نیاسینامید',
      productNameEn: 'Niacinamide Serum',
      category: 'serums',
      quantity: 2,
      unitCostIrr: 250_000,
      unitSaleIrr: 500_000,
      unitDiscountIrr: 50_000,
      lineRevenueIrr: 900_000,
      lineCostIrr: 500_000,
      lineGrossProfitIrr: 400_000,
      createdAt: new Date('2026-12-18T12:00:00Z'),
    },
  ];
  const profit = computeProfitReport({ period: 'monthly', orders: orderRecords, snapshots, now });
  assert.equal(profit.paidOrderCount, 1);
  assert.equal(profit.cancelledOrderCount, 1);
  assert.equal(profit.grossProfitIrr, 400_000);
  // net = 400,000 + 60,000 - 70,000 - 15,000 = 375,000
  assert.equal(profit.netProfitIrr, 375_000);

  const analytics = computeProductSalesAnalytics({
    period: 'monthly',
    catalog: [
      { id: 10, nameFa: 'سرم نیاسینامید', nameEn: 'Niacinamide Serum', category: 'serums', stock: 5, status: 'active' },
      { id: 11, nameFa: 'ماسک شب', nameEn: 'Night Mask', category: 'masks', stock: 9, status: 'active' },
    ],
    orders: orderRecords,
    snapshots,
    now,
  });
  assert.equal(analytics.bestSellers[0]?.productId, 10);
  assert.equal(analytics.zeroSales[0]?.productId, 11);

  // 5. Smart Refill calculation
  const refill = calculateSmartRefill({
    volumeMl: 30,
    firstUsedDate: '2026-12-01',
    usesPerDay: 2,
    doseMlPerUse: 0.5,
    notifyBeforeDays: 12,
    now: new Date('2026-12-20T12:00:00Z'),
  });
  assert.equal(refill.dailyUsageMl, 1);
  assert.equal(refill.totalEstimatedDays, 30);
  assert.equal(refill.estimatedRemainingDays, 11);
  assert.equal(refill.shouldNotify, true);

  // 6. Deterministic Routine Optimizer (conflict detection + severe reaction warning)
  const catalog: ProductCandidate[] = [
    makeProduct({
      id: 1,
      nameFa: 'رتینول شب',
      nameEn: 'Night Retinol',
      category: 'treatments',
      contraindicatedFlags: ['retinoid_conflict', 'pregnancy'],
    }),
    makeProduct({
      id: 2,
      nameFa: 'تونر اسیدی AHA',
      nameEn: 'AHA Acid Toner',
      category: 'exfoliants',
      contraindicatedFlags: ['acid_conflict'],
    }),
    makeProduct({
      id: 3,
      nameFa: 'ضدآفتاب بی‌رنگ',
      nameEn: 'Invisible Sunscreen',
      category: 'sunscreens',
      stock: 10,
    }),
    makeProduct({
      id: 4,
      nameFa: 'کرم ترمیم‌کننده ناموجود',
      nameEn: 'OOS Cream',
      category: 'moisturizers',
      stock: 0,
      isAvailable: false,
    }),
  ];
  const opt = optimizeRoutineDeterministically(
    {
      profile: {
        skinType: 'sensitive',
        sensitivityLevel: 'high',
        concerns: ['dryness'],
        allergies: [],
        isPregnant: false,
        isBreastfeeding: false,
        activeMedications: '',
        budgetMin: 0,
        budgetPreferred: 1_500_000,
        budgetMax: 3_000_000,
        routineTier: 'balanced',
      },
      currentProductIds: [1, 2],
      ownedProductIds: [],
      satisfaction: 2,
      dryness: true,
      oiliness: false,
      redness: true,
      sensitivity: true,
      irritation: true,
      severeReaction: true,
      weeksOnRoutine: 5,
    },
    catalog
  );
  assert.ok(opt.severeWarningFa && opt.severeWarningFa.includes('پزشک'), 'Must advise physician on severe reaction');
  assert.equal(opt.incompatiblePairs.length, 1, 'Must flag retinoid + acid conflict');
  assert.ok(opt.alternatives.every((a) => a.stock > 0), 'Alternatives must strictly be in stock');

  // 7. Smart Product Finder (strictly in-stock + ingredient exclusion)
  const finder = findSmartProducts(
    {
      skinType: 'sensitive',
      concerns: ['dryness'],
      avoidedIngredients: ['parfum'],
      budgetMaxIrr: 2_000_000,
    },
    [
      ...catalog,
      makeProduct({
        id: 5,
        nameFa: 'مرطوب‌کننده معطر',
        nameEn: 'Fragranced Cream',
        fullIngredients: ['Aqua', 'Parfum'],
      }),
      makeProduct({
        id: 6,
        nameFa: 'کرم آبرسان موجود',
        nameEn: 'Hydrating In-Stock Cream',
        stock: 8,
        intendedConcerns: ['dryness'],
      }),
    ]
  );
  assert.ok(finder.matches.every((m) => m.stock > 0 && m.productId !== 4), 'Never return out-of-stock');
  assert.ok(finder.matches.every((m) => m.productId !== 5), 'Exclude avoided ingredient');
  assert.ok(finder.matches.some((m) => m.productId === 6), 'Include valid in-stock match');

  // 8. Admin new-order SMS formatter (15 required Persian details)
  const adminMsg = formatAdminNewOrderSms({
    orderNumber: 'CB-ABC-12',
    createdAt: new Date('2026-12-20T10:30:00Z'),
    customerName: 'مریم رضایی',
    customerPhone: '09121234567',
    province: 'تهران',
    city: 'تهران',
    address: 'خیابان ولیعصر پلاک ۲۲',
    postalCode: '1987654321',
    items: [
      {
        productId: 1,
        nameEn: 'Serum',
        nameFa: 'سرم ویتامین سی',
        variantLabel: '30ml',
        quantity: 2,
        unitPriceUsd: 1000,
        unitPriceIrr: 500_000,
      },
    ],
    subtotalIrr: 1_000_000,
    shippingFeeIrr: 65_000,
    discountIrr: 100_000,
    totalIrr: 965_000,
    paymentMethod: 'zarinpal',
  });
  for (const needle of [
    'CB-ABC-12',
    'مریم رضایی',
    '09121234567',
    'تهران',
    'خیابان ولیعصر پلاک ۲۲',
    '1987654321',
    'سرم ویتامین سی',
    'درگاه زرین‌پال',
  ]) {
    assert.ok(adminMsg.includes(needle), `Admin SMS missing required field: ${needle}`);
  }

  // 9. Sales & Revenue Accounting summary (custom range, journal entries, breakdowns, ledger)
  const accOrders = [
    {
      id: 101,
      orderNumber: 'CB-ACC-1',
      status: 'delivered',
      paymentStatus: 'paid',
      paymentMethod: 'zarinpal',
      customerName: 'سارا احمدی',
      subtotalIrr: 1_000_000,
      discountIrr: 100_000,
      shippingFeeIrr: 60_000,
      actualShippingCostIrr: 70_000,
      packagingCostIrr: 15_000,
      totalIrr: 960_000,
      createdAt: new Date('2026-10-15T10:00:00Z'),
    },
    {
      id: 102,
      orderNumber: 'CB-ACC-2',
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: 'wallet',
      customerName: 'مینا کریمی',
      subtotalIrr: 600_000,
      discountIrr: 0,
      shippingFeeIrr: 40_000,
      actualShippingCostIrr: 40_000,
      packagingCostIrr: 10_000,
      totalIrr: 640_000,
      createdAt: new Date('2026-12-18T12:00:00Z'),
    },
    {
      id: 103,
      orderNumber: 'CB-ACC-3',
      status: 'cancelled',
      paymentStatus: 'failed',
      paymentMethod: 'zarinpal',
      customerName: 'رضا حسینی',
      subtotalIrr: 500_000,
      discountIrr: 0,
      shippingFeeIrr: 0,
      actualShippingCostIrr: 0,
      packagingCostIrr: 0,
      totalIrr: 500_000,
      createdAt: new Date('2026-12-19T12:00:00Z'),
    },
    {
      id: 104,
      orderNumber: 'CB-ACC-4',
      status: 'returned',
      paymentStatus: 'paid',
      paymentMethod: 'wallet',
      customerName: 'نرگس موسوی',
      subtotalIrr: 300_000,
      discountIrr: 0,
      shippingFeeIrr: 30_000,
      actualShippingCostIrr: 30_000,
      packagingCostIrr: 10_000,
      totalIrr: 330_000,
      createdAt: new Date('2026-12-19T15:00:00Z'),
    },
  ];
  const accSnaps = [
    {
      orderId: 101,
      productId: 10,
      productNameFa: 'سرم نیاسینامید',
      productNameEn: 'Niacinamide Serum',
      category: 'serums',
      quantity: 2,
      unitCostIrr: 250_000,
      unitSaleIrr: 500_000,
      unitDiscountIrr: 50_000,
      lineRevenueIrr: 900_000,
      lineCostIrr: 500_000,
      lineGrossProfitIrr: 400_000,
      createdAt: new Date('2026-10-15T10:00:00Z'),
    },
    {
      orderId: 102,
      productId: 11,
      productNameFa: 'ضدآفتاب',
      productNameEn: 'Sunscreen',
      category: 'sunscreens',
      quantity: 1,
      unitCostIrr: 350_000,
      unitSaleIrr: 600_000,
      unitDiscountIrr: 0,
      lineRevenueIrr: 600_000,
      lineCostIrr: 350_000,
      lineGrossProfitIrr: 250_000,
      createdAt: new Date('2026-12-18T12:00:00Z'),
    },
  ];
  const accEntries = [
    {
      id: 1,
      entryType: 'expense',
      category: 'ads',
      title: 'تبلیغات اینستاگرام',
      amountIrr: 200_000,
      entryDate: '2026-11-10',
      notes: '',
      createdAt: new Date('2026-11-10T10:00:00Z'),
    },
    {
      id: 2,
      entryType: 'income',
      category: 'offline_sale',
      title: 'فروش تلفنی',
      amountIrr: 150_000,
      entryDate: '2026-12-05',
      notes: '',
      createdAt: new Date('2026-12-05T10:00:00Z'),
    },
    {
      id: 3,
      entryType: 'expense',
      category: 'packaging',
      title: 'خرید کارتن',
      amountIrr: 50_000,
      entryDate: '2025-01-01', // Outside custom range
      notes: '',
      createdAt: new Date('2025-01-01T10:00:00Z'),
    },
  ];

  // Even with period='daily', custom fromDate/toDate MUST include both Oct & Dec orders
  const accSummary = computeAccountingSummary({
    period: 'daily',
    fromDate: '2026-10-01',
    toDate: '2026-12-31',
    orders: accOrders,
    snapshots: accSnaps,
    entries: accEntries,
  });
  assert.equal(accSummary.paidOrderCount, 2, 'Custom range must include both paid orders');
  assert.equal(accSummary.cancelledOrderCount, 1);
  assert.equal(accSummary.returnedOrderCount, 1);
  assert.equal(accSummary.cancelledValueIrr, 500_000);
  assert.equal(accSummary.returnedValueIrr, 330_000);
  assert.equal(accSummary.totalCollectedIrr, 1_600_000);
  assert.equal(accSummary.averageOrderValueIrr, 800_000);
  assert.equal(accSummary.grossProductRevenueIrr, 1_500_000);
  assert.equal(accSummary.totalProductCostIrr, 850_000);
  // orderNet = (900-500+60-70-15) + (600-350+40-40-10) = 375,000 + 240,000 = 615,000
  assert.equal(accSummary.netProfitIrr, 615_000);
  assert.equal(accSummary.extraIncomeIrr, 150_000);
  assert.equal(accSummary.operatingExpensesIrr, 200_000, 'Out-of-range 2025 entry must be excluded');
  // finalNet = 615,000 + 150,000 - 200,000 = 565,000
  assert.equal(accSummary.finalNetProfitIrr, 565_000);
  assert.equal(accSummary.paymentBreakdown.length, 2);
  assert.equal(accSummary.expenseByCategory[0]?.category, 'ads');
  assert.equal(accSummary.expenseByCategory[0]?.amountIrr, 200_000);
  assert.equal(accSummary.timeline.length, 2);
  assert.equal(accSummary.orderLedger.length, 4);
  assert.equal(accSummary.orderLedger.find((r) => r.id === 103)?.netProfitIrr, 0);

  // 10. External Accounting Adapters (URL safety, Rial conversion, VAT, HMAC, honest creds)
  assert.equal(validateSafeExternalUrl('https://api.hesabfa.com/v1').ok, true);
  assert.equal(validateSafeExternalUrl('http://127.0.0.1:8080/hook').ok, false);
  assert.equal(validateSafeExternalUrl('http://localhost/hook').ok, false);
  assert.equal(validateSafeExternalUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafeExternalUrl('http://192.168.1.10/api').ok, false);
  assert.equal(validateSafeExternalUrl('http://10.0.0.1/api').ok, false);
  assert.equal(validateSafeExternalUrl('https://user:pass@example.com/hook').ok, false);
  assert.equal(validateSafeExternalUrl('ftp://example.com/file').ok, false);

  const invoicePayload = buildOrderAccountingPayload({
    settings: {
      ...DEFAULT_ACCOUNTING_INTEGRATION,
      invoicePrefix: 'CB',
      currencyUnit: 'rial',
      taxPercent: 10,
      defaultBankCode: '1101',
      defaultIncomeAccountCode: '4101',
    },
    order: {
      id: 50,
      orderNumber: 'ORD-50',
      status: 'confirmed',
      paymentMethod: 'zarinpal',
      subtotalIrr: 100_000,
      discountIrr: 10_000,
      shippingFeeIrr: 15_000,
      totalIrr: 105_000,
      items: [{ productId: 1, nameFa: 'سرم', nameEn: 'Serum', quantity: 2, unitPriceIrr: 50_000 }],
      shippingDetails: { fullName: 'سارا', phone: '09120000000', province: 'تهران', city: 'تهران', address: 'ولیعصر', postalCode: '1234567890' },
      createdAt: new Date('2026-12-20T10:00:00Z'),
    },
  });
  assert.equal(invoicePayload.invoiceRef, 'CB-ORD-50');
  assert.equal(invoicePayload.currency, 'IRR');
  assert.equal(invoicePayload.subtotal, 1_000_000);
  assert.equal(invoicePayload.discount, 100_000);
  assert.equal(invoicePayload.shippingFee, 150_000);
  // taxable = 900,000, tax 10% = 90,000, grandTotal = 1,050,000 + 90,000 = 1,140,000
  assert.equal(invoicePayload.taxAmount, 90_000);
  assert.equal(invoicePayload.grandTotal, 1_140_000);

  const entryPayload = buildEntryAccountingPayload({
    settings: { ...DEFAULT_ACCOUNTING_INTEGRATION, currencyUnit: 'rial', defaultExpenseAccountCode: '5101' },
    entry: { id: 9, entryType: 'expense', category: 'ads', title: 'تبلیغ', amountIrr: 25_000, entryDate: '2026-12-20', notes: '' },
  });
  assert.equal(entryPayload.amount, 250_000);
  assert.equal(entryPayload.accountCode, '5101');
  assert.equal(entryPayload.currency, 'IRR');

  const sig1 = signAccountingWebhookPayload('my-secret', '1700000000', '{"a":1}');
  const sig2 = signAccountingWebhookPayload('my-secret', '1700000000', '{"a":1}');
  const sig3 = signAccountingWebhookPayload('other-secret', '1700000000', '{"a":1}');
  assert.equal(sig1.length, 64);
  assert.equal(sig1, sig2);
  assert.notEqual(sig1, sig3);

  const origH = process.env.HESABFA_API_KEY;
  delete process.env.HESABFA_API_KEY;
  const hesabfaTest = await testAccountingConnection('hesabfa');
  assert.equal(hesabfaTest.ok, false);
  assert.equal(hesabfaTest.status, 'requires_credentials');
  if (origH) process.env.HESABFA_API_KEY = origH;

  const exportTest = await testAccountingConnection('export_only');
  assert.equal(exportTest.ok, true);

  const connectors = getAccountingConnectorStatuses();
  const sepIdx = connectors.findIndex((c) => c.provider === 'sepidar');
  const bazIdx = connectors.findIndex((c) => c.provider === 'bazarjoo');
  assert.ok(bazIdx === sepIdx + 1, 'Bazarjoo must appear right below Sepidar');

  const origB = process.env.BAZARJOO_API_KEY;
  delete process.env.BAZARJOO_API_KEY;
  const bazarjooTest = await testAccountingConnection('bazarjoo');
  assert.equal(bazarjooTest.ok, false);
  assert.equal(bazarjooTest.status, 'requires_credentials');
  if (origB) process.env.BAZARJOO_API_KEY = origB;

  console.log('ALL COMMERCE & SMART FEATURE TESTS PASSED (10/10 groups).');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
