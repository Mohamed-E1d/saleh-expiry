'use client';

import { useEffect, useState } from 'react';
import { BellOff, BellRing, ExternalLink, Mail, MessageCircle, Send } from 'lucide-react';
import { api, type SendResult, type Settings } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { daysLeftLabel, fmtDate, fmtDateTime, fmtNum } from '@/lib/format';
import { useCurrentUser } from '@/components/AuthGuard';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  FormError,
  Num,
  PageHeader,
  ProductThumb,
  Skeleton,
  SuccessNote,
  Toggle,
  btnLime,
  btnPrimary,
  btnSmall,
  btnSmallPlain,
  inputCls,
} from '@/components/ui';

const ALERT_DAYS = [
  { days: 14, title: 'قبل الانتهاء بـ14 يوم', sub: 'تنبيه بدري جداً للتخطيط والطلبات' },
  { days: 7, title: 'قبل الانتهاء بـ7 أيام', sub: 'تنبيه بدري للتخطيط' },
  { days: 3, title: 'قبل الانتهاء بـ3 أيام', sub: 'وقت العروض' },
  { days: 1, title: 'قبل الانتهاء بيوم', sub: 'آخر فرصة للتصريف' },
  { days: 0, title: 'يوم الانتهاء نفسه', sub: 'تتشال من الرف وتتسجّل' },
];

function levelMeta(level: string, daysLeft: number) {
  if (level === 'expired' || daysLeft < 0)
    return { label: 'منتهي', chip: 'bg-red-100 text-red-700', border: 'border-red-600' };
  if (level === 'urgent' || level === 'critical' || daysLeft <= 1)
    return { label: 'عاجل', chip: 'bg-red-100 text-red-700', border: 'border-red-600' };
  if (level === 'soon' || daysLeft <= 3)
    return { label: 'قريب', chip: 'bg-amber-100 text-amber-800', border: 'border-amber-500' };
  return { label: 'تنبيه', chip: 'bg-brand-soft text-lime-800', border: 'border-brand' };
}

const SEND_STATUS_LABEL: Record<string, string> = {
  sent: 'اتبعت فعلياً',
  queued_no_provider: 'في الانتظار — خدمة الإرسال مش مفعّلة، فما اتبعتش فعلياً',
  failed: 'فشل الإرسال',
  no_alerts: 'مفيش تنبيهات تستاهل الإرسال دلوقتي',
  channel_off: 'القناة مقفولة من الإعدادات',
};

function describeSend(res: SendResult, fallback: string): { ok: boolean; text: string } {
  const label = SEND_STATUS_LABEL[res.status] ?? res.status;
  const parts = [res.message || fallback, label ? `(${label})` : ''];
  if (res.alertCount !== undefined) parts.push(`عدد التنبيهات: ${fmtNum(res.alertCount)}`);
  if (res.deduped) parts.push('اتمنع تكرار نفس الملخص (deduped)');
  return { ok: res.status === 'sent', text: parts.filter(Boolean).join(' — ') };
}

const DELIVERY_STATUS_LABEL: Record<string, string> = {
  sent: 'اتبعت',
  queued_no_provider: 'في الانتظار (خدمة الإرسال مش مفعّلة)',
  failed: 'فشل',
  queued: 'في الانتظار',
  pending: 'في الانتظار',
};

