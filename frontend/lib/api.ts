// عميل الـAPI — كل الطلبات بتعدي على /api (rewrites في next.config بتوصلها للباك)
// رسالة الخطأ اللي جاية من الباك بتتعرض زي ما هي من غير تعديل.

export type BatchStatus = 'expired' | 'critical' | 'soon' | 'ok';

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  packUnit?: string | null;
  unitsPerPack?: number | null;
  barcode?: string | null;
  packBarcode?: string | null;
  imageUrl?: string | null;
  batchCount?: number;
  totalQty?: number;
  nearestExpiry?: string | null;
  hasBatches?: boolean;
}

export interface Batch {
  id: string;
  productId: string;
  productName: string;
  category: string;
  unit: string;
  packUnit?: string | null;
  unitsPerPack?: number | null;
  barcode?: string | null;
  packBarcode?: string | null;
  imageUrl?: string | null;
  batchCode?: string | null;
  qty: number;
  initialQty: number;
  enteredQty?: number | null;
  enteredUnit?: 'base' | 'pack' | null;
  unitsPerPackSnapshot?: number | null;
  expiryDate: string;
  productionDate?: string | null;
  receivedDate?: string | null;
  supplierName?: string | null;
  courierName?: string | null;
  purchasePrice: number;
  salePrice: number;
  location: string;
  status: BatchStatus;
  daysLeft: number;
  atRiskValue: number;
  discountSuggestion?: number | null;
  offerDiscount?: number | null;
  alertsMuted?: boolean;
}

export interface MoneySummary {
  month?: string;
  salesValue: number;
  wasteValue: number;
  returnValue: number;
  adjustmentValue: number;
  inboundValue: number;
  atRiskValue: number;
  lossValue: number;
}

export interface DashboardData {
  money?: MoneySummary;
  kpis: {
    products: number;
    batches: number;
    expiring7: number;
    expired: number;
    atRiskValue: number;
    alerts?: number;
    expiringSoon?: number;
    alertThreshold?: number;
  };
  chart14: { date: string; count: number }[];
  urgent: Batch[];
}

export interface AlertItem {
  id: string;
  batchId: string;
  productName: string;
  batchCode?: string | null;
  level: string;
  daysLeft: number;
  qty: number;
  expiryDate: string;
  message: string;
  alertsMuted?: boolean;
  imageUrl?: string | null;
  unit?: string;
}

export interface CategoryReport {
  category: string;
  batches: number;
  qty: number;
  atRiskValue: number;
}

export interface StatusReport {
  status: string;
  batches: number;
  qty?: number;
  atRiskValue?: number;
}

export type MovementType = 'inbound' | 'sale' | 'waste' | 'adjustment' | 'return';

export interface Movement {
  id?: string;
  type: MovementType | string;
  qty: number;
  note?: string | null;
  reason?: string | null;
  value?: number | null;
  productName?: string;
  batchCode?: string;
  unit?: string;
  createdAt?: string;
}

export interface ReportsData {
  byCategory: CategoryReport[];
  byStatus: StatusReport[] | Record<string, number | Partial<StatusReport>>;
  expiryNext30: number | { date: string; count: number }[] | Batch[];
  atRiskValue: number;
  topAtRisk: Batch[];
  movements: Movement[] | Record<string, number>;
  money?: MoneySummary;
  movementsCount?: number;
  recentMovements?: Movement[];
}

export interface Settings {
  alertDays: number[];
  channels: { telegram: boolean; email: boolean; whatsapp: boolean; push: boolean };
  telegramChatId?: string | null;
  emailConfigured?: boolean;
  telegramConfigured?: boolean;
  telegramBotUsername?: string | null;
  telegramConnectUrl?: string | null;
  pushConfigured?: boolean;
  vapidPublicKey?: string | null;
  pushDevices?: number;
}

export interface SettingsPayload {
  alertDays: number[];
  channels: { telegram: boolean; email: boolean; whatsapp: boolean; push: boolean };
  telegramChatId?: string;
}

export interface SendResult {
  status: string;
  alertCount?: number;
  deduped?: boolean;
  message?: string;
  sent?: boolean;
  [key: string]: unknown;
}

export interface Delivery {
  id: string;
  channel: 'email' | 'telegram' | 'push' | string;
  to?: string | null;
  subject?: string | null;
  alertCount?: number;
  status: string;
  error?: string | null;
  sentAt?: string | null;
  createdAt?: string;
}

export interface SellAllocation {
  batchId: string;
  batchCode?: string | null;
  expiryDate: string;
  qty: number;
  remainingQty: number;
}

