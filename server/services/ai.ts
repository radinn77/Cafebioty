import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from '../../src/db/index.ts';
import { aiUsageLogs } from '../../src/db/schema.ts';
import { ProductCandidate, SkinProfileInput } from './scienceEngine.ts';
import {
  normalizeSkinComparisonResult,
  type SkinComparisonAnalysisResult,
  type SkinMetricItem,
} from '../../src/lib/skinTrackingSchedule.ts';

const GEMINI_MODEL_PRIMARY = 'gemini-4-hydrogen';
const GEMINI_MODEL_LITE = 'gemini-3.5-flash-lite';
const OPENAI_BASE_URL = 'https://api.openai.com/v1';

type ActiveProvider = 'openai' | 'gemini';

let cachedOpenAiVisionModel: string | null = null;
let cachedOpenAiTextModel: string | null = null;

function getOpenAiApiKey(): string | null {
  const key = (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || '').trim();
  if (!key || key === 'MY_OPENAI_API_KEY' || key === 'MY_GPT_API_KEY') return null;
  return key;
}

function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function resolveProvider(): ActiveProvider {
  const forced = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  const openAiKey = getOpenAiApiKey();
  const geminiKey = getGeminiApiKey();

  if (forced === 'gemini' && geminiKey) return 'gemini';
  if ((forced === 'openai' || forced === 'gpt') && openAiKey) return 'openai';
  if (openAiKey) return 'openai';
  if (geminiKey) return 'gemini';

  throw new Error(
    'کلید API هوش مصنوعی تنظیم نشده است. لطفاً کلید OPENAI_API_KEY (یا GPT_API_KEY) را در بخش Settings > Secrets اضافه کنید.'
  );
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'کلید API تنظیم نشده است. لطفاً OPENAI_API_KEY یا GEMINI_API_KEY را در Settings > Secrets اضافه کنید.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaOrRateLimitError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('billing') ||
    lower.includes('insufficient_quota') ||
    lower.includes('rate limit')
  );
}

function isRetryableGeminiError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();
  return (
    isQuotaOrRateLimitError(error) ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found')
  );
}

async function callGeminiGenerateContent(params: {
  contents: unknown;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
  preferredThinkingLevel?: ThinkingLevel;
}): Promise<{ text: string; modelUsed: string }> {
  const client = getGeminiClient();
  const primaryThinking = params.preferredThinkingLevel ?? ThinkingLevel.LOW;
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> = [
    { model: GEMINI_MODEL_PRIMARY, thinkingLevel: primaryThinking, delayMs: 0 },
    { model: GEMINI_MODEL_LITE, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 250 },
    { model: GEMINI_MODEL_LITE, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 800 },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const config: Record<string, unknown> = {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
      };
      if (params.responseMimeType) {
        config.responseMimeType = params.responseMimeType;
      }
      if (params.responseSchema) {
        config.responseSchema = params.responseSchema;
      }

      const response = await client.models.generateContent({
        model: attempt.model,
        contents: params.contents as never,
        config: config as never,
      });
      return { text: response.text ?? '', modelUsed: attempt.model };
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Gemini request failed');
}

function formatAiError(provider: ActiveProvider, error: unknown): Error {
  const raw = error instanceof Error ? error.message : String(error || 'AI request failed');
  const lower = raw.toLowerCase();

  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthorized')
  ) {
    return new Error(
      provider === 'openai'
        ? 'کلید OPENAI_API_KEY / GPT_API_KEY نامعتبر است یا دسترسی ندارد. لطفاً کلید را در بخش Settings > Secrets بررسی کنید.'
        : 'کلید GEMINI_API_KEY نامعتبر است یا دسترسی ندارد. لطفاً کلید را در بخش Settings > Secrets بررسی کنید.'
    );
  }

  if (isQuotaOrRateLimitError(error)) {
    return new Error(
      provider === 'openai'
        ? 'سهمیه یا اعتبار حساب OpenAI (GPT) کافی نیست یا به سقف درخواست رسیده است.'
        : 'سهمیه فعلی API رایگان جمینی به سقف رسیده است. لطفاً چند لحظه بعد تلاش کنید.'
    );
  }

  return error instanceof Error ? error : new Error(raw);
}

function parseJsonObject<T = Record<string, unknown>>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(withoutFences) as T;
}