export default function AlertsPage() {
  const user = useCurrentUser();
  const alertsState = useApi((signal) => api.alerts(signal), []);
  const settingsState = useApi((signal) => api.settings(signal), []);
  const deliveriesState = useApi((signal) => api.deliveries(signal), []);
  const dashboardState = useApi((signal) => api.dashboard(signal), []);

  const [draft, setDraft] = useState<Settings | null>(null);
  const [chatId, setChatId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [mutingId, setMutingId] = useState<string | null>(null);
  const [muteError, setMuteError] = useState<string | null>(null);

  useEffect(() => {
    if (settingsState.data && draft === null) {
      setDraft(settingsState.data);
      setChatId(settingsState.data.telegramChatId ?? '');
    }
  }, [settingsState.data, draft]);

  async function saveSettings() {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const saved = await api.saveSettings({
        alertDays: draft.alertDays,
        channels: draft.channels,
        ...(chatId.trim() ? { telegramChatId: chatId.trim() } : {}),
      });
      // رد الحفظ ممكن ما يرجّعش حالة التفعيل — بنحتفظ بيها من آخر جلب
      setDraft({
        ...draft,
        ...saved,
        emailConfigured: saved.emailConfigured ?? draft.emailConfigured,
        telegramConfigured: saved.telegramConfigured ?? draft.telegramConfigured,
        telegramBotUsername: saved.telegramBotUsername ?? draft.telegramBotUsername,
        telegramConnectUrl: saved.telegramConnectUrl ?? draft.telegramConnectUrl,
      });
      setChatId(saved.telegramChatId ?? chatId);
      settingsState.reload();
      setSaveSuccess('اتحفظت إعدادات التنبيهات');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(
    key: string,
    fn: () => Promise<SendResult>,
    fallback: string,
  ) {
    setBusyAction(key);
    setActionResult(null);
    try {
      const res = await fn();
      setActionResult(describeSend(res, fallback));
      deliveriesState.reload();
    } catch (err) {
      setActionResult({
        ok: false,
        text: err instanceof Error ? err.message : 'حصل خطأ — حاول تاني',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function toggleMute(batchId: string, muted: boolean) {
    setMutingId(batchId);
    setMuteError(null);
    try {
      await api.muteBatchAlerts(batchId, muted);
      alertsState.reload();
      dashboardState.reload();
    } catch (err) {
      setMuteError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setMutingId(null);
    }
  }

  const alerts = alertsState.data ?? [];
  // نفس مصدر البادج والداشبورد
  const alertCount = dashboardState.data?.kpis.alerts ?? alerts.length;
  const deliveries = deliveriesState.data ?? [];
  const telegramLinked = Boolean(draft?.telegramChatId || chatId.trim());

  return (
    <div className="min-w-0 overflow-x-clip">
      <PageHeader
        title="التنبيهات"
        sub="ملخص يومي مجدول + إرسال فوري للتجربة من هنا. الإرسال الفعلي محتاج تفعيل خدمة الإيميل أو ربط تيليجرام — الحالة باينة تحت بصراحة"
        action={
          alertCount > 0 ? (
            <Chip className="bg-red-100 text-red-700">
              <Num>{fmtNum(alertCount)}</Num> تنبيه
            </Chip>
          ) : undefined
        }
      />

      {actionResult ? (
        <div
          role="status"
          className={`mb-4 rounded-[13px] px-4 py-3 text-sm font-bold leading-7 ${
            actionResult.ok
              ? 'border border-lime-200 bg-brand-soft text-lime-800'
              : 'border border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {actionResult.text}
        </div>
      ) : null}
      {muteError ? (
        <div className="mb-4">
          <FormError message={muteError} />
        </div>
      ) : null}

      <section className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {alertsState.loading && !alertsState.data ? (
            <div className="flex flex-col gap-3" role="status" aria-label="جاري التحميل">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : alertsState.error && !alertsState.data ? (
            <ErrorState message={alertsState.error} onRetry={alertsState.reload} />
          ) : alerts.length === 0 ? (
            <EmptyState
              title="مفيش تنبيهات دلوقتي"
              sub="كل الدفعات في أمان — أول ما دفعة تقرّب تنتهي هيظهر تنبيهها هنا، ويتبعت في الملخص اليومي على القنوات المفعّلة والمربوطة."
            />
          ) : (
            alerts.map((alert) => {
              const meta = levelMeta(alert.level, alert.daysLeft);
              return (
                <article
                  key={alert.id}
                  className={`mb-3 flex gap-3 rounded-[16px] border-r-[6px] bg-white px-4 py-4 sm:px-5 ${meta.border}`}
                >
                  <ProductThumb name={alert.productName} imageUrl={alert.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold">
                      {alert.productName}
                      <span className="mr-2 text-[13px] font-bold text-gray-400">
                        دفعة <Num>{alert.batchCode}</Num>
                      </span>
                    </h4>
                    <p className="mt-1 break-words text-sm leading-7 text-gray-500">{alert.message}</p>
                    <p className="mt-1 text-[13px] text-gray-400">
                      متبقي <Num>{fmtNum(alert.qty)}</Num>
                      {alert.unit ? <> {alert.unit}</> : null} · ينتهي{' '}
                      <Num>{fmtDate(alert.expiryDate)}</Num>
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {alert.alertsMuted ? (
                        <>
                          <Chip className="bg-gray-100 text-gray-500">
                            <BellOff size={13} /> تنبيه الدفعة مكتوم
                          </Chip>
                          <button
                            type="button"
                            disabled={mutingId === alert.batchId}
                            onClick={() => toggleMute(alert.batchId, false)}
                            className={btnSmallPlain}
                          >
                            <BellRing size={14} /> إلغاء الكتم
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={mutingId === alert.batchId}
                          onClick={() => toggleMute(alert.batchId, true)}
                          className={btnSmallPlain}
                        >
                          <BellOff size={14} />
                          {mutingId === alert.batchId ? 'جاري الكتم…' : 'اكتم تنبيه الدفعة دي'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-none flex-col items-end gap-1.5">
                    <Chip className={meta.chip}>{meta.label}</Chip>
                    <span className="text-xs font-bold text-gray-400">
                      {daysLeftLabel(alert.daysLeft)}
                    </span>
                  </div>
                </article>
              );
            })
          )}

          <Card className="mt-4">
            <h3 className="mb-2 text-[17px] font-bold text-pine">سجل آخر الإرسالات</h3>
            {deliveriesState.loading && !deliveriesState.data ? (
              <Skeleton className="h-32" />
            ) : deliveriesState.error && !deliveriesState.data ? (
              <ErrorState message={deliveriesState.error} onRetry={deliveriesState.reload} />
            ) : deliveries.length === 0 ? (
              <p className="py-4 text-sm leading-7 text-gray-500">
                لسه مفيش أي إرسال متسجّل — جرّب «ابعت تجربة» أو «ابعت الملخص دلوقتي» وهيظهر هنا
                حصل إيه بالظبط.
              </p>
            ) : (
              <div>
                {deliveries.slice(0, 15).map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 last:border-none"
                  >
                    <div className="min-w-0">
                      <h4 className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
                        {d.channel === 'telegram' ? (
                          <>
                            <Send size={15} className="text-sky-600" /> تيليجرام
                          </>
                        ) : (
                          <>
                            <Mail size={15} className="text-brand-dark" /> إيميل
                          </>
                        )}
                        <Chip
                          className={
                            d.status === 'sent'
                              ? 'bg-green-100 text-green-800'
                              : d.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {DELIVERY_STATUS_LABEL[d.status] ?? d.status}
                        </Chip>
                      </h4>
                      <p className="mt-0.5 break-words text-[13px] leading-6 text-gray-400">
                        {d.to ? (
                          <span className="num" dir="ltr">
                            {d.to}
                          </span>
                        ) : null}
                        {d.alertCount !== undefined ? (
                          <> · <Num>{fmtNum(d.alertCount)}</Num> تنبيه</>
                        ) : null}
                        {d.error ? <> · {d.error}</> : null}
                      </p>
                    </div>
                    <span className="flex-none text-[13px] font-bold text-gray-400">
                      <Num>{fmtDateTime(d.sentAt ?? d.createdAt)}</Num>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0">
          <Card className="mb-4">
            <h3 className="mb-2 text-[17px] font-bold text-pine">التنبيه يوصلك فين؟</h3>
            {settingsState.loading && !draft ? (
              <Skeleton className="h-40" />
            ) : settingsState.error && !draft ? (
              <ErrorState message={settingsState.error} onRetry={settingsState.reload} />
            ) : draft ? (
              <>
                {/* الإيميل */}
                <div className="border-b border-line py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="flex flex-wrap items-center gap-2 font-bold">
                        <Mail size={16} className="text-brand-dark" /> الإيميل
                        {draft.emailConfigured ? (
                          <Chip className="bg-green-100 text-green-800">خدمة الإيميل مفعّلة</Chip>
                        ) : (
                          <Chip className="bg-amber-100 text-amber-800">خدمة الإيميل مش مفعّلة</Chip>
                        )}
                      </h4>
                      <p
                        className="num mt-0.5 truncate text-[13px] text-gray-400"
                        dir="ltr"
                        style={{ textAlign: 'right' }}
                      >
                        {user?.email ?? ''}
                      </p>
                      <p className="text-[13px] leading-6 text-gray-400">
                        {draft.emailConfigured
                          ? 'ملخص يومي مجدول الصبح بكل اللي قرب ينتهي، على إيميل الحساب.'
                          : 'الملخص اليومي مجدول، بس الإرسال الفعلي واقف لحد ما خدمة الإيميل تتفعّل — أي إرسال دلوقتي هيتسجّل في الانتظار ومش هيوصل.'}
                      </p>
                    </div>
                    <Toggle
                      label="تنبيهات الإيميل"
                      checked={draft.channels.email}
                      onChange={(v) =>
                        setDraft({ ...draft, channels: { ...draft.channels, email: v } })
                      }
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        runAction('test-email', api.testEmail, 'طلب إرسال إيميل تجريبي')
                      }
                      className={btnSmallPlain}
                    >
                      <Mail size={14} />
                      {busyAction === 'test-email' ? 'جاري الإرسال…' : 'ابعت تجربة إيميل'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        runAction('send-email', api.sendAlertsEmail, 'طلب إرسال ملخص الإيميل')
                      }
                      className={btnSmall}
                    >
                      <Send size={14} />
                      {busyAction === 'send-email' ? 'جاري الإرسال…' : 'ابعت الملخص دلوقتي (إيميل)'}
                    </button>
                  </div>
                </div>

                {/* تيليجرام */}
                <div className="border-b border-line py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="flex flex-wrap items-center gap-2 font-bold">
                        <Send size={16} className="text-sky-600" /> تيليجرام
                        {telegramLinked ? (
                          <Chip className="bg-green-100 text-green-800">مربوط</Chip>
                        ) : (
                          <Chip className="bg-amber-100 text-amber-800">مش مربوط</Chip>
                        )}
                        {draft.telegramConfigured === false ? (
                          <Chip className="bg-gray-100 text-gray-500">البوت مش مفعّل</Chip>
                        ) : null}
                      </h4>
                      <p className="mt-0.5 text-[13px] leading-6 text-gray-400">
                        {telegramLinked
                          ? 'الملخص اليومي هيوصل على تيليجرام المربوط.'
                          : 'اربط تيليجرام عشان الملخص اليومي يوصلك فعلياً — من غير ربط مفيش رسالة هتوصل.'}
                        {draft.telegramBotUsername ? (
                          <>
                            {' '}
                            البوت: <Num>@{draft.telegramBotUsername}</Num>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <Toggle
                      label="تنبيهات تيليجرام"
                      checked={draft.channels.telegram}
                      onChange={(v) =>
                        setDraft({ ...draft, channels: { ...draft.channels, telegram: v } })
                      }
                    />
                  </div>

                  {draft.telegramConnectUrl ? (
                    <a
                      href={draft.telegramConnectUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`${btnPrimary} mt-3 w-full !px-4 !py-2.5 text-sm`}
                    >
                      <ExternalLink size={16} /> اربط تيليجرام بضغطة واحدة
                    </a>
                  ) : null}

                  <div className="mt-3">
                    <Field
                      label="Chat ID تيليجرام (يدوي)"
                      hint="لو ربطت من اللينك هيتعبّى لوحده — أو اكتبه يدوياً واحفظ الإعدادات"
                    >
                      <input
                        className={`${inputCls} num`}
                        value={chatId}
                        onChange={(e) => setChatId(e.target.value)}
                        inputMode="numeric"
                        placeholder="123456789"
                        dir="ltr"
                        style={{ textAlign: 'right' }}
                      />
                    </Field>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        runAction('test-telegram', api.testTelegram, 'طلب إرسال رسالة تجريبية')
                      }
                      className={btnSmallPlain}
                    >
                      <Send size={14} />
                      {busyAction === 'test-telegram' ? 'جاري الإرسال…' : 'ابعت تجربة تيليجرام'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        runAction(
                          'send-telegram',
                          api.sendAlertsTelegram,
                          'طلب إرسال ملخص تيليجرام',
                        )
                      }
                      className={btnSmall}
                    >
                      <Send size={14} />
                      {busyAction === 'send-telegram'
                        ? 'جاري الإرسال…'
                        : 'ابعت الملخص دلوقتي (تيليجرام)'}
                    </button>
                  </div>
                </div>

                {/* واتساب */}
                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <h4 className="flex items-center gap-2 font-bold">
                      <MessageCircle size={16} className="text-green-600" /> واتساب
                      <Chip className="bg-gray-100 text-gray-500">قريباً</Chip>
                    </h4>
                    <p className="mt-0.5 text-[13px] text-gray-400">
                      بعد إعداد حساب الأعمال الرسمي — مش شغّال دلوقتي
                    </p>
                  </div>
                  <Toggle label="تنبيهات واتساب — قريباً" checked={false} disabled />
                </div>
                <p className="mt-2 text-[13px] leading-6 text-gray-400">
                  أي تعديل في القنوات أو Chat ID لازم يتحفظ قبل التجربة أو الإرسال عشان يشتغل.
                </p>
                <button
                  type="button"
                  onClick={saveSettings}
                  disabled={saving}
                  className={`${btnLime} mt-3 w-full`}
                >
                  {saving ? 'جاري الحفظ…' : 'احفظ إعدادات التنبيهات'}
                </button>
              </>
            ) : null}
          </Card>

          <Card>
            <h3 className="mb-2 text-[17px] font-bold text-pine">نبلّغك إمتى؟</h3>
            {settingsState.loading && !draft ? (
              <Skeleton className="h-40" />
            ) : draft ? (
              <>
                {ALERT_DAYS.map(({ days, title, sub }) => (
                  <div
                    key={days}
                    className="flex items-center justify-between gap-3 border-b border-line py-3.5 last:border-none"
                  >
                    <div>
                      <h4 className="font-bold">{title}</h4>
                      <p className="mt-0.5 text-[13px] text-gray-400">{sub}</p>
                    </div>
                    <Toggle
                      label={title}
                      checked={draft.alertDays.includes(days)}
                      onChange={(v) =>
                        setDraft({
                          ...draft,
                          alertDays: v
                            ? [...draft.alertDays, days].sort((a, b) => b - a)
                            : draft.alertDays.filter((d) => d !== days),
                        })
                      }
                    />
                  </div>
                ))}
                {saveSuccess ? (
                  <div className="mt-4">
                    <SuccessNote message={saveSuccess} />
                  </div>
                ) : null}
                {saveError ? (
                  <div className="mt-4">
                    <FormError message={saveError} />
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={saveSettings}
                  disabled={saving}
                  className={`${btnLime} mt-4 w-full`}
                >
                  {saving ? 'جاري الحفظ…' : 'احفظ إعدادات التنبيهات'}
                </button>
              </>
            ) : settingsState.error ? (
              <ErrorState message={settingsState.error} onRetry={settingsState.reload} />
            ) : null}
          </Card>
        </div>
      </section>
    </div>
  );
}
