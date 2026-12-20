import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, PanInfo, useDragControls } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Contrast,
  Droplets,
  Feather,
  Flame,
  History,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Minus,
  Plus,
  ScanLine,
  Search,
  Send,
  ShieldAlert,
  ShoppingBag,
  Smile,
  Sparkles,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Upload,
  Wind,
  X,
} from 'lucide-react';
import { useApp, SkinProfileData } from '../contexts/AppContext';
import { apiFetch } from '../lib/api';
import { formatDateLocalized, formatMoney, formatNumber } from '../i18n/translations';
import { parseEnglishInt } from '../lib/digits';
import { applyProductDiscount } from '../lib/pricing';
import { AuthGateCard } from '../components/Layout';
import { acquireScrollLock } from '../lib/scrollLock';
import type { UserAvatarSettings } from '../lib/avatar';
import { BrandLogo } from '../components/BrandLogo';
import { UserAvatar } from '../components/UserAvatar';
import { SkinTrackingCaptureModal } from '../components/SkinTrackingCaptureModal';
import {
  SKIN_TRACKING_COPY,
  type TrackingChatCardMeta,
} from '../lib/skinTrackingSchedule';
import type { SkinTrackingStatusResponse } from '../lib/skinTrackingApi';

type Angle = 'front' | 'left' | 'right';

interface UploadedAngle {
  angle: Angle;
  previewUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  qualityHint: string;
}

interface VisionResult {
  imageQuality?: {
    lighting: string;
    sharpness: string;
    framing: string;
    warningsEn: string[];
    warningsFa: string[];
  };
  inferredSkinType?: 'dry' | 'oily' | 'combination' | 'normal' | 'sensitive';
  inferredSensitivity?: 'low' | 'moderate' | 'high';
  suggestedConcerns?: string[];
  deepSummaryEn?: string;
  deepSummaryFa?: string;
  observations: Array<{
    zone?: string;
    feature: string;
    confidence: string;
    noteEn: string;
    noteFa: string;
  }>;
  limitationsEn: string;
  limitationsFa: string;
}

interface AssessmentRow {
  id: number;
  hasImages: boolean;
  aiSummaryEn: string;
  aiSummaryFa: string;
  limitationsEn: string;
  limitationsFa: string;
  redFlagsDetected: string[];
  createdAt: string;
}

interface TaggedProductSummary {
  id: number;
  nameEn: string;
  nameFa: string;
  brand: string;
  category: string;
  imageUrl: string;
  priceUsd: number;
  priceIrr: number;
  discountPercent?: number;
}

interface CommunityReply {
  id: number;
  topicId: number;
  userId: number;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarSettings?: UserAvatarSettings | null;
  body: string;
  taggedProductIds?: number[];
  taggedProducts?: TaggedProductSummary[];
  createdAt: string;
  isMine: boolean;
}

interface CommunityTopic {
  id: number;
  userId: number;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarSettings?: UserAvatarSettings | null;
  title: string;
  body: string;
  category: 'skincare' | 'haircare' | 'routine' | 'ingredients';
  skinTypeTag: string | null;
  taggedProductIds?: number[];
  taggedProducts?: TaggedProductSummary[];
  createdAt: string;
  isMine: boolean;
  replyCount: number;
  likeCount: number;
  dislikeCount: number;
  userVote: 1 | -1 | 0;
  interactionScore: number;
  replies: CommunityReply[];
}

const DEFAULT_PROFILE: SkinProfileData = {
  skinType: 'combination',
  oilyAreas: ['T-zone'],
  dryAreas: ['Cheeks'],
  sensitivityLevel: 'moderate',
  concerns: ['uneven_tone', 'pores'],
  currentProducts: '',
  productReactions: '',
  allergies: [],
  sunscreenHabit: 'sometimes',
  goals: ['calm_barrier', 'brighten_tone'],
  isPregnant: false,
  isBreastfeeding: false,
  activeMedications: '',
  budgetMin: 2000000,
  budgetPreferred: 6500000,
  budgetMax: 12000000,
  routineTier: 'balanced',
};

const toTomanBudget = (val: number | undefined, fallback: number) => {
  if (!val || val <= 0) return fallback;
  return val <= 50000 ? val * 68000 : val;
};

