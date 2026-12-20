import { ProductActiveIngredient, WeeklyScheduleItem } from '../../src/db/schema.ts';

export interface SkinProfileInput {
  skinType: string;
  sensitivityLevel: string;
  concerns: string[];
  allergies: string[];
  isPregnant: boolean;
  isBreastfeeding: boolean;
  activeMedications: string;
  budgetMin: number;
  budgetPreferred: number;
  budgetMax: number;
  routineTier: string;
}

export interface ProductCandidate {
  id: number;
  sku: string;
  nameEn: string;
  nameFa: string;
  brand: string;
  category: string;
  imageUrl: string;
  fullIngredients: string[];
  activeIngredients: ProductActiveIngredient[];
  skinSuitability: string[];
  intendedConcerns: string[];
  applicationMethodEn: string;
  applicationMethodFa: string;
  quantityEn: string;
  quantityFa: string;
  frequency: string;
  waitingSeconds: number;
  warningsEn: string;
  warningsFa: string;
  contraindicatedFlags: string[];
  priceUsd: number;
  priceIrr: number;
  stock: number;
  isAvailable: boolean;
  status: string;
}

export interface DeterministicRoutinePlan {
  selectedProducts: {
    cleanser?: ProductCandidate;
    toner?: ProductCandidate;
    serum?: ProductCandidate;
    treatment?: ProductCandidate;
    moisturizer?: ProductCandidate;
    sunscreen?: ProductCandidate;
    mask?: ProductCandidate;
    hairCare?: ProductCandidate;
  };
  excludedReasons: Array<{ productName: string; reasonEn: string; reasonFa: string }>;
  totalCostUsd: number;
  totalCostIrr: number;
  withinBudget: boolean;
  redFlagsDetected: string[];
  weeklySchedule: WeeklyScheduleItem[];
}