async function discoverOpenAiModel(apiKey: string, needsVision: boolean): Promise<string | null> {
  try {
    const res = await fetch(`${OPENAI_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = (data.data || []).map((m) => String(m.id || '')).filter(Boolean);
    if (ids.length === 0) return null;

    const preferredOrder = [
      'gpt-4o-mini',
      'gpt-4.1-mini',
      'gpt-4o',
      'gpt-4.1',
      'gpt-4-turbo',
    ];
    for (const candidate of preferredOrder) {
      if (ids.includes(candidate)) {
        if (needsVision) cachedOpenAiVisionModel = candidate;
        else cachedOpenAiTextModel = candidate;
        return candidate;
      }
    }

    const fallback = ids.find((id) => id.startsWith('gpt-4') && !id.includes('audio') && !id.includes('realtime'));
    if (fallback) {
      if (needsVision) cachedOpenAiVisionModel = fallback;
      else cachedOpenAiTextModel = fallback;
      return fallback;
    }
    return null;
  } catch {
    return null;
  }
}

type OpenAiMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } }
    >;

async function callOpenAiChat(params: {
  systemInstruction: string;
  userContent: OpenAiMessageContent;
  needsVision?: boolean;
  expectJson?: boolean;
}): Promise<{ text: string; modelUsed: string }> {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    throw new Error('کلید OPENAI_API_KEY یا GPT_API_KEY تنظیم نشده است.');
  }

  const needsVision = Boolean(params.needsVision);
  const envOverride = needsVision
    ? (process.env.OPENAI_VISION_MODEL || process.env.OPENAI_MODEL || process.env.GPT_MODEL || '').trim()
    : (process.env.OPENAI_MODEL || process.env.GPT_MODEL || '').trim();

  const initialCandidates = needsVision
    ? [envOverride, cachedOpenAiVisionModel, 'gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4.1']
    : [envOverride, cachedOpenAiTextModel, 'gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4.1'];

  const candidates = Array.from(new Set(initialCandidates.filter((m): m is string => Boolean(m))));

  const sendWithModel = async (model: string) => {
    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.userContent },
      ],
      temperature: 0.25,
    };
    if (params.expectJson) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`OpenAI API (${res.status}): ${errText || res.statusText}`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
      model?: string;
    };
    const content = json.choices?.[0]?.message?.content ?? '';
    return { text: content, modelUsed: json.model || model };
  };

  let lastError: unknown = null;
  for (const model of candidates) {
    try {
      const result = await sendWithModel(model);
      if (needsVision) cachedOpenAiVisionModel = model;
      else cachedOpenAiTextModel = model;
      return result;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const status = (err as { status?: number })?.status;
      const isModelIssue =
        status === 404 ||
        msg.includes('model_not_found') ||
        msg.includes('does not exist') ||
        msg.includes('not found');
      if (!isModelIssue) {
        throw err;
      }
    }
  }

  const discovered = await discoverOpenAiModel(apiKey, needsVision);
  if (discovered && !candidates.includes(discovered)) {
    return await sendWithModel(discovered);
  }

  throw lastError || new Error('پاسخی از سرویس OpenAI GPT دریافت نشد.');
}

async function logAiUsage(
  userId: number | null,
  taskType: string,
  model: string,
  estimatedTokens: number,
  status: 'success' | 'error',
  latencyMs: number
) {
  try {
    await db.insert(aiUsageLogs).values({
      userId,
      taskType,
      model,
      estimatedTokens,
      status,
      latencyMs,
    });
  } catch (err) {
    console.error('AI usage log error:', err);
  }
}

export async function analyzeFacialImagesWithGemini(
  userId: number,
  images: Array<{ angle: string; base64Data: string; mimeType: string }>,
  userNotes?: string
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty High-Precision Cosmetic Vision AI for skincare, scalp, and hair assessment. Perform careful, zone-by-zone visual inspection across facial regions and any visible hairline/scalp/hair strands, producing honest, concrete, non-diagnostic cosmetic insights in natural English and fluent Persian (Farsi).';

  const promptText = `Perform a high-precision multimodal cosmetic visual analysis of these photography angles (${images.map((i) => i.angle).join(', ')}).
${userNotes ? `User context & notes: ${userNotes}\n` : ''}
Inspect systematically across visible regions:
- Forehead & T-Zone: visible sebum/shine distribution, pore visibility, fine dehydration texture
- Cheeks & Perioral area: tone uniformity, visible redness/flushing, dry patches or flakiness
- Chin & Jawline: visible blemishes, clogged appearance, or post-blemish hyperpigmentation marks
- Hairline, Scalp & Hair Strands (if visible): scalp shine/buildup, dryness/flaking, root density appearance, strand frizz/dryness

STRICT RULES:
1. Never diagnose diseases (never mention acne vulgaris diagnosis, rosacea diagnosis, skin cancer, eczema, alopecia areata, melasma diagnosis, or fungal infection).
2. Never claim a photograph clinically measures internal hydration, sebum rate, barrier thickness, or exact pore diameter. Always distinguish cosmetic visual cues from medical diagnostics.
3. Evaluate image quality (lighting, sharpness, framing) realistically and list concrete warnings if backlight, blur, makeup, or low light limits accuracy.
4. Provide 4 to 6 specific, distinct zone-level observations (only report what is actually supported by the image + user notes).
5. For inferredSkinType choose strictly one of: dry, oily, combination, normal, sensitive.
6. For inferredSensitivity choose strictly one of: low, moderate, high.
7. For suggestedConcerns pick only clearly supported keys from: acne, dark_spots, post_acne_marks, redness, uneven_tone, pores, texture, dryness, hair_thinning, scalp_oiliness, scalp_dryness, hair_damage.
8. Write deepSummaryEn and deepSummaryFa as a crisp 3-sentence cosmetic visual synthesis covering skin balance, priority visual needs, and scalp/hair notes if visible.

Return valid JSON strictly matching this shape:
{
  "imageQuality": { "lighting": string, "sharpness": string, "framing": string, "warningsEn": string[], "warningsFa": string[] },
  "observations": [{ "zone": string, "feature": string, "confidence": "high" | "medium" | "low", "noteEn": string, "noteFa": string }],
  "inferredSkinType": "dry" | "oily" | "combination" | "normal" | "sensitive",
  "inferredSensitivity": "low" | "moderate" | "high",
  "suggestedConcerns": string[],
  "deepSummaryEn": string,
  "deepSummaryFa": string,
  "limitationsEn": string,
  "limitationsFa": string
}`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        needsVision: true,
        expectJson: true,
        userContent: [
          ...images.map((img) => ({
            type: 'image_url' as const,
            image_url: {
              url: `data:${img.mimeType};base64,${img.base64Data}`,
              detail: 'high' as const,
            },
          })),
          { type: 'text' as const, text: promptText },
        ],
      });
      const parsed = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, 'vision_scan', openAiRes.modelUsed, 1250, 'success', Date.now() - start);
      return parsed;
    }

    const parts = [
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      })),
      { text: promptText },
    ];

    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          imageQuality: {
            type: Type.OBJECT,
            properties: {
              lighting: { type: Type.STRING },
              sharpness: { type: Type.STRING },
              framing: { type: Type.STRING },
              warningsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
              warningsFa: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
          observations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                zone: { type: Type.STRING },
                feature: { type: Type.STRING },
                confidence: { type: Type.STRING },
                noteEn: { type: Type.STRING },
                noteFa: { type: Type.STRING },
              },
            },
          },
          inferredSkinType: { type: Type.STRING },
          inferredSensitivity: { type: Type.STRING },
          suggestedConcerns: { type: Type.ARRAY, items: { type: Type.STRING } },
          deepSummaryEn: { type: Type.STRING },
          deepSummaryFa: { type: Type.STRING },
          limitationsEn: { type: Type.STRING },
          limitationsFa: { type: Type.STRING },
        },
      },
    });

    const parsed = parseJsonObject(geminiRes.text || '{}');
    await logAiUsage(userId, 'vision_scan', geminiRes.modelUsed, 1250, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'vision_scan', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function synthesizeRoutineExplanations(
  userId: number,
  profile: SkinProfileInput & { currentProducts?: string; productReactions?: string; sunscreenHabit?: string },
  selectedProducts: ProductCandidate[],
  visualSummary: string
) {
  const start = Date.now();
  const provider = resolveProvider();
  const productContext = selectedProducts.map((p) => ({
    sku: p.sku,
    nameEn: p.nameEn,
    nameFa: p.nameFa,
    category: p.category,
    actives: p.activeIngredients,
    intendedConcerns: p.intendedConcerns,
  }));

  const systemInstruction =
    'You are cafebioty Analytical AI. Write personalized, scientifically grounded cosmetic explanations in natural English and natural Persian (Farsi).';
  const promptText = `User skin & hair profile + questionnaire notes: ${JSON.stringify(profile)}
Visual observations context: ${visualSummary || 'Questionnaire-only assessment'}
Pre-validated safe products from cafebioty database: ${JSON.stringify(productContext)}

Perform deep holistic reasoning combining the user's photos, questionnaire answers, current products/reactions, and safety constraints. Generate a calm, trustworthy bilingual summary (English + natural Persian) and per-product "whySelected" explanation strictly referencing ONLY these exact products and their documented active ingredients. Never invent studies, percentages, or medical diagnoses.
Return valid JSON matching:
{
  "summaryEn": string,
  "summaryFa": string,
  "safetyNotesEn": string,
  "safetyNotesFa": string,
  "productExplanations": [{ "sku": string, "whySelectedEn": string, "whySelectedFa": string }]
}`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject<{
        summaryEn?: string;
        summaryFa?: string;
        safetyNotesEn?: string;
        safetyNotesFa?: string;
        productExplanations?: Array<{ sku: string; whySelectedEn: string; whySelectedFa: string }>;
      }>(openAiRes.text);
      await logAiUsage(userId, 'consultation', openAiRes.modelUsed, 920, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryEn: { type: Type.STRING },
          summaryFa: { type: Type.STRING },
          safetyNotesEn: { type: Type.STRING },
          safetyNotesFa: { type: Type.STRING },
          productExplanations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sku: { type: Type.STRING },
                whySelectedEn: { type: Type.STRING },
                whySelectedFa: { type: Type.STRING },
              },
            },
          },
        },
      },
    });

    const parsed = parseJsonObject<{
      summaryEn?: string;
      summaryFa?: string;
      safetyNotesEn?: string;
      safetyNotesFa?: string;
      productExplanations?: Array<{ sku: string; whySelectedEn: string; whySelectedFa: string }>;
    }>(geminiRes.text || '{}');
    await logAiUsage(userId, 'consultation', geminiRes.modelUsed, 920, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'consultation', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function synthesizeHomeInsightsWithGemini(
  userId: number,
  context: {
    profileSummary: string;
    visualObservationsSummary: string;
    activeRoutineSummary: string;
    journeySummary: string;
    availableCatalog: Array<{
      id: number;
      sku: string;
      nameEn: string;
      nameFa: string;
      category: string;
      skinSuitability: string[];
      intendedConcerns: string[];
      actives: Array<{ name: string; concentration: string }>;
    }>;
  }
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty Deep Analytical Engine connecting Home insights to user photos, questionnaire, active routine, and full skin+hair catalog.';
  const promptText = `Analyze this user's complete skin, hair, and routine profile to identify real care gaps and pick the 4 best matching products from the cafebioty catalog (skin + hair care).
Profile: ${context.profileSummary}
Latest visual scan observations: ${context.visualObservationsSummary}
Active routine steps: ${context.activeRoutineSummary}
Recent tolerance/journey entries: ${context.journeySummary}
Pre-filtered safe available catalog (skin & hair): ${JSON.stringify(context.availableCatalog)}

Instructions:
1. Identify 3-4 real cosmetic/routine gaps (or hair/scalp needs if indicated or missing). Each gap needs id, titleEn, titleFa, detailEn, detailFa, targetCategory, and icon ('sun' | 'droplet' | 'shield' | 'alert').
2. Select up to 4 productIds strictly from the provided catalog IDs (exclude items already in active routine unless a distinct hair-care category helps them) and write specific reasonEn + reasonFa explaining WHY each product fits this user's skin/hair state.
3. Provide a 1-sentence personalized headlineEn & headlineFa summarizing what the AI understands about their skin & hair right now.
Return valid JSON strictly matching:
{
  "headlineEn": string,
  "headlineFa": string,
  "gaps": [{ "id": string, "titleEn": string, "titleFa": string, "detailEn": string, "detailFa": string, "targetCategory": string, "icon": "sun" | "droplet" | "shield" | "alert" }],
  "recommendations": [{ "productId": number, "reasonEn": string, "reasonFa": string }]
}`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject<{
        headlineEn?: string;
        headlineFa?: string;
        gaps?: Array<{
          id?: string;
          titleEn?: string;
          titleFa?: string;
          detailEn?: string;
          detailFa?: string;
          targetCategory?: string;
          icon?: string;
        }>;
        recommendations?: Array<{ productId?: number; reasonEn?: string; reasonFa?: string }>;
      }>(openAiRes.text);
      await logAiUsage(userId, 'home_insights', openAiRes.modelUsed, 850, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlineEn: { type: Type.STRING },
          headlineFa: { type: Type.STRING },
          gaps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                titleEn: { type: Type.STRING },
                titleFa: { type: Type.STRING },
                detailEn: { type: Type.STRING },
                detailFa: { type: Type.STRING },
                targetCategory: { type: Type.STRING },
                icon: { type: Type.STRING },
              },
            },
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                productId: { type: Type.INTEGER },
                reasonEn: { type: Type.STRING },
                reasonFa: { type: Type.STRING },
              },
            },
          },
        },
      },
    });

    const parsed = parseJsonObject<{
      headlineEn?: string;
      headlineFa?: string;
      gaps?: Array<{
        id?: string;
        titleEn?: string;
        titleFa?: string;
        detailEn?: string;
        detailFa?: string;
        targetCategory?: string;
        icon?: string;
      }>;
      recommendations?: Array<{ productId?: number; reasonEn?: string; reasonFa?: string }>;
    }>(geminiRes.text || '{}');
    await logAiUsage(userId, 'home_insights', geminiRes.modelUsed, 850, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'home_insights', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function evaluateProductFitWithGemini(
  userId: number,
  product: ProductCandidate,
  userContextSummary: string,
  safetyBaseline: { status: string; reasonsEn: string[]; reasonsFa: string[] }
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty Analytical AI Product Matcher. Never diagnose medical conditions. Respect deterministic safety boundaries.';
  const promptText = `Evaluate how well this cafebioty product fits the user's complete skin/hair profile, visual observations, and active routine.
Product: ${JSON.stringify({
    nameEn: product.nameEn,
    nameFa: product.nameFa,
    category: product.category,
    actives: product.activeIngredients,
    skinSuitability: product.skinSuitability,
    intendedConcerns: product.intendedConcerns,
    warningsEn: product.warningsEn,
  })}
User profile & visual & routine context: ${userContextSummary}
Deterministic safety check result: ${JSON.stringify(safetyBaseline)}

Write concise, honest, actionable cosmetic guidance in English and Persian explaining:
- Match summary (how it fits their skin type, visual cues, or hair/scalp goals)
- Routine pairing tip (when to use AM/PM/weekly alongside their current products, or why to avoid/space out).
Return valid JSON matching:
{ "verdictEn": string, "verdictFa": string, "pairingTipEn": string, "pairingTipFa": string }`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject<{
        verdictEn?: string;
        verdictFa?: string;
        pairingTipEn?: string;
        pairingTipFa?: string;
      }>(openAiRes.text);
      await logAiUsage(userId, 'product_fit', openAiRes.modelUsed, 420, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verdictEn: { type: Type.STRING },
          verdictFa: { type: Type.STRING },
          pairingTipEn: { type: Type.STRING },
          pairingTipFa: { type: Type.STRING },
        },
      },
    });

    const parsed = parseJsonObject<{
      verdictEn?: string;
      verdictFa?: string;
      pairingTipEn?: string;
      pairingTipFa?: string;
    }>(geminiRes.text || '{}');
    await logAiUsage(userId, 'product_fit', geminiRes.modelUsed, 420, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'product_fit', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function evaluateJourneyCheckInWithGemini(
  userId: number,
  entry: {
    adherencePercent: number;
    toleranceScore: number;
    reportedChangesEn: string;
    reportedChangesFa: string;
    irritationFlag: boolean;
    lightingCondition: string;
  },
  userContextSummary: string
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty Journey Analyst. Encourage safe pacing, barrier comfort, and consistent daylight observation.';
  const promptText = `User Skin & Hair Journey check-in: ${JSON.stringify(entry)}
User complete profile + active routine + prior scan context: ${userContextSummary}
Provide a supportive, realistic bilingual AI observation reflecting their tolerance score, adherence, lighting consistency, and active products.
Return valid JSON matching: { "aiObservationEn": string, "aiObservationFa": string }`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject<{ aiObservationEn?: string; aiObservationFa?: string }>(openAiRes.text);
      await logAiUsage(userId, 'journey_reflection', openAiRes.modelUsed, 380, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          aiObservationEn: { type: Type.STRING },
          aiObservationFa: { type: Type.STRING },
        },
      },
    });

    const parsed = parseJsonObject<{ aiObservationEn?: string; aiObservationFa?: string }>(geminiRes.text || '{}');
    await logAiUsage(userId, 'journey_reflection', geminiRes.modelUsed, 380, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'journey_reflection', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function chatWithBeautyConsultant(
  userId: number,
  message: string,
  language: 'en' | 'fa',
  contextSummary: string,
  history: Array<{ role: 'user' | 'ai'; text: string }> = []
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = `You are cafebioty AI, an expert cosmetic skincare, scalp, and haircare consultant grounded in the user's real cafebioty profile, latest visual scan observations, active routine steps, journey tolerance logs, and verified catalog formulas.
Always reply in clear, natural, well-structured ${language === 'fa' ? 'Persian (Farsi)' : 'English'}.
Accuracy rules:
1. Tailor every answer directly to the user's skin type, sensitivity, pregnancy/breastfeeding flags, allergies, hair/scalp needs, and current active routine.
2. When recommending layering, timing, or spacing, cite exact active ingredients and check for conflicts (e.g., retinoids vs AHA/BHA/benzoyl peroxide/high-dose vitamin C).
3. Only recommend cafebioty products present in the catalog context; cite their exact names and key benefits/prices when relevant.
4. Never diagnose dermatological diseases or claim clinical diagnostic measurements.
5. If severe burning, swelling, blistering, or worsening rash is reported, advise stopping active products immediately and consulting a licensed dermatologist.`;

  const recentHistory = history
    .filter((h) => h && typeof h.text === 'string' && h.text.trim().length > 0)
    .slice(-10);

  const contextMessage = `Complete user & cafebioty catalog context:\n${contextSummary}\n\nPreferred reply language: ${language === 'fa' ? 'Persian (Farsi)' : 'English'}`;

  try {
    if (provider === 'openai') {
      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        throw new Error('کلید OPENAI_API_KEY یا GPT_API_KEY تنظیم نشده است.');
      }
      const openAiMessages = [
        { role: 'system', content: `${systemInstruction}\n\n${contextMessage}` },
        ...recentHistory.map((h) => ({
          role: h.role === 'ai' ? 'assistant' : 'user',
          content: h.text.slice(0, 1500),
        })),
        { role: 'user', content: message },
      ];
      const model =
        (process.env.OPENAI_MODEL || process.env.GPT_MODEL || '').trim() ||
        cachedOpenAiTextModel ||
        'gpt-4o-mini';
      const resp = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: openAiMessages,
          temperature: 0.25,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`OpenAI API (${resp.status}): ${errText || resp.statusText}`);
      }
      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
        model?: string;
      };
      const replyText = json.choices?.[0]?.message?.content ?? '';
      cachedOpenAiTextModel = json.model || model;
      await logAiUsage(userId, 'consultation', cachedOpenAiTextModel, 760, 'success', Date.now() - start);
      return replyText;
    }

    const geminiContents = [
      { role: 'user', parts: [{ text: contextMessage }] },
      {
        role: 'model',
        parts: [
          {
            text:
              language === 'fa'
                ? 'پروفایل پوست و مو، نتایج اسکن تصویری، روتین فعال و فهرست محصولات تاییدشده شما را دقیق بررسی کردم. سوال خود را بپرسید.'
                : 'I have reviewed your skin & hair profile, visual scan observations, active routine, and verified cafebioty catalog. Ready to help.',
          },
        ],
      },
      ...recentHistory.map((h) => ({
        role: h.role === 'ai' ? 'model' : 'user',
        parts: [{ text: h.text.slice(0, 1500) }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const geminiRes = await callGeminiGenerateContent({
      contents: geminiContents,
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.LOW,
    });

    const reply = geminiRes.text ?? '';
    await logAiUsage(userId, 'consultation', geminiRes.modelUsed, 760, 'success', Date.now() - start);
    return reply;
  } catch (error) {
    await logAiUsage(userId, 'consultation', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function analyzeIngredientLabelWithGemini(
  userId: number,
  input: { base64Data?: string; mimeType?: string; manualIngredientsText?: string },
  currentRoutineActives: string[],
  knownIngredientsDb: Array<{ slug: string; nameEn: string; nameFa: string; evidenceLevel: string; safetyNotesEn: string; safetyNotesFa: string }>
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty AI Ingredient Scanner. Extract INCI ingredients transparently, warn that OCR must be verified by the user, and cross-check compatibility with known evidence.';
  const promptText = `${input.manualIngredientsText ? `User-provided / corrected ingredient list: ${input.manualIngredientsText}\n` : 'Extract the INCI ingredient list from the product label image.'}
Current user routine active ingredients: ${currentRoutineActives.join(', ') || 'None specified'}
cafebioty Scientific Knowledge Base references: ${JSON.stringify(knownIngredientsDb)}
Return extracted ingredients (so user can verify/correct OCR), key active functions, compatibility check with the user's current routine, and precautions in both English and Persian.
Return valid JSON strictly matching:
{
  "extractedIngredients": string[],
  "ocrConfidenceNoteEn": string,
  "ocrConfidenceNoteFa": string,
  "compatibilityStatus": "compatible" | "caution" | "conflict",
  "analysisEn": string,
  "analysisFa": string,
  "precautionsEn": string,
  "precautionsFa": string
}`;

  try {
    if (provider === 'openai') {
      const hasImage = Boolean(input.base64Data && input.mimeType);
      const userContent: OpenAiMessageContent = hasImage
        ? [
            {
              type: 'image_url',
              image_url: {
                url: `data:${input.mimeType};base64,${input.base64Data}`,
                detail: 'high',
              },
            },
            { type: 'text', text: promptText },
          ]
        : promptText;

      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent,
        needsVision: hasImage,
        expectJson: true,
      });
      const parsed = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, 'ingredient_ocr', openAiRes.modelUsed, 680, 'success', Date.now() - start);
      return parsed;
    }

    const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
    if (input.base64Data && input.mimeType) {
      parts.push({
        inlineData: { mimeType: input.mimeType, data: input.base64Data },
      });
    }
    parts.push({ text: promptText });

    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          extractedIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
          ocrConfidenceNoteEn: { type: Type.STRING },
          ocrConfidenceNoteFa: { type: Type.STRING },
          compatibilityStatus: { type: Type.STRING },
          analysisEn: { type: Type.STRING },
          analysisFa: { type: Type.STRING },
          precautionsEn: { type: Type.STRING },
          precautionsFa: { type: Type.STRING },
        },
      },
    });

    const parsed = parseJsonObject(geminiRes.text || '{}');
    await logAiUsage(userId, 'ingredient_ocr', geminiRes.modelUsed, 680, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'ingredient_ocr', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export async function evaluateFollowUpWithGemini(
  userId: number,
  feedback: {
    improving: string;
    irritation: boolean;
    dryness: boolean;
    redness: boolean;
    newBreakouts: boolean;
    suspectedProductName?: string;
    symptomStart?: string;
    notes?: string;
  },
  activeProductsSummary: string
) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty AI Safety Follow-Up Consultant. Prioritize barrier recovery and user safety over routine complexity.';
  const promptText = `User follow-up check-in: ${JSON.stringify(feedback)}
Active routine products: ${activeProductsSummary}
Evaluate product tolerance safely. If irritation is reported, advise pausing the suspected active product immediately, simplifying to gentle cleanser + ceramide moisturizer + sunscreen, and consulting a dermatologist if symptoms are severe or persistent. Never recommend doubling doses or adding unnecessary actives.
Return valid JSON matching:
{
  "riskLevel": "low" | "moderate" | "high",
  "actionRecommendation": string,
  "guidanceEn": string,
  "guidanceFa": string,
  "shouldPauseActives": boolean
}`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, 'follow_up', openAiRes.modelUsed, 450, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          riskLevel: { type: Type.STRING },
          actionRecommendation: { type: Type.STRING },
          guidanceEn: { type: Type.STRING },
          guidanceFa: { type: Type.STRING },
          shouldPauseActives: { type: Type.BOOLEAN },
        },
      },
    });

    const parsed = parseJsonObject(geminiRes.text || '{}');
    await logAiUsage(userId, 'follow_up', geminiRes.modelUsed, 450, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'follow_up', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export interface ProductComparisonInput {
  id: number;
  nameEn: string;
  nameFa: string;
  brand: string;
  category: string;
  originCountry?: string | null;
  priceIrr: number;
  priceUsd: number;
  activeIngredients: Array<{ name: string; concentration: string; slug: string }>;
  fullIngredients?: string[];
  skinSuitability: string[];
  intendedConcerns: string[];
  contraindicatedFlags?: string[];
  shortDescEn?: string;
  shortDescFa?: string;
  longDescEn?: string;
  longDescFa?: string;
  applicationMethodEn?: string;
  applicationMethodFa?: string;
  quantityEn?: string;
  quantityFa?: string;
  frequency?: string;
  warningsEn?: string;
  warningsFa?: string;
  safetyFitStatus?: string;
  safetyFitReasonsFa?: string[];
  safetyFitReasonsEn?: string[];
}

export interface ProductComparisonAiResult {
  summaryAFa: string;
  summaryAEn: string;
  summaryBFa: string;
  summaryBEn: string;
  abstractFa: string;
  abstractEn: string;
  comparisonPoints: Array<{
    aspectFa: string;
    aspectEn: string;
    productAFa: string;
    productAEn: string;
    productBFa: string;
    productBEn: string;
    winner: 'A' | 'B' | 'tie';
  }>;
  detailedAnalysisFa: string;
  detailedAnalysisEn: string;
  conclusionFa: string;
  conclusionEn: string;
  recommendationFa: string;
  recommendationEn: string;
  recommendedSide: 'A' | 'B' | 'both';
}

export async function compareProductsWithAi(
  userId: number | null,
  productA: ProductComparisonInput,
  productB: ProductComparisonInput,
  userContextSummary?: string
): Promise<ProductComparisonAiResult> {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction =
    'You are cafebioty Clinical Formulation & Personalization Analyst AI. Read both products’ complete descriptions, ingredients, usage instructions, and safety notes carefully, extract a sharp practical essence for each product, evaluate both against the shopper’s skin and hair profile, and announce a clear final verdict in fluent Persian (Farsi) and English. Never invent facts outside the supplied data and never make medical diagnoses.';

  const promptText = `Compare Product A and Product B using their FULL descriptions, ingredients, usage, and the shopper's complete skin & hair profile.
Product A (Full Specs & Description): ${JSON.stringify(productA)}
Product B (Full Specs & Description): ${JSON.stringify(productB)}
${userContextSummary ? `Shopper Skin & Hair Profile Context:\n${userContextSummary}\n` : 'Shopper Context: Guest shopper (no personal profile saved yet — compare objectively across skin/hair types)'}

Provide a deeply helpful bilingual comparison strictly following this structure:
1. summaryAFa & summaryAEn: Read Product A's longDesc, shortDesc, actives, and applicationMethod and extract a crisp 1-2 sentence useful takeaway telling the shopper what Product A actually does and how it feels/works.
2. summaryBFa & summaryBEn: Same crisp 1-2 sentence useful takeaway extracted from Product B's description.
3. abstractFa & abstractEn: A concise 1-2 sentence executive comparison abstract summarizing the key trade-off between Product A and Product B.
4. comparisonPoints: 4 structured rows comparing:
   - Key Actives & Description Highlights
   - Suitability for User's Skin & Hair Profile
   - Safety, Sensitivity & Contraindications
   - Routine Role, Usage & Value for Price (Toman)
   Each point has aspectFa, aspectEn, productAFa, productAEn, productBFa, productBEn, and winner ('A' | 'B' | 'tie').
5. detailedAnalysisFa & detailedAnalysisEn: 2-3 rich sentences synthesizing their descriptions, ingredients, whether they overlap or complement each other, and exact fit for the user's skin & hair concerns.
6. conclusionFa & conclusionEn: Explicit final verdict addressing the user's skin type, sensitivity, and hair/scalp concerns directly (if logged in) and announcing clearly which option suits them best and why.
7. recommendationFa & recommendationEn & recommendedSide ('A' | 'B' | 'both'): Direct, decisive final pick naming the winning product (or complementary combo).

Return valid JSON strictly matching:
{
  "summaryAFa": string,
  "summaryAEn": string,
  "summaryBFa": string,
  "summaryBEn": string,
  "abstractFa": string,
  "abstractEn": string,
  "comparisonPoints": [
    {
      "aspectFa": string,
      "aspectEn": string,
      "productAFa": string,
      "productAEn": string,
      "productBFa": string,
      "productBEn": string,
      "winner": "A" | "B" | "tie"
    }
  ],
  "detailedAnalysisFa": string,
  "detailedAnalysisEn": string,
  "conclusionFa": string,
  "conclusionEn": string,
  "recommendationFa": string,
  "recommendationEn": string,
  "recommendedSide": "A" | "B" | "both"
}`;

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true,
      });
      const parsed = parseJsonObject<ProductComparisonAiResult>(openAiRes.text);
      await logAiUsage(userId, 'product_compare', openAiRes.modelUsed, 980, 'success', Date.now() - start);
      return parsed;
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryAFa: { type: Type.STRING },
          summaryAEn: { type: Type.STRING },
          summaryBFa: { type: Type.STRING },
          summaryBEn: { type: Type.STRING },
          abstractFa: { type: Type.STRING },
          abstractEn: { type: Type.STRING },
          comparisonPoints: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                aspectFa: { type: Type.STRING },
                aspectEn: { type: Type.STRING },
                productAFa: { type: Type.STRING },
                productAEn: { type: Type.STRING },
                productBFa: { type: Type.STRING },
                productBEn: { type: Type.STRING },
                winner: { type: Type.STRING },
              },
            },
          },
          detailedAnalysisFa: { type: Type.STRING },
          detailedAnalysisEn: { type: Type.STRING },
          conclusionFa: { type: Type.STRING },
          conclusionEn: { type: Type.STRING },
          recommendationFa: { type: Type.STRING },
          recommendationEn: { type: Type.STRING },
          recommendedSide: { type: Type.STRING },
        },
      },
    });

    const parsed = parseJsonObject<ProductComparisonAiResult>(geminiRes.text || '{}');
    await logAiUsage(userId, 'product_compare', geminiRes.modelUsed, 980, 'success', Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, 'product_compare', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

export interface AiConnectionTestResult {
  configured: boolean;
  ok: boolean;
  provider?: ActiveProvider;
  model?: string;
  latencyMs: number;
  error?: string;
}

export async function testAiProviderConnection(): Promise<AiConnectionTestResult> {
  const started = Date.now();
  const openAiKey = getOpenAiApiKey();
  const geminiKey = getGeminiApiKey();

  if (!openAiKey && !geminiKey) {
    return {
      configured: false,
      ok: false,
      latencyMs: Date.now() - started,
      error: 'هیچ کلید هوش مصنوعی (GEMINI_API_KEY یا OPENAI_API_KEY) در Secrets تنظیم نشده است.',
    };
  }

  let provider: ActiveProvider;
  try {
    provider = resolveProvider();
  } catch (err) {
    return {
      configured: false,
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'AI provider not configured',
    };
  }

  try {
    if (provider === 'openai' && openAiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${OPENAI_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${openAiKey}` },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          configured: true,
          ok: false,
          provider: 'openai',
          latencyMs: Date.now() - started,
          error: `OpenAI HTTP ${res.status}: ${errText.slice(0, 120) || res.statusText}`,
        };
      }
      const discovered = await discoverOpenAiModel(openAiKey, false);
      return {
        configured: true,
        ok: true,
        provider: 'openai',
        model: discovered || cachedOpenAiTextModel || 'gpt-4o-mini',
        latencyMs: Date.now() - started,
      };
    }

    const geminiRes = await callGeminiGenerateContent({
      contents: 'Reply strictly with: OK',
      systemInstruction: 'Health check probe. Reply with OK.',
      preferredThinkingLevel: ThinkingLevel.MINIMAL,
    });
    return {
      configured: true,
      ok: Boolean(geminiRes.text),
      provider: 'gemini',
      model: geminiRes.modelUsed,
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    const formatted = formatAiError(provider, error);
    return {
      configured: true,
      ok: false,
      provider,
      latencyMs: Date.now() - started,
      error: formatted.message,
    };
  }
}