export interface SellResult {
  allocations: SellAllocation[];
  totalQty: number;
}

export class ApiError extends Error {}

export type StoreType = 'shop' | 'hyper' | 'warehouse';

export interface User {
  id: string;
  storeName: string;
  storeType: StoreType;
  ownerName?: string | null;
  phone?: string | null;
  email: string;
}

function extractMessage(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    if (typeof b.message === 'string' && b.message) return b.message;
    if (Array.isArray(b.message) && b.message.length) return b.message.join('، ');
    if (typeof b.error === 'string' && b.error) return b.error;
    if (Array.isArray(b.errors) && b.errors.length) {
      return b.errors
        .map((e) =>
          typeof e === 'string'
            ? e
            : e && typeof e === 'object' && 'message' in e
              ? String((e as { message: unknown }).message)
              : String(e),
        )
        .join('، ');
    }
  }
  if (typeof body === 'string' && body.trim()) return body;
  return `حصل خطأ (${status}) — حاول تاني`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('مش قادر أوصل للسيرفر — اتأكد من الاتصال وحاول تاني');
  }
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) throw new ApiError(extractMessage(body, res.status));
  // أي تعديل ناجح يحدّث بادج التنبيهات فورًا من غير ريفريش.
  if (init?.method && init.method !== 'GET' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('saleh:data-changed'));
  }
  return body as T;
}

function asList<T>(body: unknown): T[] {
  if (Array.isArray(body)) return body as T[];
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    for (const key of ['data', 'items', 'results']) {
      if (Array.isArray(b[key])) return b[key] as T[];
    }
  }
  return [];
}

function asObject<T>(body: unknown): T {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const b = body as Record<string, unknown>;
    if (b.data && typeof b.data === 'object' && !Array.isArray(b.data)) return b.data as T;
  }
  return body as T;
}