export function evaluateDeterministicSafetyAndProducts(
  profile: SkinProfileInput,
  catalog: ProductCandidate[]
): DeterministicRoutinePlan {
  const excludedReasons: Array<{ productName: string; reasonEn: string; reasonFa: string }> = [];
  const redFlagsDetected: string[] = [];

  if (profile.isPregnant) redFlagsDetected.push('pregnancy_safety_filter_active');
  if (profile.isBreastfeeding) redFlagsDetected.push('breastfeeding_safety_filter_active');
  if (profile.sensitivityLevel === 'high') redFlagsDetected.push('high_sensitivity_barrier_priority');
  if (profile.activeMedications.trim().length > 0) redFlagsDetected.push('concurrent_medication_screen');

  const safeProducts = catalog.filter((p) => {
    if (p.status !== 'active' || !p.isAvailable || p.stock <= 0) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: 'Currently out of stock or inactive in catalog',
        reasonFa: 'در حال حاضر ناموجود یا غیرفعال است',
      });
      return false;
    }

    if (profile.isPregnant && p.contraindicatedFlags.includes('pregnancy')) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: 'Excluded by deterministic pregnancy safety rule',
        reasonFa: 'طبق قانون ایمنی بارداری حذف شد',
      });
      return false;
    }

    if (profile.isBreastfeeding && p.contraindicatedFlags.includes('breastfeeding')) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: 'Excluded by deterministic breastfeeding safety rule',
        reasonFa: 'طبق قانون ایمنی دوران شیردهی حذف شد',
      });
      return false;
    }

    if (profile.sensitivityLevel === 'high' && p.contraindicatedFlags.includes('high_sensitivity')) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: 'Excluded to protect highly sensitive skin barrier',
        reasonFa: 'برای محافظت از پوست بسیار حساس حذف شد',
      });
      return false;
    }

    const lowerAllergies = profile.allergies.map((a) => a.toLowerCase().trim()).filter(Boolean);
    const hasAllergen = lowerAllergies.some((allergy) =>
      p.fullIngredients.some((ing) => ing.toLowerCase().includes(allergy))
    );
    if (hasAllergen) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: 'Contains user-reported allergen',
        reasonFa: 'حاوی ماده حساسیت‌زای گزارش‌شده توسط کاربر است',
      });
      return false;
    }

    return true;
  });

  const preferredToman =
    profile.budgetPreferred > 50_000
      ? profile.budgetPreferred
      : profile.budgetPreferred * 68_000;
  const maxToman =
    profile.budgetMax > 50_000 ? profile.budgetMax : profile.budgetMax * 68_000;

  const scoreProduct = (p: ProductCandidate): number => {
    let score = 0;
    if (p.skinSuitability.includes(profile.skinType)) score += 10;
    for (const concern of profile.concerns) {
      if (p.intendedConcerns.includes(concern)) score += 6;
    }
    const prodToman = p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680);
    if (prodToman <= preferredToman / 3) score += 3;
    return score;
  };

  const pickBest = (categories: string[]): ProductCandidate | undefined => {
    const candidates = safeProducts
      .filter((p) => categories.includes(p.category))
      .sort((a, b) => scoreProduct(b) - scoreProduct(a));
    return candidates[0];
  };

  const cleanser = pickBest(['cleansers']);
  const moisturizer = pickBest(['moisturizers']);
  const sunscreen = pickBest(['sunscreens']);

  let toner: ProductCandidate | undefined;
  let serum: ProductCandidate | undefined;
  let treatment: ProductCandidate | undefined;
  let mask: ProductCandidate | undefined;
  let hairCare: ProductCandidate | undefined;

  const tomanOf = (p?: ProductCandidate) =>
    p ? (p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680)) : 0;

  let runningToman = tomanOf(cleanser) + tomanOf(moisturizer) + tomanOf(sunscreen);

  if (profile.routineTier === 'balanced' || profile.routineTier === 'advanced') {
    const bestSerum = pickBest(['serums']);
    if (bestSerum && runningToman + tomanOf(bestSerum) <= maxToman + 1_000_000) {
      serum = bestSerum;
      runningToman += tomanOf(bestSerum);
    }
  }

  if (
    profile.routineTier === 'advanced' ||
    profile.concerns.includes('acne') ||
    profile.concerns.includes('dark_spots') ||
    profile.concerns.includes('post_acne_marks')
  ) {
    const bestTreatment = pickBest(['treatments', 'exfoliants']);
    if (bestTreatment && runningToman + tomanOf(bestTreatment) <= maxToman + 1_500_000) {
      const isStrongAcidOrRetinoid =
        bestTreatment.contraindicatedFlags.includes('retinoid_conflict') ||
        bestTreatment.contraindicatedFlags.includes('acid_conflict');
      if (!(profile.sensitivityLevel === 'high' && isStrongAcidOrRetinoid)) {
        treatment = bestTreatment;
        runningToman += tomanOf(bestTreatment);
      }
    }
  }

  if (profile.routineTier === 'advanced') {
    const bestToner = pickBest(['toners']);
    if (bestToner && runningToman + tomanOf(bestToner) <= maxToman + 1_000_000) {
      toner = bestToner;
      runningToman += tomanOf(bestToner);
    }
    const bestMask = pickBest(['masks']);
    if (bestMask && runningToman + tomanOf(bestMask) <= maxToman + 1_500_000) {
      mask = bestMask;
      runningToman += tomanOf(bestMask);
    }
  }

  const wantsHairCare = profile.concerns.some((c) =>
    ['hair_thinning', 'scalp_oiliness', 'scalp_dryness', 'hair_damage'].includes(c)
  );
  if (wantsHairCare) {
    const bestHair = pickBest(['hair_serums', 'hair_shampoos', 'hair_masks', 'scalp_care']);
    if (bestHair && runningToman + tomanOf(bestHair) <= maxToman + 2_500_000) {
      hairCare = bestHair;
      runningToman += tomanOf(bestHair);
    }
  }

  if (runningToman > maxToman && profile.routineTier === 'basic') {
    treatment = undefined;
    serum = undefined;
    toner = undefined;
    mask = undefined;
    hairCare = undefined;
    runningToman = tomanOf(cleanser) + tomanOf(moisturizer) + tomanOf(sunscreen);
  }

  const runningCents =
    (cleanser?.priceUsd || 0) +
    (toner?.priceUsd || 0) +
    (serum?.priceUsd || 0) +
    (treatment?.priceUsd || 0) +
    (moisturizer?.priceUsd || 0) +
    (sunscreen?.priceUsd || 0) +
    (mask?.priceUsd || 0) +
    (hairCare?.priceUsd || 0);

  const hasTargetedActive = Boolean(treatment);
  const weeklySchedule: WeeklyScheduleItem[] = [
    {
      day: 'Mon',
      focusEn: 'Barrier Hydration & UV Shield',
      focusFa: 'آبرسانی سد دفاعی و محافظت UV',
      specialActionEn: hasTargetedActive ? 'Evening active treatment night (1/2)' : 'Gentle barrier care',
      specialActionFa: hasTargetedActive ? 'شب درمان فعال (۱ از ۲)' : 'مراقبت ملایم سد دفاعی',
      isRestDay: false,
    },
    {
      day: 'Tue',
      focusEn: 'Barrier Recovery Day',
      focusFa: 'روز استراحت و ریکاوری پوست',
      specialActionEn: 'No exfoliants — focus on ceramide moisture',
      specialActionFa: 'بدون لایه‌بردار — تمرکز بر مرطوب‌کننده سرامیدی',
      isRestDay: true,
    },
    {
      day: 'Wed',
      focusEn: 'Tone & Clarity Maintenance',
      focusFa: 'تنظیم رنگ و شفافیت پوست',
      specialActionEn: mask ? 'Overnight barrier recovery mask' : 'Gentle hydration focus',
      specialActionFa: mask ? 'ماسک شب ترمیم‌کننده سد دفاعی' : 'تمرکز بر آبرسانی ملایم',
      isRestDay: false,
    },
    {
      day: 'Thu',
      focusEn: 'Targeted Evening Care',
      focusFa: 'مراقبت هدفمند شبانه',
      specialActionEn: hasTargetedActive ? 'Evening active treatment night (2/2)' : 'Soothing peptide/niacinamide care',
      specialActionFa: hasTargetedActive ? 'شب درمان فعال (۲ از ۲)' : 'مراقبت آرام‌بخش نیاسینامید',
      isRestDay: false,
    },
    {
      day: 'Fri',
      focusEn: 'Barrier Recovery Day',
      focusFa: 'روز استراحت و بازیابی',
      specialActionEn: 'Cleanse, hydrate, protect — rest from actives',
      specialActionFa: 'شستشو، آبرسانی، محافظت — استراحت از ترکیبات فعال',
      isRestDay: true,
    },
    {
      day: 'Sat',
      focusEn: 'Soothing Hydration & UV Care',
      focusFa: 'آبرسانی تسکین‌دهنده و ضدآفتاب',
      specialActionEn: hairCare ? 'Scalp/Hair deep nourishment day' : mask ? 'Recovery mask night' : 'Consistent gentle routine',
      specialActionFa: hairCare ? 'روز تقویت مو و اسکالپ' : mask ? 'شب ماسک ترمیم‌کننده' : 'روتین منظم و ملایم',
      isRestDay: false,
    },
    {
      day: 'Sun',
      focusEn: 'Weekly Reflection & Tolerance Check',
      focusFa: 'بازبینی هفتگی و بررسی سازگاری پوست',
      specialActionEn: 'Log comfort & hydration feel in Skin Journey',
      specialActionFa: 'ثبت حس راحتی و رطوبت در سفر پوستی',
      isRestDay: true,
    },
  ];

  return {
    selectedProducts: {
      cleanser,
      toner,
      serum,
      treatment,
      moisturizer,
      sunscreen,
      mask,
      hairCare,
    },
    excludedReasons,
    totalCostUsd: runningCents,
    totalCostIrr: runningToman,
    withinBudget: runningToman <= maxToman,
    redFlagsDetected,
    weeklySchedule,
  };
}