export async function analyzeSkinProgressWithAi(
  userId: number,
  params: {
    newImage: { base64Data: string; mimeType: string };
    firstImage?: { base64Data: string; mimeType: string; metrics: SkinMetricItem[]; overallScore: number } | null;
    previousImage?: { base64Data: string; mimeType: string; metrics: SkinMetricItem[]; overallScore: number } | null;
    activeRoutineSummary: string;
    profileSummary: string;
    isEarlyCheckIn?: boolean;
  }
): Promise<SkinComparisonAnalysisResult> {
  const start = Date.now();
  const provider = resolveProvider();
  const isBaseline = !params.firstImage && !params.previousImage;

  const systemInstruction = `You are cafebioty AI Cosmetic Skin Progress Analyst.
Respond in warm, friendly, natural Persian (Farsi) with a supportive non-medical tone.
STRICT RULES:
1. NEVER make medical diagnoses (do not diagnose acne vulgaris, rosacea, melasma, eczema, skin cancer, etc.). Use cosmetic observational phrasing.
2. If you see severe, alarming, rapidly worsening, or suspicious lesions/burns/infections, advise gently in summary_fa to visit a dermatologist (متخصص پوست).
3. First check if the NEW photo is usable for cosmetic skin tracking:
   - If the photo is very blurry, extremely dark/underexposed, occluded, or does not show a human face clearly, return non-empty "unsuitable_reason" in Persian asking the user to retake under natural light facing the camera, and keep metrics empty or neutral.
4. Score every required metric from 0 to 100 where HIGHER score always means healthier/better skin appearance (e.g., fewer blemishes = higher acne score; calmer tone = higher redness score; well-hydrated = higher hydration score):
   Exact metric keys required:
   - "acne" ("جوش و آکنه")
   - "pigmentation" ("لک و پیگمنتیشن")
   - "redness" ("قرمزی و التهاب")
   - "pores" ("منافذ")
   - "oiliness" ("چربی و درخشندگی")
   - "hydration" ("خشکی و آبرسانی")
   - "wrinkles" ("چین‌وچروک و خطوط")
   - "evenness" ("یکنواختی رنگ")
5. Compare lighting, angle, and distance between the new photo and earlier photo(s). If lighting/angle/distance differ significantly, populate "quality_warning" in Persian explaining that the result is approximate (نتیجه تقریبی است). Otherwise set "quality_warning": null.
6. For any metric where |change_percent| < 3, set direction to "unchanged".
7. In "routine_suggestion_fa", give practical, non-medical cosmetic routine adjustments grounded in their active routine (e.g. if redness increased, suggest spacing out exfoliating acids/actives; if hydration dropped, prioritize barrier moisturizer).
8. Output ONLY valid JSON.`;

  const promptText = isBaseline
    ? `Analyze this FIRST BASELINE facial skin photo for weekly skin progress tracking.
User profile context: ${params.profileSummary}
Active routine: ${params.activeRoutineSummary}

1. Verify photo usability (clear front face, adequate light, not blurry/blank). If unsuitable, set "unsuitable_reason".
2. Score each of the 8 metrics from 0 to 100 representing current cosmetic baseline condition (set score_before = score_after, change_percent = 0, direction = "unchanged").
3. Set overall_score_before = overall_score_after and overall_change_percent = 0.
4. Write a friendly Persian baseline summary in "summary_fa" and a supportive starting routine tip in "routine_suggestion_fa".
5. Return ONLY valid JSON matching:
{
  "unsuitable_reason": string | null,
  "quality_warning": string | null,
  "metrics": [{ "key": string, "label_fa": string, "score_before": number, "score_after": number, "change_percent": number, "direction": "improved" | "worsened" | "unchanged", "note_fa": string }],
  "overall_score_before": number,
  "overall_score_after": number,
  "overall_change_percent": number,
  "summary_fa": string,
  "routine_suggestion_fa": string
}`
    : `Compare the NEW facial skin photo against the user's earlier photo(s) for weekly skincare progress tracking.
${params.firstImage ? `FIRST (BASELINE) PHOTO overall score: ${params.firstImage.overallScore}, metrics: ${JSON.stringify(params.firstImage.metrics)}` : ''}
${params.previousImage ? `PREVIOUS PHOTO overall score: ${params.previousImage.overallScore}, metrics: ${JSON.stringify(params.previousImage.metrics)}` : ''}
User profile: ${params.profileSummary}
Active routine: ${params.activeRoutineSummary}
${params.isEarlyCheckIn ? 'Note: User submitted earlier than 7 days — gently account for short timeframe.' : ''}

Image order attached:
${params.firstImage ? '- Image 1: FIRST BASELINE photo\n' : ''}${params.previousImage && params.firstImage ? '- Image 2: PREVIOUS check-in photo\n- Image 3: NEW current photo' : params.previousImage ? '- Image 1: PREVIOUS photo\n- Image 2: NEW current photo' : '- Image 2: NEW current photo'}

Instructions:
1. Check if the NEW current photo clearly shows a face with adequate focus/lighting; if blurry, pitch dark, or no face, set "unsuitable_reason" in Persian.
2. Check if lighting, angle, or distance in the NEW photo differs noticeably from the earlier photo(s). If so, fill "quality_warning" in Persian noting it is approximate.
3. Score all 8 metrics (0–100, higher = better skin health) reflecting baseline/previous ("score_before") vs current ("score_after"), compute "change_percent" (score_after - score_before), set "direction" ("unchanged" if |change_percent| < 3, otherwise "improved" or "worsened"), and write concise friendly "note_fa".
4. Compute "overall_score_before", "overall_score_after", and "overall_change_percent".
5. Write friendly non-medical Persian "summary_fa" and concrete "routine_suggestion_fa" referencing their active routine products/actives if relevant.
Return ONLY valid JSON matching:
{
  "unsuitable_reason": string | null,
  "quality_warning": string | null,
  "metrics": [{ "key": string, "label_fa": string, "score_before": number, "score_after": number, "change_percent": number, "direction": "improved" | "worsened" | "unchanged", "note_fa": string }],
  "overall_score_before": number,
  "overall_score_after": number,
  "overall_change_percent": number,
  "summary_fa": string,
  "routine_suggestion_fa": string
}`;

  const orderedImages: Array<{ mimeType: string; base64Data: string }> = [];
  if (params.firstImage) {
    orderedImages.push({ mimeType: params.firstImage.mimeType, base64Data: params.firstImage.base64Data });
  }
  if (params.previousImage) {
    orderedImages.push({ mimeType: params.previousImage.mimeType, base64Data: params.previousImage.base64Data });
  }
  orderedImages.push({ mimeType: params.newImage.mimeType, base64Data: params.newImage.base64Data });

  try {
    if (provider === 'openai') {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        needsVision: true,
        expectJson: true,
        userContent: [
          ...orderedImages.map((img) => ({
            type: 'image_url' as const,
            image_url: {
              url: `data:${img.mimeType};base64,${img.base64Data}`,
              detail: 'high' as const,
            },
          })),
          { type: 'text' as const, text: promptText },
        ],
      });
      const parsed = parseJsonObject<Partial<SkinComparisonAnalysisResult>>(openAiRes.text);
      await logAiUsage(userId, 'skin_tracking', openAiRes.modelUsed, 1350, 'success', Date.now() - start);
      return normalizeSkinComparisonResult(parsed);
    }

    const parts = [
      ...orderedImages.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data,
        },
      })),
      { text: promptText },
    ];

    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          unsuitable_reason: { type: Type.STRING, nullable: true },
          quality_warning: { type: Type.STRING, nullable: true },
          overall_score_before: { type: Type.INTEGER },
          overall_score_after: { type: Type.INTEGER },
          overall_change_percent: { type: Type.INTEGER },
          summary_fa: { type: Type.STRING },
          routine_suggestion_fa: { type: Type.STRING },
          metrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                label_fa: { type: Type.STRING },
                score_before: { type: Type.INTEGER },
                score_after: { type: Type.INTEGER },
                change_percent: { type: Type.INTEGER },
                direction: { type: Type.STRING },
                note_fa: { type: Type.STRING },
              },
            },
          },
        },
      },
    });

    const parsed = parseJsonObject<Partial<SkinComparisonAnalysisResult>>(geminiRes.text || '{}');
    await logAiUsage(userId, 'skin_tracking', geminiRes.modelUsed, 1350, 'success', Date.now() - start);
    return normalizeSkinComparisonResult(parsed);
  } catch (error) {
    await logAiUsage(userId, 'skin_tracking', provider, 0, 'error', Date.now() - start);
    throw formatAiError(provider, error);
  }
}