export const AiSkinPage: React.FC = () => {
  const {
    isAuthenticated,
    authUid,
    dbUser,
    t,
    language,
    currency,
    skinProfile,
    refreshMe,
    showToast,
    openProductModal,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const dragControls = useDragControls();

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'consult' | 'chat' | 'topics' | 'history'>(() =>
    initialTab === 'chat' || initialTab === 'topics' || initialTab === 'history'
      ? initialTab
      : 'consult'
  );
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [consentChecked, setConsentChecked] = useState(false);

  const [photos, setPhotos] = useState<Partial<Record<Angle, UploadedAngle>>>({});
  const [visionNotes, setVisionNotes] = useState('');
  const [visionResult, setVisionResult] = useState<VisionResult | null>(null);
  const [form, setForm] = useState<SkinProfileData>(() =>
    skinProfile
      ? {
          ...skinProfile,
          budgetMin: toTomanBudget(skinProfile.budgetMin, 2000000),
          budgetPreferred: toTomanBudget(skinProfile.budgetPreferred, 6500000),
          budgetMax: toTomanBudget(skinProfile.budgetMax, 12000000),
        }
      : DEFAULT_PROFILE
  );
  const [allergyInput, setAllergyInput] = useState('');

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraAngle, setCameraAngle] = useState<Angle | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const closingRef = useRef(false);

  // iMessage Chat + embedded Ingredient Scanner + Weekly Tracking modal state
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<
    Array<{ role: 'user' | 'ai'; text: string; time: string; meta?: TrackingChatCardMeta | null }>
  >([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [chatScannerOpen, setChatScannerOpen] = useState(false);
  const [trackingCaptureOpen, setTrackingCaptureOpen] = useState(false);

  // Ingredient scanner state (embedded inside AI Chat)
  const [scannerText, setScannerText] = useState('');
  const [scannerPhoto, setScannerPhoto] = useState<{ base64Data: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | null>(null);
  const [scannerResult, setScannerResult] = useState<{
    extractedIngredients?: string[];
    ocrConfidenceNoteEn?: string;
    ocrConfidenceNoteFa?: string;
    compatibilityStatus?: string;
    analysisEn?: string;
    analysisFa?: string;
    precautionsEn?: string;
    precautionsFa?: string;
  } | null>(null);

  // Community Topics Q&A state
  const [topicFilter, setTopicFilter] = useState<'all' | 'most_interactive' | 'others' | 'mine'>('all');
  const [topicCategoryFilter, setTopicCategoryFilter] = useState<string>('all');
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicBody, setNewTopicBody] = useState('');
  const [newTopicCategory, setNewTopicCategory] = useState<'skincare' | 'haircare' | 'routine' | 'ingredients'>('skincare');
  const [newTopicTaggedIds, setNewTopicTaggedIds] = useState<number[]>([]);
  const [topicProductQuery, setTopicProductQuery] = useState('');
  const [expandedTopicIds, setExpandedTopicIds] = useState<Record<number, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyTaggedIds, setReplyTaggedIds] = useState<Record<number, number[]>>({});
  const [replyTagPickerTopicId, setReplyTagPickerTopicId] = useState<number | null>(null);
  const [replyProductQuery, setReplyProductQuery] = useState('');

  useEffect(() => {
    cameraStreamRef.current = cameraStream;
  }, [cameraStream]);

  // Lock background page scroll while full-screen AI screen is open & cleanup camera on unmount
  useEffect(() => {
    closingRef.current = false;
    const releaseScrollLock = acquireScrollLock();
    return () => {
      releaseScrollLock();
      cameraStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, messages.length]);

  const handleCloseScreen = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    cameraStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    let safeTarget = '/';
    try {
      const savedRoute = sessionStorage.getItem('beautyt_last_non_ai_route');
      if (savedRoute && savedRoute.startsWith('/') && !savedRoute.startsWith('/ai-skin')) {
        safeTarget = savedRoute;
      }
    } catch {
      // ignore storage errors
    }
    navigate(safeTarget);
  };

  const handleSheetDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 120 || (info.offset.y > 48 && info.velocity.y > 520)) {
      handleCloseScreen();
    }
  };

  const { data: historyRows = [] } = useQuery<AssessmentRow[]>({
    queryKey: ['assessments', authUid],
    queryFn: () => apiFetch<AssessmentRow[]>('/api/assessments'),
    enabled: Boolean(isAuthenticated && activeTab === 'history'),
  });

  const { data: skinTrackingStatus } = useQuery<SkinTrackingStatusResponse>({
    queryKey: ['skin-tracking-status', authUid],
    queryFn: () => apiFetch<SkinTrackingStatusResponse>('/api/skin-tracking/status'),
    enabled: Boolean(isAuthenticated),
  });

  const { data: storedChatRows } = useQuery<
    Array<{ id: number; role: 'user' | 'ai'; text: string; meta?: TrackingChatCardMeta | null; createdAt: string }>
  >({
    queryKey: ['ai-chat-history', authUid],
    queryFn: () =>
      apiFetch<Array<{ id: number; role: 'user' | 'ai'; text: string; meta?: TrackingChatCardMeta | null; createdAt: string }>>(
        '/api/ai/chat/history'
      ),
    enabled: Boolean(isAuthenticated),
  });

  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      return;
    }
    if (!storedChatRows) return;
    setMessages(
      storedChatRows.map((row) => ({
        role: row.role === 'ai' ? 'ai' : 'user',
        text: row.text,
        meta: row.meta || null,
        time: new Date(row.createdAt).toLocaleTimeString(language === 'fa' ? 'fa-IR' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      }))
    );
  }, [isAuthenticated, storedChatRows, language]);

  const { data: topicsList = [], isLoading: topicsLoading } = useQuery<CommunityTopic[]>({
    queryKey: ['community-topics', authUid, topicFilter, topicCategoryFilter],
    queryFn: () =>
      apiFetch<CommunityTopic[]>(
        `/api/topics?filter=${encodeURIComponent(topicFilter)}&category=${encodeURIComponent(
          topicCategoryFilter
        )}`
      ),
    enabled: Boolean(isAuthenticated && activeTab === 'topics'),
  });

  const { data: catalogProducts = [] } = useQuery<TaggedProductSummary[]>({
    queryKey: ['products'],
    queryFn: () => apiFetch<TaggedProductSummary[]>('/api/products'),
    enabled: Boolean(isAuthenticated && activeTab === 'topics'),
  });

  const catalogById = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts]
  );

  const filteredTopicPickerProducts = useMemo(() => {
    const q = topicProductQuery.trim().toLowerCase();
    const list = q
      ? catalogProducts.filter(
          (p) =>
            p.nameFa.toLowerCase().includes(q) ||
            p.nameEn.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)
        )
      : catalogProducts;
    return list.slice(0, 12);
  }, [catalogProducts, topicProductQuery]);

  const filteredReplyPickerProducts = useMemo(() => {
    const q = replyProductQuery.trim().toLowerCase();
    const list = q
      ? catalogProducts.filter(
          (p) =>
            p.nameFa.toLowerCase().includes(q) ||
            p.nameEn.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)
        )
      : catalogProducts;
    return list.slice(0, 10);
  }, [catalogProducts, replyProductQuery]);

  const validateImageAndRead = (file: File, angle: Angle) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        let avgLum = 128;
        if (ctx) {
          ctx.drawImage(img, 0, 0, 64, 64);
          const data = ctx.getImageData(0, 0, 64, 64).data;
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          }
          avgLum = sum / (64 * 64);
        }
        const hint =
          img.width < 320
            ? language === 'fa'
              ? 'وضوح تصویر پایین است — در نور بهتر بگیرید'
              : 'Low resolution — retake in sharper light'
            : avgLum < 55
            ? language === 'fa'
              ? 'نور محیط کم است — نور طبیعی روز پیشنهاد می‌شود'
              : 'Dim lighting detected — natural daylight recommended'
            : language === 'fa'
            ? 'کیفیت و نور مناسب'
            : 'Good framing & lighting';

        const base64Data = dataUrl.split(',')[1] || '';
        const mimeType = (file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg') as UploadedAngle['mimeType'];
        setPhotos((prev) => ({
          ...prev,
          [angle]: { angle, previewUrl: dataUrl, base64Data, mimeType, qualityHint: hint },
        }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async (angle: Angle) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      setCameraStream(stream);
      setCameraAngle(angle);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      showToast(language === 'fa' ? 'دسترسی به دوربین در دسترس نیست — از آپلود فایل استفاده کنید' : 'Camera unavailable — please upload a photo instead.');
    }
  };

  const captureCameraFrame = () => {
    if (!videoRef.current || !cameraAngle) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64Data = dataUrl.split(',')[1] || '';
      setPhotos((prev) => ({
        ...prev,
        [cameraAngle]: {
          angle: cameraAngle,
          previewUrl: dataUrl,
          base64Data,
          mimeType: 'image/jpeg',
          qualityHint: language === 'fa' ? 'ثبت‌شده با دوربین' : 'Captured via camera',
        },
      }));
    }
    cameraStream?.getTracks().forEach((tr) => tr.stop());
    setCameraStream(null);
    setCameraAngle(null);
  };

  const visionMutation = useMutation({
    mutationFn: () => {
      const list = Object.values(photos).filter(Boolean) as UploadedAngle[];
      return apiFetch<VisionResult>('/api/ai/vision-analyze', {
        method: 'POST',
        body: JSON.stringify({
          images: list.map((p) => ({
            angle: p.angle,
            base64Data: p.base64Data,
            mimeType: p.mimeType,
          })),
          notes: visionNotes.trim() || undefined,
        }),
      });
    },
    onSuccess: (data) => {
      setVisionResult(data);
      setForm((prev) => ({
        ...prev,
        skinType: data.inferredSkinType || prev.skinType,
        sensitivityLevel: data.inferredSensitivity || prev.sensitivityLevel,
        concerns:
          data.suggestedConcerns && data.suggestedConcerns.length > 0
            ? Array.from(new Set([...prev.concerns, ...data.suggestedConcerns]))
            : prev.concerns,
      }));
      setStep(3);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/assessments/generate-routine', {
        method: 'POST',
        body: JSON.stringify({
          profile: form,
          visualAnalysis: visionResult
            ? {
                hasImages: true,
                imageQuality: visionResult.imageQuality,
                observations: visionResult.observations,
                limitationsEn: visionResult.limitationsEn,
                limitationsFa: visionResult.limitationsFa,
              }
            : { hasImages: false, observations: [] },
        }),
      }),
    onSuccess: async () => {
      await refreshMe();
      queryClient.invalidateQueries({ queryKey: ['active-routine'] });
      queryClient.invalidateQueries({ queryKey: ['home-ai-insights'] });
      queryClient.invalidateQueries({ queryKey: ['reminders'] });
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      showToast(language === 'fa' ? 'پک روتین علمی و شخصی‌سازی‌شده شما آماده شد' : 'Your personalized routine pack is ready');
      navigate('/routine?pack=new');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const nowTimeLabel = () =>
    new Date().toLocaleTimeString(language === 'fa' ? 'fa-IR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

  const chatMutation = useMutation({
    mutationFn: ({ msg, history }: { msg: string; history: Array<{ role: 'user' | 'ai'; text: string }> }) =>
      apiFetch<{ reply: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: msg, language, history }),
      }),
    onSuccess: (res) => {
      setMessages((prev) => [...prev, { role: 'ai', text: res.reply, time: nowTimeLabel() }]);
      queryClient.invalidateQueries({ queryKey: ['ai-chat-history', authUid] });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const clearChatMutation = useMutation({
    mutationFn: () => apiFetch('/api/ai/chat/history', { method: 'DELETE' }),
    onSuccess: () => {
      setMessages([]);
      queryClient.invalidateQueries({ queryKey: ['ai-chat-history', authUid] });
      showToast(language === 'fa' ? 'تاریخچه گفتگو پاک شد' : 'Chat history cleared');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const sendChatMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending) return;
    const historySnapshot = messages.slice(-10).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text: trimmed, time: nowTimeLabel() }]);
    setChatInput('');
    chatMutation.mutate({ msg: trimmed, history: historySnapshot });
  };

  const scannerMutation = useMutation({
    mutationFn: () =>
      apiFetch<NonNullable<typeof scannerResult>>('/api/ai/scan-ingredients', {
        method: 'POST',
        body: JSON.stringify({
          base64Data: scannerPhoto?.base64Data,
          mimeType: scannerPhoto?.mimeType,
          manualIngredientsText: scannerText || undefined,
        }),
      }),
    onSuccess: (res) => {
      setScannerResult(res);
      if (res.extractedIngredients?.length && !scannerText) {
        setScannerText(res.extractedIngredients.join(', '));
      }
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteHistoryMutation = useMutation({
    mutationFn: () => apiFetch('/api/assessments', { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      showToast(language === 'fa' ? 'سوابق ارزیابی حذف شدند' : 'Assessment records deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createTopicMutation = useMutation({
    mutationFn: () =>
      apiFetch<CommunityTopic>('/api/topics', {
        method: 'POST',
        body: JSON.stringify({
          title: newTopicTitle.trim(),
          body: newTopicBody.trim(),
          category: newTopicCategory,
          taggedProductIds: newTopicTaggedIds,
        }),
      }),
    onSuccess: (created) => {
      setNewTopicTitle('');
      setNewTopicBody('');
      setNewTopicTaggedIds([]);
      setTopicProductQuery('');
      setNewTopicOpen(false);
      setTopicFilter('all');
      setExpandedTopicIds((prev) => ({ ...prev, [created.id]: true }));
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'تاپیک شما منتشر شد' : 'Your topic was published');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const createReplyMutation = useMutation({
    mutationFn: ({ topicId, body, taggedProductIds }: { topicId: number; body: string; taggedProductIds: number[] }) =>
      apiFetch<CommunityReply>(`/api/topics/${topicId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim(), taggedProductIds }),
      }),
    onSuccess: (_, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.topicId]: '' }));
      setReplyTaggedIds((prev) => ({ ...prev, [vars.topicId]: [] }));
      if (replyTagPickerTopicId === vars.topicId) {
        setReplyTagPickerTopicId(null);
        setReplyProductQuery('');
      }
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'پاسخ شما ثبت شد' : 'Reply posted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (topicId: number) => apiFetch(`/api/topics/${topicId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'تاپیک حذف شد' : 'Topic deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteReplyMutation = useMutation({
    mutationFn: ({ topicId, replyId }: { topicId: number; replyId: number }) =>
      apiFetch(`/api/topics/${topicId}/replies/${replyId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-stats'] });
      showToast(language === 'fa' ? 'پاسخ حذف شد' : 'Reply deleted');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const voteTopicMutation = useMutation({
    mutationFn: ({ topicId, vote }: { topicId: number; vote: 1 | -1 }) =>
      apiFetch<{
        topicId: number;
        likeCount: number;
        dislikeCount: number;
        userVote: 1 | -1 | 0;
        interactionScore: number;
      }>(`/api/topics/${topicId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-topics'] });
      queryClient.invalidateQueries({ queryKey: ['product-topics'] });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const toggleArrayItem = (arr: string[], val: string) =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const concernOptions = [
    { key: 'acne', en: 'Visible blemishes / breakouts', fa: 'جوش و آکنه ظاهری' },
    { key: 'dark_spots', en: 'Dark spots', fa: 'لک‌های تیره' },
    { key: 'post_acne_marks', en: 'Post-acne marks', fa: 'جای جوش' },
    { key: 'redness', en: 'Apparent redness', fa: 'قرمزی پوست' },
    { key: 'uneven_tone', en: 'Uneven skin tone', fa: 'ناهمواری رنگ پوست' },
    { key: 'pores', en: 'Visible pores', fa: 'منافذ باز' },
    { key: 'texture', en: 'Rough surface texture', fa: 'زبری سطح پوست' },
    { key: 'dryness', en: 'Dryness & flaking', fa: 'خشکی و پوسته‌ریزی' },
    { key: 'hair_thinning', en: 'Hair thinning / root density', fa: 'ریزش و کم‌پشتی مو' },
    { key: 'scalp_oiliness', en: 'Oily scalp & buildup', fa: 'چربی و سنگینی کف سر' },
    { key: 'scalp_dryness', en: 'Dry or sensitive scalp', fa: 'خشکی و حساسیت کف سر' },
    { key: 'hair_damage', en: 'Damaged / frizzy hair', fa: 'آسیب‌دیدگی و خشکی ساقه مو' },
  ];

  const starterPrompts =
    language === 'fa'
      ? [
          'پوست و موی من الان چه نیازی دارند؟',
          'آیا محصولات روتین فعلی‌ام با هم تداخل دارند؟',
          'بهترین روتین برای کنترل منافذ و تقویت ریشه مو چیست؟',
        ]
      : [
          'What do my skin & hair need most right now?',
          'Do any products in my routine conflict?',
          'Best routine for pores and hair root density?',
        ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      drag="y"
      dragControls={dragControls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.45 }}
      onDragEnd={handleSheetDragEnd}
      className="fixed inset-0 z-[65] flex flex-col bg-[var(--bg-canvas)] overflow-hidden"
    >
      {/* Top Drag-to-Close Handle & Sticky iOS-Style Sheet Header */}
      <header
        onPointerDown={(e) => dragControls.start(e)}
        className="shrink-0 select-none touch-none border-b border-[var(--border-hairline)] bg-[var(--bg-card)]/92 backdrop-blur-md px-4 sm:px-6 pt-safe pb-3"
      >
        <div className="mx-auto w-11 h-1.5 rounded-full bg-black/15 mt-2.5 mb-2.5 cursor-grab active:cursor-grabbing" />

        <div className="mx-auto max-w-5xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shadow-[0_4px_16px_rgba(226,115,150,0.4)] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t.aiSkin.title}
              </h1>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {language === 'fa'
                  ? 'برای بستن به پایین بکشید یا ضربه بزنید'
                  : 'Drag down or tap close to return'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleCloseScreen}
            aria-label={language === 'fa' ? 'بستن صفحه مشاوره' : 'Close consultation'}
            className="w-10 h-10 rounded-full glass-sub border border-white/60 dark:border-white/15 flex items-center justify-center hover:border-[#E27396]/50 active:scale-90 transition-all cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Equal-sized Frosted Segmented Switcher */}
        {isAuthenticated && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="mx-auto max-w-3xl mt-3 grid grid-cols-4 gap-1.5 p-1 rounded-full glass-sub"
          >
            {[
              { id: 'consult', label: t.aiSkin.tabConsult, icon: Sparkles },
              { id: 'chat', label: t.aiSkin.tabChat, icon: MessageSquare },
              { id: 'topics', label: t.aiSkin.tabTopics, icon: MessagesSquare },
              { id: 'history', label: t.aiSkin.tabHistory, icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 sm:px-4 rounded-full text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-[0_0_16px_rgba(226,115,150,0.42)]'
                      : 'text-[#C8537A] dark:text-[#F2A0BA] hover:bg-[#E27396]/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Full-Screen Content */}
      {!isAuthenticated ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
          <AuthGateCard />
        </div>
      ) : activeTab === 'chat' ? (
        /* TAB 2: LATEST APPLE iMESSAGE LIQUID-GLASS CHAT EXPERIENCE */
        <div className="flex-1 flex flex-col min-h-0 max-w-3xl w-full mx-auto">
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-3">
            {/* iMessage Contact Hero Header */}
            <div className="text-center py-3 space-y-1.5">
              <div className="mx-auto flex justify-center">
                <BrandLogo size="md" layout="icon" shape="circle" />
              </div>
              <p className="text-xs font-extrabold">cafebioty AI</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {language === 'fa'
                  ? 'امروز · متصل به پروفایل، روتین و کاتالوگ پوست و مو'
                  : 'Today · Connected to your skin, hair & routine profile'}
              </p>
              {messages.length > 0 && (
                <button
                  type="button"
                  disabled={clearChatMutation.isPending}
                  onClick={() => clearChatMutation.mutate()}
                  className="inline-flex items-center gap-1.5 min-h-[28px] px-3 rounded-full glass-sub text-[11px] font-bold text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{language === 'fa' ? 'پاک کردن تاریخچه گفتگو' : 'Clear Chat History'}</span>
                </button>
              )}
            </div>

            {/* Weekly Skin Progress Tracking Card / Button in Chat */}
            {(() => {
              const hasBaseline = Boolean(skinTrackingStatus?.hasBaseline);
              const isDue = Boolean(skinTrackingStatus?.schedule?.isDue);
              const daysUntilNext = skinTrackingStatus?.schedule?.daysUntilNext ?? 7;

              const statusSubtext = !hasBaseline
                ? SKIN_TRACKING_COPY.chatNoBaselineText
                : isDue
                ? SKIN_TRACKING_COPY.chatDueText
                : `پیگیری بعدی تا ${formatNumber(daysUntilNext, 'fa')} روز دیگر (${SKIN_TRACKING_COPY.chatEarlyWarning})`;

              return (
                <div
                  className={`rounded-3xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 transition-all ${
                    isDue
                      ? 'bg-gradient-to-r from-[#DF6B92]/15 to-[#EE8FAD]/20 border border-[#E27396]/45 shadow-sm'
                      : 'glass-panel border border-black/[0.06] dark:border-white/[0.1] opacity-90'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {SKIN_TRACKING_COPY.chatButtonTitle}
                    </p>
                    <p
                      className={`text-[11px] leading-relaxed ${
                        isDue
                          ? 'font-bold text-[#B83D68] dark:text-[#F7B3C9]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {statusSubtext}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTrackingCaptureOpen(true)}
                    className={`min-h-[38px] px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                      isDue || !hasBaseline
                        ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/25'
                        : 'glass-sub text-[var(--text-muted)] hover:text-[#C8537A]'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {!hasBaseline
                        ? 'ثبت عکس پایه'
                        : isDue
                        ? 'ارسال عکس پیگیری'
                        : 'ارسال زودتر'}
                    </span>
                  </button>
                </div>
              );
            })()}

            {messages.length === 0 && (
              <div className="space-y-3 pt-1">
                <div className="max-w-[82%] me-auto rounded-[22px] rounded-es-[6px] bg-white/88 dark:bg-white/[0.11] border border-black/[0.06] dark:border-white/[0.12] px-4 py-3 text-sm leading-relaxed shadow-sm">
                  {language === 'fa'
                    ? 'سلام! من تحلیل‌گر هوشمند cafebioty هستم. درباره وضعیت پوست و مو، ترتیب لایه‌بندی سرم‌ها یا تداخل محصولات روتینت بپرس.'
                    : 'Hi there — I am cafebioty AI. Ask anything about your skin or hair diagnosis, routine layering, or product compatibility.'}
                </div>

                {/* Quick iMessage Starter Chips */}
                <div className="flex flex-wrap gap-2 ps-1">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendChatMessage(prompt)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full glass-sub border border-[#E27396]/25 text-xs font-semibold text-[#C8537A] dark:text-[#F2A0BA] hover:border-[#E27396]/55 active:scale-95 transition-all cursor-pointer text-start"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => {
              const isUser = m.role === 'user';
              const isLastUser =
                isUser && idx === messages.map((x) => x.role).lastIndexOf('user');
              const cardMeta = m.meta && m.meta.type === 'skin_tracking_result' ? m.meta : null;

              if (cardMeta) {
                const delta = cardMeta.overallChangePercent;
                const dir =
                  Math.abs(delta) < 3 ? 'unchanged' : delta > 0 ? 'improved' : 'worsened';
                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col items-start"
                  >
                    <div className="w-full max-w-[90%] sm:max-w-[78%] rounded-3xl glass-panel border border-[#E27396]/35 p-4 space-y-3 shadow-md">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                          <span className="text-xs font-extrabold">
                            {cardMeta.isBaseline ? 'نتیجه عکس پایه پوست' : 'نتیجه پیگیری هفتگی پوست'}
                          </span>
                          {cardMeta.isApproximate && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              {SKIN_TRACKING_COPY.approximateBadge}
                            </span>
                          )}
                        </div>
                        <span
                          dir="ltr"
                          className={`inline-flex items-center gap-1 text-xs font-extrabold tabular-nums ${
                            dir === 'improved'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : dir === 'worsened'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {dir === 'improved' ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : dir === 'worsened' ? (
                            <ArrowDownRight className="w-4 h-4" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" />
                          )}
                          {cardMeta.overallScoreBefore ?? cardMeta.overallScoreAfter} →{' '}
                          {cardMeta.overallScoreAfter} ({delta > 0 ? `+${delta}%` : `${delta}%`})
                        </span>
                      </div>

                      {cardMeta.topChanges && cardMeta.topChanges.length > 0 && !cardMeta.isBaseline && (
                        <div className="grid grid-cols-3 gap-2">
                          {cardMeta.topChanges.slice(0, 3).map((tc) => (
                            <div key={tc.key} className="rounded-2xl glass-sub p-2 text-center">
                              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                                {tc.label_fa}
                              </p>
                              <p
                                dir="ltr"
                                className={`text-xs font-extrabold tabular-nums mt-0.5 ${
                                  tc.direction === 'improved'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : tc.direction === 'worsened'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {tc.change_percent > 0
                                  ? `+${tc.change_percent}%`
                                  : `${tc.change_percent}%`}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                        {cardMeta.summary_fa}
                      </p>

                      <button
                        type="button"
                        onClick={() => navigate('/changes')}
                        className="w-full min-h-[38px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-extrabold cursor-pointer"
                      >
                        مشاهده جزئیات کامل
                      </button>
                    </div>
                    <span className="mt-1 px-1.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                      {m.time}
                    </span>
                  </motion.div>
                );
              }

              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2 }}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] sm:max-w-[75%] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                      isUser
                        ? 'rounded-[22px] rounded-ee-[6px] bg-gradient-to-br from-[#E27396] to-[#D45D83] text-white'
                        : 'rounded-[22px] rounded-es-[6px] bg-white/90 dark:bg-white/[0.11] border border-black/[0.06] dark:border-white/[0.12] text-[var(--text-primary)]'
                    }`}
                  >
                    {m.text}
                  </div>
                  <span className="mt-1 px-1.5 text-[10px] text-[var(--text-muted)] tabular-nums">
                    {isLastUser
                      ? language === 'fa'
                        ? `تحویل داده شد · ${m.time}`
                        : `Delivered · ${m.time}`
                      : m.time}
                  </span>
                </motion.div>
              );
            })}

            {/* iMessage Animated Liquid-Glass Typing Indicator */}
            {chatMutation.isPending && (
              <div className="flex items-start">
                <div className="rounded-[22px] rounded-es-[6px] bg-white/90 dark:bg-white/[0.11] border border-black/[0.06] dark:border-white/[0.12] px-4 py-3 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-[#C8537A]/70 animate-bounce [animation-delay:-0.25s]" />
                  <span className="w-2 h-2 rounded-full bg-[#C8537A]/70 animate-bounce [animation-delay:-0.12s]" />
                  <span className="w-2 h-2 rounded-full bg-[#C8537A]/70 animate-bounce" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Embedded Ingredient Label Scanner Drawer inside AI Chat */}
          {chatScannerOpen && (
            <div className="shrink-0 mx-3 sm:mx-6 mb-2 rounded-3xl glass-panel border border-[#E27396]/30 p-4 space-y-3 max-h-[55vh] overflow-y-auto overscroll-contain shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScanLine className="w-4 h-4 text-[#C8537A] dark:text-[#F2A0BA]" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold">{t.aiSkin.scannerTitle}</h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {language === 'fa'
                        ? 'اسکن عکس برچسب محصول یا متن ترکیبات داخل چت'
                        : 'Scan a label photo or paste INCI ingredients directly in chat'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChatScannerOpen(false)}
                  aria-label={t.common.close}
                  className="w-8 h-8 rounded-full glass-sub flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-full glass-sub text-xs font-semibold cursor-pointer hover:border-[#E27396]/45">
                  <Upload className="w-3.5 h-3.5 text-[#D8668B] dark:text-[#F2A0BA]" />
                  <span>{language === 'fa' ? 'آپلود تصویر برچسب' : 'Upload Label Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const dataUrl = String(reader.result);
                        setScannerPhoto({
                          base64Data: dataUrl.split(',')[1] || '',
                          mimeType: file.type === 'image/png' ? 'image/png' : 'image/jpeg',
                        });
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>

                {scannerPhoto && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C8537A] dark:text-[#F2A0BA]">
                    {language === 'fa' ? 'تصویر آماده تحلیل' : 'Photo ready'}
                    <button
                      type="button"
                      onClick={() => setScannerPhoto(null)}
                      className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>

              <textarea
                rows={2}
                value={scannerText}
                onChange={(e) => setScannerText(e.target.value)}
                placeholder="Aqua, Glycerin, Niacinamide, Salicylic Acid, Panthenol..."
                className="w-full rounded-2xl glass-sub px-3.5 py-2 text-xs sm:text-sm focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-[var(--text-muted)]">{t.aiSkin.externalNotice}</span>
                <button
                  type="button"
                  disabled={scannerMutation.isPending || (!scannerPhoto && !scannerText.trim())}
                  onClick={() => scannerMutation.mutate()}
                  className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/25 disabled:opacity-40 cursor-pointer"
                >
                  {scannerMutation.isPending ? t.common.loading : t.aiSkin.scannerButton}
                </button>
              </div>

              {scannerResult && (
                <div className="rounded-2xl glass-sub border border-[#E27396]/25 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#C8537A] dark:text-[#F2A0BA]">
                      {scannerResult.compatibilityStatus}
                    </span>
                    <button
                      type="button"
                      disabled={chatMutation.isPending}
                      onClick={() => {
                        const analysis =
                          language === 'fa' ? scannerResult.analysisFa : scannerResult.analysisEn;
                        const precautions =
                          language === 'fa'
                            ? scannerResult.precautionsFa
                            : scannerResult.precautionsEn;
                        const summaryPrompt =
                          language === 'fa'
                            ? `نتیجه اسکن ترکیبات (${scannerResult.compatibilityStatus || ''}): ${
                                analysis || ''
                              }${precautions ? `\nنکات احتیاطی: ${precautions}` : ''}\nلطفاً بررسی کن این محصول با روتین فعلی و وضعیت پوست و موی من چطور و در چه زمانی استفاده شود؟`
                            : `Scanned ingredient summary (${scannerResult.compatibilityStatus || ''}): ${
                                analysis || ''
                              }${precautions ? `\nPrecautions: ${precautions}` : ''}\nHow and when should I layer this safely with my current routine and skin/hair profile?`;
                        setChatScannerOpen(false);
                        sendChatMessage(summaryPrompt);
                      }}
                      className="min-h-[30px] px-3 rounded-full bg-[#E27396]/15 text-[#C8537A] dark:text-[#F2A0BA] text-[11px] font-bold hover:bg-[#E27396]/25 cursor-pointer disabled:opacity-50"
                    >
                      {language === 'fa' ? 'ارسال برای بررسی در چت' : 'Ask AI in Chat'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {language === 'fa' ? scannerResult.analysisFa : scannerResult.analysisEn}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-hairline)] pt-2">
                    {language === 'fa' ? scannerResult.precautionsFa : scannerResult.precautionsEn}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Floating iMessage Liquid Glass Composer Bar */}
          <div className="shrink-0 px-3 sm:px-6 pb-4 pt-2 pb-safe bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/92 to-transparent">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage(chatInput);
              }}
              className="rounded-full glass-panel border border-white/75 dark:border-white/18 p-1.5 flex items-center gap-2 shadow-[0_10px_32px_rgba(24,18,26,0.09)]"
            >
              <button
                type="button"
                onClick={() => setChatScannerOpen((v) => !v)}
                aria-label={t.aiSkin.tabScanner}
                title={t.aiSkin.tabScanner}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                  chatScannerOpen
                    ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                    : 'glass-sub text-[#C8537A] dark:text-[#F2A0BA] hover:scale-105'
                }`}
              >
                <ScanLine className="w-4 h-4" />
              </button>

              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={language === 'fa' ? 'پیام iMessage به مشاور زیبایی…' : 'Message cafebioty AI…'}
                className="flex-1 bg-transparent px-2 py-2 text-sm focus:outline-none"
              />

              <button
                type="submit"
                disabled={chatMutation.isPending || !chatInput.trim()}
                aria-label={t.aiSkin.send}
                className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#E27396]/35 active:scale-90 transition-all cursor-pointer disabled:opacity-35"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* SCROLLABLE FULL-SCREEN WORKSPACE FOR CONSULTATION WIZARD, SCANNER & HISTORY */
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-5 pb-12 space-y-6">
            {/* TAB 1: CONSULTATION WIZARD */}
            {activeTab === 'consult' && (
              <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        if (n <= step || consentChecked) setStep(n as typeof step);
                      }}
                      className={`h-2 flex-1 rounded-full transition-colors cursor-pointer ${
                        step >= n ? 'bg-[#E27396]' : 'bg-black/[0.06] dark:bg-white/[0.08]'
                      }`}
                      aria-label={`Step ${n}`}
                    />
                  ))}
                </div>

                {step === 1 && (
                  <div className="space-y-5 max-w-2xl">
                    <h2 className="font-display text-2xl font-bold">{t.aiSkin.step1Title}</h2>
                    <p className="text-sm leading-relaxed text-[var(--text-muted)]">{t.aiSkin.step1Intro}</p>
                    <ul className="space-y-2.5 text-sm">
                      {t.aiSkin.step1Bullets.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA] mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <label className="flex items-start gap-3 p-4 rounded-2xl glass-sub cursor-pointer text-xs leading-relaxed">
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => setConsentChecked(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#E27396]"
                      />
                      <span>{t.aiSkin.consentLabel}</span>
                    </label>
                    <button
                      disabled={!consentChecked}
                      onClick={() => setStep(2)}
                      className="min-h-[44px] px-7 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-[#E27396]/22 active:scale-[0.97] disabled:opacity-40 cursor-pointer transition-all"
                    >
                      {t.common.next}
                    </button>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-display text-2xl font-semibold">{t.aiSkin.step2Title}</h2>
                      <p className="mt-1 text-sm text-[var(--text-muted)]">{t.aiSkin.step2Subtitle}</p>
                    </div>

                    {cameraAngle && (
                      <div className="rounded-3xl glass-sub p-4 space-y-3 max-w-md">
                        <video
                          ref={videoRef}
                          className="w-full rounded-2xl bg-black aspect-[4/3] object-cover"
                          muted
                          playsInline
                          disablePictureInPicture
                          disableRemotePlayback
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={captureCameraFrame}
                            className="flex-1 min-h-[44px] rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm shadow-[#E27396]/20 cursor-pointer"
                          >
                            {language === 'fa' ? 'ثبت تصویر' : 'Capture Photo'}
                          </button>
                          <button
                            onClick={() => {
                              cameraStream?.getTracks().forEach((tr) => tr.stop());
                              setCameraStream(null);
                              setCameraAngle(null);
                            }}
                            className="min-h-[44px] px-5 rounded-full glass-sub text-xs font-semibold cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid sm:grid-cols-3 gap-4">
                      {(['front', 'left', 'right'] as Angle[]).map((angle) => {
                        const uploaded = photos[angle];
                        const label =
                          angle === 'front'
                            ? t.aiSkin.angleFront
                            : angle === 'left'
                            ? t.aiSkin.angleLeft
                            : t.aiSkin.angleRight;
                        return (
                          <div
                            key={angle}
                            className="rounded-3xl glass-sub p-4 flex flex-col justify-between gap-3"
                          >
                            <p className="text-sm font-bold">{label}</p>
                            {uploaded ? (
                              <div className="space-y-2">
                                <img
                                  src={uploaded.previewUrl}
                                  alt={label}
                                  className="w-full aspect-[4/3] object-cover rounded-2xl"
                                />
                                <p className="text-xs text-[var(--text-muted)]">{uploaded.qualityHint}</p>
                              </div>
                            ) : (
                              <div className="aspect-[4/3] rounded-2xl border border-dashed border-[var(--border-hairline)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                                {language === 'fa' ? 'بدون تصویر' : 'Optional'}
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button
                                onClick={() => startCamera(angle)}
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full glass-panel text-xs font-semibold cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                {language === 'fa' ? 'دوربین' : 'Camera'}
                              </button>
                              <label className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full glass-panel text-xs font-semibold cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {language === 'fa' ? 'آپلود' : 'Upload'}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) validateImageAndRead(file, angle);
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1.5">
                        {language === 'fa'
                          ? 'توضیحات تکمیلی درباره پوست یا مو (اختیاری)'
                          : 'Additional notes about your skin, scalp, or hair (optional)'}
                      </label>
                      <input
                        value={visionNotes}
                        onChange={(e) => setVisionNotes(e.target.value)}
                        placeholder={
                          language === 'fa'
                            ? 'مثلاً حس کشیدگی بعد از شستشو یا چربی کف سر…'
                            : 'e.g., tightness after cleansing or oily scalp roots…'
                        }
                        className="w-full rounded-full glass-sub px-4 py-2.5 text-sm focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        disabled={Object.keys(photos).length === 0 || visionMutation.isPending}
                        onClick={() => visionMutation.mutate()}
                        className="min-h-[44px] px-7 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-[#E27396]/22 active:scale-[0.97] disabled:opacity-40 transition-all cursor-pointer"
                      >
                        {visionMutation.isPending ? t.aiSkin.analyzingPhotos : t.aiSkin.analyzePhotos}
                      </button>
                      <button
                        onClick={() => {
                          setVisionResult(null);
                          setStep(4);
                        }}
                        className="min-h-[44px] px-5 py-2 rounded-full glass-sub text-sm font-semibold hover:opacity-85 cursor-pointer"
                      >
                        {t.aiSkin.skipScan}
                      </button>
                    </div>
                  </div>
                )}

                {step === 3 && visionResult && (
                  <div className="space-y-4">
                    <h2 className="font-display text-2xl font-bold">{t.aiSkin.step3Title}</h2>
                    {(visionResult.deepSummaryFa || visionResult.deepSummaryEn) && (
                      <div className="rounded-2xl glass-sub border border-[#E27396]/28 p-4 text-sm leading-relaxed">
                        {language === 'fa' ? visionResult.deepSummaryFa : visionResult.deepSummaryEn}
                      </div>
                    )}
                    <div className="rounded-2xl glass-sub p-3.5 text-xs text-[var(--text-muted)] flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-[#D8668B] dark:text-[#F2A0BA] shrink-0 mt-0.5" />
                      <span>{language === 'fa' ? visionResult.limitationsFa || t.aiSkin.step3Limitations : visionResult.limitationsEn || t.aiSkin.step3Limitations}</span>
                    </div>
                    {visionResult.imageQuality && (
                      <div className="text-xs text-[var(--text-muted)]">
                        {language === 'fa'
                          ? `نور: ${visionResult.imageQuality.lighting} · وضوح: ${visionResult.imageQuality.sharpness} · کادر: ${visionResult.imageQuality.framing}`
                          : `Lighting: ${visionResult.imageQuality.lighting} · Sharpness: ${visionResult.imageQuality.sharpness} · Framing: ${visionResult.imageQuality.framing}`}
                      </div>
                    )}
                    <div className="grid sm:grid-cols-2 gap-3.5">
                      {visionResult.observations.map((obs, i) => (
                        <div key={i} className="rounded-2xl glass-sub p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                            <span className="font-bold text-[var(--text-primary)]">{obs.feature}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {obs.zone && (
                                <span className="px-2 py-0.5 rounded-full bg-[#E27396]/14 text-[#B83D68] text-[10px] font-bold">
                                  {obs.zone}
                                </span>
                              )}
                              <span>{obs.confidence}</span>
                            </div>
                          </div>
                          <p className="text-xs sm:text-sm leading-relaxed">
                            {language === 'fa' ? obs.noteFa : obs.noteEn}
                          </p>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => setStep(4)}
                      className="min-h-[44px] px-7 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-[#E27396]/22 cursor-pointer"
                    >
                      {t.common.next}
                    </button>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-6">
                    <h2 className="font-display text-2xl font-bold">{t.aiSkin.step4Title}</h2>
                    <div className="grid sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-xs font-bold mb-2">
                          {language === 'fa' ? 'نوع پوست شما' : 'Self-Reported Skin Type'}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              { id: 'dry', fa: 'خشک', en: 'Dry', Icon: Wind },
                              { id: 'oily', fa: 'چرب', en: 'Oily', Icon: Droplets },
                              { id: 'combination', fa: 'مختلط', en: 'Combination', Icon: Contrast },
                              { id: 'normal', fa: 'نرمال', en: 'Normal', Icon: Smile },
                              { id: 'sensitive', fa: 'حساس', en: 'Sensitive', Icon: Feather },
                            ] as const
                          ).map(({ id, fa, en, Icon }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setForm({ ...form, skinType: id })}
                              className={`min-h-[40px] ps-2 pe-3.5 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                                form.skinType === id
                                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/20'
                                  : 'glass-sub text-[var(--text-primary)]'
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center ${
                                  form.skinType === id
                                    ? 'bg-white/25 text-white'
                                    : 'bg-[#E27396]/14 text-[#C8537A] dark:text-[#F2A0BA]'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </span>
                              <span>{language === 'fa' ? fa : en}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-2">
                          {language === 'fa' ? 'میزان حساسیت پوست' : 'Skin Sensitivity Level'}
                        </label>
                        <div className="flex gap-2">
                          {(
                            [
                              { id: 'low', fa: 'کم', en: 'Low' },
                              { id: 'moderate', fa: 'متوسط', en: 'Moderate' },
                              { id: 'high', fa: 'زیاد', en: 'High' },
                            ] as const
                          ).map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => setForm({ ...form, sensitivityLevel: lvl.id })}
                              className={`flex-1 min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                                form.sensitivityLevel === lvl.id
                                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm shadow-[#E27396]/20'
                                  : 'glass-sub text-[var(--text-primary)]'
                              }`}
                            >
                              {language === 'fa' ? lvl.fa : lvl.en}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-2">
                        {language === 'fa' ? 'نگرانی‌ها و اهداف مراقبتی' : 'Visible Concerns & Goals'}
                      </label>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {concernOptions.map((c) => {
                          const active = form.concerns.includes(c.key);
                          return (
                            <button
                              key={c.key}
                              type="button"
                              onClick={() => setForm({ ...form, concerns: toggleArrayItem(form.concerns, c.key) })}
                              className={`min-h-[42px] px-4 py-2 rounded-full text-xs text-start cursor-pointer ${
                                active
                                  ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold shadow-sm shadow-[#E27396]/20'
                                  : 'glass-sub text-[var(--text-primary)] font-medium'
                              }`}
                            >
                              {language === 'fa' ? c.fa : c.en}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          {language === 'fa' ? 'محصولات فعلی و واکنش‌های قبلی' : 'Current Products & Past Reactions'}
                        </label>
                        <textarea
                          rows={2}
                          value={form.currentProducts}
                          onChange={(e) => setForm({ ...form, currentProducts: e.target.value })}
                          placeholder={language === 'fa' ? 'مثلاً شوینده ملایم، ضدآفتاب…' : 'e.g., gentle cleanser, vitamin C serum…'}
                          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">
                          {language === 'fa' ? 'آلرژی‌های شناخته‌شده (با کاما جدا کنید)' : 'Known Allergies (comma-separated)'}
                        </label>
                        <input
                          value={allergyInput}
                          onChange={(e) => {
                            setAllergyInput(e.target.value);
                            setForm({
                              ...form,
                              allergies: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            });
                          }}
                          placeholder={language === 'fa' ? 'مثلاً عطر، سالیسیلات…' : 'e.g., fragrance, salicylates…'}
                          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl glass-sub p-4 space-y-3">
                      <p className="text-xs font-semibold">
                        {language === 'fa' ? 'غربالگری ایمنی ترکیبات فعال' : 'Mandatory Safety Screening'}
                      </p>
                      <div className="flex flex-wrap gap-6 text-xs">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.isPregnant}
                            onChange={(e) => setForm({ ...form, isPregnant: e.target.checked })}
                            className="w-4 h-4 accent-[#E27396]"
                          />
                          {language === 'fa' ? 'باردار هستم' : 'Pregnant'}
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.isBreastfeeding}
                            onChange={(e) => setForm({ ...form, isBreastfeeding: e.target.checked })}
                            className="w-4 h-4 accent-[#E27396]"
                          />
                          {language === 'fa' ? 'در دوران شیردهی هستم' : 'Breastfeeding'}
                        </label>
                      </div>
                      <input
                        value={form.activeMedications}
                        onChange={(e) => setForm({ ...form, activeMedications: e.target.value })}
                        placeholder={language === 'fa' ? 'داروهای پوستی یا خوراکی فعلی (اختیاری)' : 'Current topical or oral medications (optional)'}
                        className="w-full rounded-full glass-panel px-4 py-2 text-xs"
                      />
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={() => setStep(visionResult ? 3 : 2)}
                        className="min-h-[44px] px-5 py-2 rounded-full glass-sub text-sm font-semibold cursor-pointer"
                      >
                        {t.common.back}
                      </button>
                      <button
                        onClick={() => setStep(5)}
                        className="min-h-[44px] px-7 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-[#E27396]/22 cursor-pointer"
                      >
                        {t.common.next}
                      </button>
                    </div>
                  </div>
                )}

                {step === 5 && (
                  <div className="space-y-6 max-w-2xl">
                    <h2 className="font-display text-2xl font-bold">{t.aiSkin.step5Title}</h2>
                    <div>
                      <label className="block text-xs font-bold mb-2">
                        {language === 'fa' ? 'سطح روتین پیشنهادی' : 'Routine Complexity Preference'}
                      </label>
                      <div className="grid sm:grid-cols-3 gap-3">
                        {[
                          { id: 'basic', en: 'Basic Essentials (3 steps)', fa: 'پایه و ضروری (۳ مرحله)' },
                          { id: 'balanced', en: 'Balanced Science (4–5 steps)', fa: 'متعادل علمی (۴ تا ۵ مرحله)' },
                          { id: 'advanced', en: 'Advanced Renewal (5–6 steps)', fa: 'پیشرفته و جامع (۵ تا ۶ مرحله)' },
                        ].map((tier) => (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setForm({ ...form, routineTier: tier.id as SkinProfileData['routineTier'] })}
                            className={`p-4 rounded-3xl text-start text-xs font-semibold cursor-pointer ${
                              form.routineTier === tier.id
                                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white font-bold shadow-sm shadow-[#E27396]/22'
                                : 'glass-sub text-[var(--text-primary)]'
                            }`}
                          >
                            {language === 'fa' ? tier.fa : tier.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[var(--text-muted)] mb-1">
                          {language === 'fa' ? 'حداقل بودجه (تومان)' : 'Min Budget (Toman)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={form.budgetMin || ''}
                          onChange={(e) =>
                            setForm({ ...form, budgetMin: parseEnglishInt(e.target.value, 0) })
                          }
                          className="w-full rounded-full glass-sub px-4 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--text-muted)] mb-1">
                          {language === 'fa' ? 'بودجه مطلوب (تومان)' : 'Preferred (Toman)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={form.budgetPreferred || ''}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              budgetPreferred: parseEnglishInt(e.target.value, 0),
                            })
                          }
                          className="w-full rounded-full glass-sub px-4 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--text-muted)] mb-1">
                          {language === 'fa' ? 'حداکثر بودجه (تومان)' : 'Max Budget (Toman)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={form.budgetMax || ''}
                          onChange={(e) =>
                            setForm({ ...form, budgetMax: parseEnglishInt(e.target.value, 0) })
                          }
                          className="w-full rounded-full glass-sub px-4 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {language === 'fa' ? 'سقف بودجه انتخابی:' : 'Selected ceiling:'}{' '}
                      {formatMoney(0, form.budgetMax || 0, currency, language)}
                    </p>

                    <div className="flex gap-3">
                      <button
                        onClick={() => setStep(4)}
                        className="min-h-[44px] px-5 py-2 rounded-full glass-sub text-sm font-semibold cursor-pointer"
                      >
                        {t.common.back}
                      </button>
                      <button
                        disabled={generateMutation.isPending}
                        onClick={() => generateMutation.mutate()}
                        className="min-h-[44px] px-7 py-2 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] hover:brightness-105 text-white text-sm font-bold shadow-md shadow-[#E27396]/22 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {generateMutation.isPending ? t.aiSkin.generatingRoutine : t.aiSkin.generateRoutine}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: COMMUNITY TOPICS & Q&A DISCUSSIONS */}
            {activeTab === 'topics' && (
              <div className="space-y-5">
                {/* Header + New Topic Action + All / Others / Mine Filter */}
                <div className="rounded-3xl glass-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold">
                        {language === 'fa'
                          ? 'تاپیک‌ها و پرسش و پاسخ کاربران'
                          : 'Community Topics & Q&A'}
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {language === 'fa'
                          ? 'سوال بپرسید، تجربه مصرف محصولات روتین را به اشتراک بگذارید و با بقیه گفتگو کنید.'
                          : 'Ask skincare & haircare questions, share product experiences, and discuss routines.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setNewTopicOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-md shadow-[#E27396]/22 active:scale-95 transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{language === 'fa' ? 'تاپیک جدید' : 'Ask Question'}</span>
                    </button>
                  </div>

                  {/* Ownership & Engagement Filter: All / Most Interactive / Others / Mine */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="grid grid-cols-2 sm:inline-grid sm:grid-cols-4 gap-1 p-1 rounded-2xl sm:rounded-full glass-sub">
                      {(
                        [
                          { id: 'all', en: 'All', fa: 'همه' },
                          { id: 'most_interactive', en: 'Most Active', fa: 'پرتعامل‌ترین' },
                          { id: 'others', en: 'Others', fa: 'تاپیک‌های بقیه' },
                          { id: 'mine', en: 'Mine', fa: 'تاپیک‌های من' },
                        ] as const
                      ).map((flt) => {
                        const active = topicFilter === flt.id;
                        return (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() => setTopicFilter(flt.id)}
                            className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white shadow-sm'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {flt.id === 'most_interactive' && <Flame className="w-3.5 h-3.5 shrink-0" />}
                            <span>{language === 'fa' ? flt.fa : flt.en}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Topic Category Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', en: 'All Categories', fa: 'همه موضوعات' },
                          { id: 'skincare', en: 'Skincare', fa: 'مراقبت پوست' },
                          { id: 'haircare', en: 'Hair & Scalp', fa: 'مو و کف سر' },
                          { id: 'routine', en: 'Routine', fa: 'روتین' },
                          { id: 'ingredients', en: 'Ingredients', fa: 'ترکیبات' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setTopicCategoryFilter(cat.id)}
                          className={`min-h-[32px] px-3 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                            topicCategoryFilter === cat.id
                              ? 'bg-[#E27396]/18 text-[#C8537A] dark:text-[#F2A0BA]'
                              : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {language === 'fa' ? cat.fa : cat.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Create New Topic Form */}
                  {newTopicOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (
                          newTopicTitle.trim().length < 3 ||
                          newTopicBody.trim().length < 6 ||
                          createTopicMutation.isPending
                        ) {
                          return;
                        }
                        createTopicMutation.mutate();
                      }}
                      className="rounded-2xl glass-sub border border-[#E27396]/25 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold">
                          {language === 'fa' ? 'ایجاد تاپیک و سوال جدید' : 'Start a New Discussion'}
                        </span>
                        <select
                          value={newTopicCategory}
                          onChange={(e) =>
                            setNewTopicCategory(
                              e.target.value as 'skincare' | 'haircare' | 'routine' | 'ingredients'
                            )
                          }
                          className="rounded-full glass-panel px-3 py-1.5 text-xs font-semibold focus:outline-none"
                        >
                          <option value="skincare">
                            {language === 'fa' ? 'مراقبت پوست' : 'Skincare'}
                          </option>
                          <option value="haircare">
                            {language === 'fa' ? 'مو و کف سر' : 'Hair & Scalp'}
                          </option>
                          <option value="routine">
                            {language === 'fa' ? 'ترتیب روتین' : 'Routine'}
                          </option>
                          <option value="ingredients">
                            {language === 'fa' ? 'ترکیبات فعال' : 'Ingredients'}
                          </option>
                        </select>
                      </div>

                      <input
                        value={newTopicTitle}
                        onChange={(e) => setNewTopicTitle(e.target.value)}
                        placeholder={
                          language === 'fa'
                            ? 'عنوان کوتاه سوال شما…'
                            : 'Short title for your question…'
                        }
                        className="w-full rounded-full bg-white/75 dark:bg-black/35 border border-black/[0.06] dark:border-white/[0.1] px-4 py-2 text-sm focus:outline-none focus:border-[#E27396]/55"
                      />

                      <textarea
                        rows={3}
                        value={newTopicBody}
                        onChange={(e) => setNewTopicBody(e.target.value)}
                        placeholder={
                          language === 'fa'
                            ? 'توضیحات بیشتر، نوع پوست یا مو و محصولاتی که استفاده می‌کنید…'
                            : 'Add details about your skin/hair type or routine products…'
                        }
                        className="w-full rounded-2xl bg-white/85 border border-black/[0.06] px-4 py-2.5 text-sm focus:outline-none focus:border-[#E27396]/55"
                      />

                      {/* Tag Products Picker (up to 5 products) */}
                      <div className="rounded-2xl bg-white/80 border border-[#E27396]/20 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#B83D68]">
                            <Tag className="w-3.5 h-3.5" />
                            <span>
                              {language === 'fa'
                                ? 'تگ کردن محصولات مرتبط (اختیاری، حداکثر ۵ محصول)'
                                : 'Tag Related Products (optional, max 5)'}
                            </span>
                          </div>
                          {newTopicTaggedIds.length > 0 && (
                            <span className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                              {newTopicTaggedIds.length}/5
                            </span>
                          )}
                        </div>

                        {newTopicTaggedIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {newTopicTaggedIds.map((pid) => {
                              const prod = catalogById.get(pid);
                              if (!prod) return null;
                              return (
                                <span
                                  key={pid}
                                  className="inline-flex items-center gap-1.5 ps-1.5 pe-2 py-1 rounded-full bg-[#E27396]/14 text-[#B83D68] text-[11px] font-bold"
                                >
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.nameEn}
                                    className="w-4 h-4 rounded-full object-cover"
                                  />
                                  <span className="max-w-[140px] truncate">
                                    {language === 'fa' ? prod.nameFa : prod.nameEn}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNewTopicTaggedIds((prev) => prev.filter((id) => id !== pid))
                                    }
                                    aria-label={language === 'fa' ? 'حذف محصول' : 'Remove tagged product'}
                                    className="hover:text-rose-600 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        )}

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                          <input
                            value={topicProductQuery}
                            onChange={(e) => setTopicProductQuery(e.target.value)}
                            placeholder={
                              language === 'fa'
                                ? 'جستجوی نام محصول یا برند برای تگ کردن…'
                                : 'Search product or brand to tag…'
                            }
                            className="w-full rounded-full glass-sub ps-8 pe-3 py-1.5 text-xs focus:outline-none"
                          />
                        </div>

                        {filteredTopicPickerProducts.length > 0 && (
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {filteredTopicPickerProducts.map((prod) => {
                              const selected = newTopicTaggedIds.includes(prod.id);
                              return (
                                <button
                                  key={prod.id}
                                  type="button"
                                  onClick={() =>
                                    setNewTopicTaggedIds((prev) => {
                                      if (prev.includes(prod.id)) {
                                        return prev.filter((id) => id !== prod.id);
                                      }
                                      if (prev.length >= 5) {
                                        showToast(
                                          language === 'fa'
                                            ? 'حداکثر ۵ محصول می‌توانید تگ کنید'
                                            : 'You can tag up to 5 products'
                                        );
                                        return prev;
                                      }
                                      return [...prev, prod.id];
                                    })
                                  }
                                  className={`shrink-0 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-2xl border text-[11px] font-semibold cursor-pointer transition-all ${
                                    selected
                                      ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white border-transparent shadow-sm'
                                      : 'glass-sub border-[var(--border-hairline)] hover:border-[#E27396]/45'
                                  }`}
                                >
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.nameEn}
                                    className="w-6 h-6 rounded-lg object-cover shrink-0 bg-white"
                                  />
                                  <span className="max-w-[130px] truncate">
                                    {language === 'fa' ? prod.nameFa : prod.nameEn}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNewTopicOpen(false)}
                          className="min-h-[36px] px-4 rounded-full glass-panel text-xs font-semibold cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                        <button
                          type="submit"
                          disabled={
                            createTopicMutation.isPending ||
                            newTopicTitle.trim().length < 3 ||
                            newTopicBody.trim().length < 6
                          }
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-5 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold shadow-sm disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {createTopicMutation.isPending
                              ? t.common.loading
                              : language === 'fa'
                              ? 'انتشار تاپیک'
                              : 'Publish Topic'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Topics Feed */}
                {topicsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-32 rounded-3xl glass-panel animate-pulse" />
                    ))}
                  </div>
                ) : topicsList.length === 0 ? (
                  <div className="rounded-3xl glass-panel p-8 text-center space-y-2">
                    <MessagesSquare className="w-8 h-8 mx-auto text-[#C8537A] dark:text-[#F2A0BA] opacity-75" />
                    <p className="text-sm font-bold">
                      {topicFilter === 'mine'
                        ? language === 'fa'
                          ? 'شما هنوز تاپیکی ایجاد نکرده‌اید'
                          : 'You have not posted any topics yet'
                        : language === 'fa'
                        ? 'تاپیکی با این فیلتر پیدا نشد'
                        : 'No topics match this filter'}
                    </p>
                    {topicFilter === 'mine' && (
                      <button
                        type="button"
                        onClick={() => setNewTopicOpen(true)}
                        className="mt-1 min-h-[36px] px-4 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white text-xs font-bold cursor-pointer"
                      >
                        {language === 'fa' ? 'اولین سوال خود را بپرسید' : 'Ask your first question'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {topicsList.map((topic) => {
                      const isExpanded = expandedTopicIds[topic.id] ?? true;
                      const canDeleteTopic = topic.isMine || dbUser?.role === 'admin';
                      const categoryLabel =
                        topic.category === 'haircare'
                          ? language === 'fa'
                            ? 'مو و کف سر'
                            : 'Hair & Scalp'
                          : topic.category === 'routine'
                          ? language === 'fa'
                            ? 'روتین'
                            : 'Routine'
                          : topic.category === 'ingredients'
                          ? language === 'fa'
                            ? 'ترکیبات'
                            : 'Ingredients'
                          : language === 'fa'
                          ? 'مراقبت پوست'
                          : 'Skincare';
                      const draft = replyDrafts[topic.id] || '';

                      return (
                        <div
                          key={topic.id}
                          className="rounded-3xl glass-panel p-5 space-y-3 transition-all"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                avatarUrl={topic.authorAvatarUrl}
                                settings={topic.authorAvatarSettings}
                                alt={topic.authorName}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-extrabold truncate">
                                    {topic.authorName}
                                  </span>
                                  {topic.isMine && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E27396]/18 text-[#C8537A] dark:text-[#F2A0BA]">
                                      {language === 'fa' ? 'تاپیک من' : 'Mine'}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full glass-sub text-[var(--text-muted)]">
                                    {categoryLabel}
                                  </span>
                                  {topic.skinTypeTag && (
                                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                                      · {topic.skinTypeTag}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-[var(--text-muted)]">
                                  {formatDateLocalized(topic.createdAt, language)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {canDeleteTopic && (
                                <button
                                  type="button"
                                  onClick={() => deleteTopicMutation.mutate(topic.id)}
                                  aria-label={language === 'fa' ? 'حذف تاپیک' : 'Delete topic'}
                                  className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-full cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTopicIds((prev) => ({
                                    ...prev,
                                    [topic.id]: !isExpanded,
                                  }))
                                }
                                className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-full glass-sub text-[11px] font-bold text-[#C8537A] dark:text-[#F2A0BA] cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span className="tabular-nums">{topic.replyCount}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <h3 className="text-sm sm:text-base font-extrabold leading-snug">
                              {topic.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                              {topic.body}
                            </p>
                          </div>

                          {/* Tagged Products Strip on Topic */}
                          {topic.taggedProducts && topic.taggedProducts.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-0.5">
                              {topic.taggedProducts.map((prod) => {
                                const pricing = applyProductDiscount(
                                  prod.priceUsd,
                                  prod.priceIrr,
                                  prod.discountPercent
                                );
                                return (
                                  <button
                                    key={prod.id}
                                    type="button"
                                    onClick={() => openProductModal(prod.id)}
                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-[#FFF6FA] border border-[#E27396]/25 hover:border-[#E27396]/60 transition-all cursor-pointer text-start"
                                  >
                                    <img
                                      src={prod.imageUrl}
                                      alt={prod.nameEn}
                                      className="w-7 h-7 rounded-xl object-cover shrink-0 bg-white"
                                    />
                                    <div className="min-w-0 text-start">
                                      <p className="text-[11px] font-extrabold text-[#1A0F15] max-w-[160px] truncate">
                                        {language === 'fa' ? prod.nameFa : prod.nameEn}
                                      </p>
                                      <p className="text-[10px] font-bold text-[#B83D68] tabular-nums">
                                        {prod.brand} ·{' '}
                                        {formatMoney(0, pricing.finalIrr, currency, language)}
                                      </p>
                                    </div>
                                    <ShoppingBag className="w-3.5 h-3.5 text-[#C8537A] shrink-0" />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Like / Dislike & Interaction Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={voteTopicMutation.isPending}
                                onClick={() =>
                                  voteTopicMutation.mutate({ topicId: topic.id, vote: 1 })
                                }
                                aria-label={language === 'fa' ? 'لایک' : 'Like'}
                                className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                  topic.userVote === 1
                                    ? 'bg-emerald-500/18 text-emerald-700 border border-emerald-400/40'
                                    : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span className="tabular-nums">{topic.likeCount}</span>
                              </button>

                              <button
                                type="button"
                                disabled={voteTopicMutation.isPending}
                                onClick={() =>
                                  voteTopicMutation.mutate({ topicId: topic.id, vote: -1 })
                                }
                                aria-label={language === 'fa' ? 'دیسلایک' : 'Dislike'}
                                className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                  topic.userVote === -1
                                    ? 'bg-rose-500/18 text-rose-700 border border-rose-400/40'
                                    : 'glass-sub text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                                <span className="tabular-nums">{topic.dislikeCount}</span>
                              </button>
                            </div>

                            {topic.interactionScore > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C8537A] tabular-nums">
                                <Flame className="w-3.5 h-3.5" />
                                {language === 'fa'
                                  ? `${topic.interactionScore} تعامل`
                                  : `${topic.interactionScore} interactions`}
                              </span>
                            )}
                          </div>

                          {/* Replies & Discussion Thread */}
                          {isExpanded && (
                            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                              {topic.replies.length > 0 && (
                                <div className="space-y-2">
                                  {topic.replies.map((reply) => {
                                    const canDeleteReply =
                                      reply.isMine || dbUser?.role === 'admin';
                                    return (
                                      <div
                                        key={reply.id}
                                        className="rounded-2xl glass-sub px-3.5 py-2.5 space-y-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                          <div className="flex items-center gap-1.5">
                                            <UserAvatar
                                              avatarUrl={reply.authorAvatarUrl}
                                              settings={reply.authorAvatarSettings}
                                              alt={reply.authorName}
                                              size="xs"
                                            />
                                            <span className="font-extrabold text-[var(--text-primary)]">
                                              {reply.authorName}
                                            </span>
                                            <span className="text-[var(--text-muted)]">
                                              · {formatDateLocalized(reply.createdAt, language)}
                                            </span>
                                          </div>
                                          {canDeleteReply && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                deleteReplyMutation.mutate({
                                                  topicId: topic.id,
                                                  replyId: reply.id,
                                                })
                                              }
                                              aria-label={language === 'fa' ? 'حذف پاسخ' : 'Delete reply'}
                                              className="text-rose-500 hover:opacity-80 cursor-pointer"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                                          {reply.body}
                                        </p>
                                        {reply.taggedProducts && reply.taggedProducts.length > 0 && (
                                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                                            {reply.taggedProducts.map((prod) => (
                                              <button
                                                key={prod.id}
                                                type="button"
                                                onClick={() => openProductModal(prod.id)}
                                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#FFF6FA] border border-[#E27396]/25 text-[10px] font-bold text-[#B83D68] hover:border-[#E27396]/55 cursor-pointer"
                                              >
                                                <img
                                                  src={prod.imageUrl}
                                                  alt={prod.nameEn}
                                                  className="w-4 h-4 rounded-full object-cover bg-white"
                                                />
                                                <span className="max-w-[130px] truncate">
                                                  {language === 'fa' ? prod.nameFa : prod.nameEn}
                                                </span>
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {(replyTaggedIds[topic.id] || []).length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {(replyTaggedIds[topic.id] || []).map((pid) => {
                                    const prod = catalogById.get(pid);
                                    if (!prod) return null;
                                    return (
                                      <span
                                        key={pid}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E27396]/14 text-[#B83D68] text-[10px] font-bold"
                                      >
                                        <span className="max-w-[120px] truncate">
                                          {language === 'fa' ? prod.nameFa : prod.nameEn}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReplyTaggedIds((prev) => ({
                                              ...prev,
                                              [topic.id]: (prev[topic.id] || []).filter((id) => id !== pid),
                                            }))
                                          }
                                          className="cursor-pointer hover:text-rose-600"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              {replyTagPickerTopicId === topic.id && (
                                <div className="rounded-2xl bg-white/85 border border-[#E27396]/25 p-2.5 space-y-2">
                                  <input
                                    value={replyProductQuery}
                                    onChange={(e) => setReplyProductQuery(e.target.value)}
                                    placeholder={
                                      language === 'fa'
                                        ? 'جستجوی محصول برای تگ در پاسخ…'
                                        : 'Search product to tag in reply…'
                                    }
                                    className="w-full rounded-full glass-sub px-3 py-1 text-[11px] focus:outline-none"
                                  />
                                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                                    {filteredReplyPickerProducts.map((prod) => {
                                      const currentList = replyTaggedIds[topic.id] || [];
                                      const selected = currentList.includes(prod.id);
                                      return (
                                        <button
                                          key={prod.id}
                                          type="button"
                                          onClick={() => {
                                            setReplyTaggedIds((prev) => {
                                              const list = prev[topic.id] || [];
                                              if (list.includes(prod.id)) {
                                                return {
                                                  ...prev,
                                                  [topic.id]: list.filter((id) => id !== prod.id),
                                                };
                                              }
                                              if (list.length >= 5) return prev;
                                              return { ...prev, [topic.id]: [...list, prod.id] };
                                            });
                                          }}
                                          className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                            selected
                                              ? 'bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white'
                                              : 'glass-sub text-[var(--text-primary)]'
                                          }`}
                                        >
                                          <img
                                            src={prod.imageUrl}
                                            alt={prod.nameEn}
                                            className="w-4 h-4 rounded-full object-cover bg-white"
                                          />
                                          <span className="max-w-[110px] truncate">
                                            {language === 'fa' ? prod.nameFa : prod.nameEn}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (draft.trim().length < 2 || createReplyMutation.isPending) return;
                                  createReplyMutation.mutate({
                                    topicId: topic.id,
                                    body: draft,
                                    taggedProductIds: replyTaggedIds[topic.id] || [],
                                  });
                                }}
                                className="flex items-center gap-2 pt-1"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplyTagPickerTopicId((prev) =>
                                      prev === topic.id ? null : topic.id
                                    )
                                  }
                                  title={language === 'fa' ? 'تگ کردن محصول' : 'Tag product'}
                                  aria-label={language === 'fa' ? 'تگ کردن محصول' : 'Tag product'}
                                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                                    replyTagPickerTopicId === topic.id ||
                                    (replyTaggedIds[topic.id] || []).length > 0
                                      ? 'bg-[#E27396]/18 text-[#B83D68]'
                                      : 'glass-sub text-[var(--text-muted)]'
                                  }`}
                                >
                                  <Tag className="w-3.5 h-3.5" />
                                </button>
                                <input
                                  value={draft}
                                  onChange={(e) =>
                                    setReplyDrafts((prev) => ({
                                      ...prev,
                                      [topic.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    language === 'fa'
                                      ? 'پاسخ یا تجربه خود را بنویسید…'
                                      : 'Write a helpful reply or share your experience…'
                                  }
                                  className="flex-1 rounded-full glass-sub px-4 py-2 text-xs sm:text-sm focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={createReplyMutation.isPending || draft.trim().length < 2}
                                  aria-label={t.aiSkin.send}
                                  className="w-9 h-9 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white flex items-center justify-center shrink-0 shadow-sm disabled:opacity-40 cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: ASSESSMENT HISTORY */}
            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold">{t.aiSkin.tabHistory}</h2>
                  {historyRows.length > 0 && (
                    <button
                      onClick={() => deleteHistoryMutation.mutate()}
                      className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t.profile.deleteAssessments}
                    </button>
                  )}
                </div>
                {historyRows.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)] py-8">
                    {language === 'fa' ? 'هنوز ارزیابی ثبت نشده است.' : 'No assessments recorded yet.'}
                  </p>
                ) : (
                  historyRows.map((row) => (
                    <div key={row.id} className="rounded-3xl glass-panel p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>{formatDateLocalized(row.createdAt, language)}</span>
                        <span>{row.hasImages ? (language === 'fa' ? 'همراه با اسکن تصویر' : 'With visual cues') : (language === 'fa' ? 'فقط پرسشنامه' : 'Questionnaire only')}</span>
                      </div>
                      <p className="text-sm leading-relaxed">
                        {language === 'fa' ? row.aiSummaryFa : row.aiSummaryEn}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {language === 'fa' ? row.limitationsFa : row.limitationsEn}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {isAuthenticated && (
        <SkinTrackingCaptureModal
          open={trackingCaptureOpen}
          onClose={() => setTrackingCaptureOpen(false)}
          source="chat"
          hasBaseline={Boolean(skinTrackingStatus?.hasBaseline)}
          privacyConsentAccepted={Boolean(skinTrackingStatus?.privacyConsentAccepted)}
          isEarlyCheckIn={Boolean(skinTrackingStatus?.schedule?.isEarlyCheckIn)}
          daysUntilNext={skinTrackingStatus?.schedule?.daysUntilNext ?? 7}
        />
      )}
    </motion.div>
  );
};