function qs(params: object): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params as Record<string, string | undefined>)) {
    if (v !== undefined && v !== '') sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

const enc = encodeURIComponent;

export interface MovementFilters {
  type?: string;
  q?: string;
  from?: string;
  to?: string;
}

export const api = {
  register: (payload: {
    storeName: string;
    storeType: StoreType;
    ownerName?: string;
    phone?: string;
    email: string;
    password: string;
  }) => request('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { email: string; password: string }) =>
    request('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  me: async (signal?: AbortSignal): Promise<User> => {
    const body = asObject<{ user?: User } & Partial<User>>(
      await request('/api/v1/auth/me', { signal }),
    );
    return (body.user ?? body) as User;
  },

  logout: () => request('/api/v1/auth/logout', { method: 'POST' }),

  updateAccount: async (payload: {
    storeName: string;
    storeType: StoreType;
    ownerName?: string;
    phone?: string;
  }): Promise<User> => {
    const body = asObject<{ user?: User } & Partial<User>>(
      await request('/api/v1/auth/account', { method: 'PATCH', body: JSON.stringify(payload) }),
    );
    return (body.user ?? body) as User;
  },

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request('/api/v1/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),

  forgotPassword: async (email: string) =>
    asObject<{ ok: boolean; message?: string; emailConfigured?: boolean }>(
      await request('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    ),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    request('/api/v1/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),

  dashboard: async (signal?: AbortSignal) =>
    asObject<DashboardData>(await request('/api/v1/dashboard', { signal })),

  products: async (params: { q?: string; category?: string } = {}, signal?: AbortSignal) =>
    asList<Product>(await request(`/api/v1/products${qs(params)}`, { signal })),

  createProduct: async (payload: {
    name: string;
    category: string;
    unit: string;
    barcode?: string;
    packUnit?: string;
    unitsPerPack?: number;
    packBarcode?: string;
    imageUrl?: string;
  }) =>
    asObject<Product>(
      await request('/api/v1/products', { method: 'POST', body: JSON.stringify(payload) }),
    ),

  updateProduct: async (
    id: string,
    payload: {
      name: string;
      category: string;
      unit: string;
      barcode?: string | null;
      packUnit?: string | null;
      unitsPerPack?: number | null;
      packBarcode?: string | null;
      imageUrl?: string | null;
    },
  ) =>
    asObject<Product>(
      await request(`/api/v1/products/${enc(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    ),

  deleteProduct: (id: string) => request(`/api/v1/products/${enc(id)}`, { method: 'DELETE' }),

  sellProduct: async (id: string, payload: { qty: number; note?: string; qtyUnit?: 'base' | 'pack' }) =>
    asObject<SellResult>(
      await request(`/api/v1/products/${enc(id)}/sell`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  batches: async (params: { status?: string; q?: string } = {}, signal?: AbortSignal) =>
    asList<Batch>(await request(`/api/v1/batches${qs(params)}`, { signal })),

  createBatch: (payload: {
    productId: string;
    batchCode?: string;
    qty: number;
    expiryDate: string;
    productionDate?: string;
    receivedDate?: string;
    supplierName?: string;
    courierName?: string;
    purchasePrice: number;
    salePrice: number;
    location: string;
    qtyUnit?: 'base' | 'pack';
    priceUnit?: 'base' | 'pack';
    unitsPerPack?: number;
  }) => request<Batch>('/api/v1/batches', { method: 'POST', body: JSON.stringify(payload) }),

  updateBatch: (
    id: string,
    payload: {
      batchCode?: string;
      qty: number;
      expiryDate: string;
      productionDate?: string | null;
      receivedDate?: string | null;
      supplierName?: string;
      courierName?: string;
      purchasePrice: number;
      salePrice: number;
      location: string;
    },
  ) =>
    request<Batch>(`/api/v1/batches/${enc(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  movement: (
    batchId: string,
    payload: {
      type: 'sale' | 'waste' | 'adjustment' | 'return';
      qty: number;
      note?: string;
      reason?: string;
      qtyUnit?: 'base' | 'pack';
    },
  ) =>
    request(`/api/v1/batches/${enc(batchId)}/movements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  offer: (batchId: string, discountPercent: number) =>
    request(`/api/v1/batches/${enc(batchId)}/offer`, {
      method: 'POST',
      body: JSON.stringify({ discountPercent }),
    }),

  // إلغاء العرض الشغّال — العقد ما حدّدش endpoint صريح، فبنستخدم DELETE على نفس مورد العرض
  cancelOffer: (batchId: string) =>
    request(`/api/v1/batches/${enc(batchId)}/offer`, { method: 'DELETE' }),

  deleteBatch: (batchId: string) =>
    request(`/api/v1/batches/${enc(batchId)}`, { method: 'DELETE' }),

  muteBatchAlerts: (batchId: string, muted: boolean) =>
    request(`/api/v1/batches/${enc(batchId)}/alerts`, {
      method: 'PATCH',
      body: JSON.stringify({ muted }),
    }),

  alerts: async (signal?: AbortSignal) =>
    asList<AlertItem>(await request('/api/v1/alerts', { signal })),

  mutedAlerts: async (signal?: AbortSignal) =>
    asList<Batch>(await request('/api/v1/alerts/muted', { signal })),

  sendAlertsEmail: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/send-email', { method: 'POST' })),

  sendAlertsTelegram: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/send-telegram', { method: 'POST' })),

  testEmail: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/test-email', { method: 'POST' })),

  testTelegram: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/test-telegram', { method: 'POST' })),

  subscribePush: async (payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    userAgent?: string;
  }): Promise<SendResult> =>
    asObject<SendResult>(
      await request('/api/v1/alerts/push/subscribe', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  unsubscribePush: async (endpoint: string): Promise<SendResult> =>
    asObject<SendResult>(
      await request('/api/v1/alerts/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint }),
      }),
    ),

  sendAlertsPush: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/send-push', { method: 'POST' })),

  testPush: async (): Promise<SendResult> =>
    asObject<SendResult>(await request('/api/v1/alerts/test-push', { method: 'POST' })),

  deliveries: async (signal?: AbortSignal) =>
    asList<Delivery>(await request('/api/v1/alerts/deliveries', { signal })),

  movements: async (params: MovementFilters = {}, signal?: AbortSignal) =>
    asList<Movement>(await request(`/api/v1/movements${qs(params)}`, { signal })),

  movementsExportUrl: (params: MovementFilters = {}) =>
    `/api/v1/movements/export.csv${qs(params)}`,

  reports: async (params: { from?: string; to?: string } = {}, signal?: AbortSignal) =>
    asObject<ReportsData>(await request(`/api/v1/reports${qs(params)}`, { signal })),

  settings: async (signal?: AbortSignal) =>
    asObject<Settings>(await request('/api/v1/settings', { signal })),

  saveSettings: async (payload: SettingsPayload) =>
    asObject<Settings>(
      await request('/api/v1/settings', { method: 'PUT', body: JSON.stringify(payload) }),
    ),

  uploadImage: async (dataUrl: string) =>
    asObject<{ id: string; url: string }>(
      await request('/api/v1/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      }),
    ),
};