export function evaluateProductSafetyFit(
  profile: SkinProfileInput | null,
  activeRoutineProducts: ProductCandidate[],
  product: ProductCandidate
): {
  status: 'compatible' | 'caution' | 'avoid';
  reasonsEn: string[];
  reasonsFa: string[];
} {
  const reasonsEn: string[] = [];
  const reasonsFa: string[] = [];
  let status: 'compatible' | 'caution' | 'avoid' = 'compatible';

  if (profile) {
    if (profile.isPregnant && product.contraindicatedFlags.includes('pregnancy')) {
      status = 'avoid';
      reasonsEn.push('Contraindicated during pregnancy.');
      reasonsFa.push('مصرف در دوران بارداری توصیه نمی‌شود.');
    }
    if (profile.isBreastfeeding && product.contraindicatedFlags.includes('breastfeeding')) {
      status = 'avoid';
      reasonsEn.push('Contraindicated during breastfeeding.');
      reasonsFa.push('مصرف در دوران شیردهی توصیه نمی‌شود.');
    }
    const lowerAllergies = profile.allergies.map((a) => a.toLowerCase().trim()).filter(Boolean);
    if (lowerAllergies.some((a) => product.fullIngredients.some((ing) => ing.toLowerCase().includes(a)))) {
      status = 'avoid';
      reasonsEn.push('Contains an allergen listed in your profile.');
      reasonsFa.push('حاوی ترکیب حساسیت‌زای ثبت‌شده در پروفایل شماست.');
    }
    if (status !== 'avoid' && profile.sensitivityLevel === 'high' && product.contraindicatedFlags.includes('high_sensitivity')) {
      status = 'caution';
      reasonsEn.push('Potent active — patch-test carefully for high sensitivity.');
      reasonsFa.push('ترکیب فعال قوی — برای پوست بسیار حساس با احتیاط تست شود.');
    }
    const isHairProduct = ['hair_shampoos', 'hair_serums', 'hair_masks', 'scalp_care'].includes(product.category);
    if (!isHairProduct && !product.skinSuitability.includes(profile.skinType) && status === 'compatible') {
      status = 'caution';
      reasonsEn.push(`Formulated primarily for ${product.skinSuitability.join(', ')} skin.`);
      reasonsFa.push('فرمولاسیون این محصول بیشتر برای تیپ‌های دیگر پوست طراحی شده است.');
    }
  }

  const activeFlags = new Set(activeRoutineProducts.flatMap((p) => p.contraindicatedFlags));
  if (
    status !== 'avoid' &&
    ((product.contraindicatedFlags.includes('retinoid_conflict') && activeFlags.has('acid_conflict')) ||
      (product.contraindicatedFlags.includes('acid_conflict') && activeFlags.has('retinoid_conflict')))
  ) {
    status = 'caution';
    reasonsEn.push('Do not layer in the same evening with your active exfoliant/retinoid.');
    reasonsFa.push('در یک شب هم‌زمان با لایه‌بردار اسیدی یا رتینوئید روتین فعلی مصرف نشود.');
  }

  if (reasonsEn.length === 0) {
    reasonsEn.push('Safety-compatible with your current profile and routine.');
    reasonsFa.push('از نظر ایمنی با پروفایل و روتین فعلی شما کاملاً سازگار است.');
  }

  return { status, reasonsEn, reasonsFa };
}
