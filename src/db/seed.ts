import { and, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { SEED_INGREDIENTS, SEED_PRODUCTS } from '../data/catalogSeedData.ts';
import {
  communityReplies,
  communityTopics,
  productReviews,
  products,
  promoCodes,
  scientificIngredients,
  topicVotes,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      // Fast single-roundtrip check on warm/serverless cold starts
      const [{ value: existingProductCount }] = await db.select({ value: count() }).from(products);
      const [{ value: existingPromoCount }] = await db.select({ value: count() }).from(promoCodes);
      if (Number(existingProductCount) >= SEED_PRODUCTS.length && Number(existingPromoCount) > 0) {
        return;
      }

      await db.insert(scientificIngredients).values(SEED_INGREDIENTS).onConflictDoNothing();
      await db.insert(products).values(SEED_PRODUCTS).onConflictDoNothing();
      for (const item of SEED_PRODUCTS) {
        await db
          .update(products)
          .set({
            shortDescEn: item.shortDescEn,
            shortDescFa: item.shortDescFa,
            longDescEn: item.longDescEn,
            longDescFa: item.longDescFa,
            originCountry: item.originCountry,
          })
          .where(and(eq(products.sku, item.sku), eq(products.shortDescEn, '')));
      }

      // Seed initial product reviews & community Q&A topics once if tables are empty
      const [{ value: reviewsCount }] = await db.select({ value: count() }).from(productReviews);
      const [{ value: topicsCount }] = await db.select({ value: count() }).from(communityTopics);

      if (reviewsCount === 0 || topicsCount === 0) {
        await db
          .insert(users)
          .values([
            {
              uid: 'beautyt-community-sara',
              email: 'sara.community@beautyt.local',
              displayName: 'سارا محمدی',
              role: 'user',
              consentAccepted: true,
            },
            {
              uid: 'beautyt-community-aria',
              email: 'aria.community@beautyt.local',
              displayName: 'آریا راد',
              role: 'user',
              consentAccepted: true,
            },
          ])
          .onConflictDoNothing();

        const [saraUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, 'beautyt-community-sara'))
          .limit(1);
        const [ariaUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, 'beautyt-community-aria'))
          .limit(1);

        if (saraUser && ariaUser) {
          if (reviewsCount === 0) {
            const firstProducts = await db.select().from(products).orderBy(products.id).limit(4);
            if (firstProducts.length > 0) {
              const seedReviews = [
                {
                  productId: firstProducts[0].id,
                  userId: saraUser.id,
                  authorName: 'سارا محمدی',
                  skinTypeSnapshot: 'sensitive',
                  rating: 5,
                  comment:
                    'پوست من خیلی به شوینده‌ها واکنش نشون میده ولی بعد از دو هفته استفاده اصلاً حس کشیدگی یا قرمزی نداشتم و کاملاً ملایمه.',
                },
                ...(firstProducts[1]
                  ? [
                      {
                        productId: firstProducts[1].id,
                        userId: ariaUser.id,
                        authorName: 'آریا راد',
                        skinTypeSnapshot: 'combination',
                        rating: 5,
                        comment:
                          'جذب بسیار سریع بدون چسبندگی؛ چربی ناحیه T بعد از سه هفته کاملاً متعادل شد و منافذ خیلی تمیزتر دیده میشن.',
                      },
                    ]
                  : []),
                ...(firstProducts[2]
                  ? [
                      {
                        productId: firstProducts[2].id,
                        userId: saraUser.id,
                        authorName: 'سارا محمدی',
                        skinTypeSnapshot: 'dry',
                        rating: 5,
                        comment:
                          'شب‌ها بعد از سرم استفاده می‌کنم، تا صبح رطوبت پوست رو نگه می‌داره و پوسته‌ریزی اطراف بینی کامل برطرف شد.',
                      },
                    ]
                  : []),
              ];
              await db.insert(productReviews).values(seedReviews);
            }
          }

          if (topicsCount === 0) {
            const insertedTopics = await db
              .insert(communityTopics)
              .values([
                {
                  userId: saraUser.id,
                  authorName: 'سارا محمدی',
                  title: 'ترکیب نیاسینامید ۴٪ با آزلائیک اسید برای جای جوش چطوره؟',
                  body: 'پوستم مختلط و کمی حساسه. می‌خوام بدونم بهتره نیاسینامید رو صبح بزنم و آزلائیک رو شب، یا میشه هر دو رو یک شب پشت سر هم استفاده کرد؟ تجربه شما چیه؟',
                  category: 'ingredients',
                  skinTypeTag: 'combination',
                },
                {
                  userId: ariaUser.id,
                  authorName: 'آریا راد',
                  title: 'تجربه شما از سرم پپتید و رزماری برای چربی کف سر و تراکم مو',
                  body: 'حدود سه هفته است شامپوی رزماری بدون سولفات و سرم ریشه مو رو شروع کردم. چربی کف سرم خیلی بهتر شده. چند هفته طول کشید تا کاهش ریزش رو واضح ببینید؟',
                  category: 'haircare',
                  skinTypeTag: 'oily',
                },
                {
                  userId: saraUser.id,
                  authorName: 'سارا محمدی',
                  title: 'بین سرم شب رتینال و لایه‌بردار BHA چند شب فاصله بذاریم؟',
                  body: 'برای پوست‌های نرمال تا چرب که تازه می‌خوان رتینال ۰.۰۵٪ رو وارد روتین کنن، هفته‌ای دو شب کافیه یا با BHA تداخل ایجاد می‌کنه؟',
                  category: 'routine',
                  skinTypeTag: 'oily',
                },
              ])
              .returning();

            if (insertedTopics.length > 0) {
              await db.insert(communityReplies).values([
                {
                  topicId: insertedTopics[0].id,
                  userId: ariaUser.id,
                  authorName: 'آریا راد',
                  body: 'من دقیقاً همین ترکیب رو استفاده می‌کنم؛ صبح‌ها نیاسینامید + ضدآفتاب و یک شب در میون آزلائیک اسید روی پوست کاملاً خشک، هیچ سوزشی ایجاد نکرد.',
                },
                ...(insertedTopics[1]
                  ? [
                      {
                        topicId: insertedTopics[1].id,
                        userId: saraUser.id,
                        authorName: 'سارا محمدی',
                        body: 'برای من از هفته ششم تغییر حجم و کمتر شدن ریزش موقع شستشو کاملاً محسوس بود، مخصوصاً وقتی روی کف سر تمیز ماساژ میدم.',
                      },
                    ]
                  : []),
              ]);
            }
          }
        }
      }

      // Seed initial topic likes/dislikes once if empty so Most Interactive filter has realistic engagement
      const [{ value: votesCount }] = await db.select({ value: count() }).from(topicVotes);
      if (votesCount === 0) {
        const seedTopics = await db.select().from(communityTopics).orderBy(communityTopics.id).limit(3);
        const [saraUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, 'beautyt-community-sara'))
          .limit(1);
        const [ariaUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, 'beautyt-community-aria'))
          .limit(1);

        if (saraUser && ariaUser && seedTopics.length > 0) {
          const initialVotes = [
            { topicId: seedTopics[0].id, userId: saraUser.id, vote: 1 },
            { topicId: seedTopics[0].id, userId: ariaUser.id, vote: 1 },
            ...(seedTopics[1]
              ? [{ topicId: seedTopics[1].id, userId: saraUser.id, vote: 1 }]
              : []),
          ];
          await db.insert(topicVotes).values(initialVotes).onConflictDoNothing();
        }
      }

      const [{ value: promoCount }] = await db.select({ value: count() }).from(promoCodes);
      if (promoCount === 0) {
        await db
          .insert(promoCodes)
          .values({
            code: 'SCIENCE10',
            titleFa: '۱۰٪ تخفیف علمی فعال شد',
            titleEn: '10% Science discount applied',
            discountType: 'percent',
            discountPercent: 10,
            discountAmountIrr: 0,
            maxDiscountIrr: null,
            freeShipping: false,
            scope: 'all',
            productIds: [],
            minOrderIrr: 0,
            maxOrderIrr: null,
            usageLimit: null,
            usedCount: 0,
            perUserLimit: 0,
            firstOrderOnly: false,
            isActive: true,
          })
          .onConflictDoNothing();
      }
    } catch (error) {
      seedPromise = null;
      console.error('Database seed warning:', error);
    }
  })();
  return seedPromise;
}
