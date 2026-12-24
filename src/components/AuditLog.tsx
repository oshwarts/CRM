import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useAllUsers, useAuditLog, type AuditFilters } from '../lib/api'
import { EmptyState, ErrorState, Spinner } from './ui'
import { classNames } from '../lib/utils'
import { useLang } from '../lib/lang'

const tableLabels = (t: TFunction): Record<string, string> => ({
  doctors: t('settings:field_table_doctors'),
  hospitals: t('settings:field_table_hospitals'),
  contacts: t('settings:field_table_contacts'),
  meetings: t('settings:field_table_meetings'),
  meeting_tasks: t('settings:field_table_meeting_tasks'),
  patient_scans: t('settings:field_table_patient_scans'),
  info_documents: t('settings:field_table_info_documents'),
  profiles: t('settings:field_table_profiles'),
  competitor_intel: t('settings:field_table_competitor_intel'),
  consumable_counts: t('settings:field_table_consumable_counts'),
  doctor_surgical_courses: t('settings:field_table_doctor_surgical_courses'),
})

const actionLabels = (t: TFunction): Record<string, { label: string; cls: string }> => ({
  insert: { label: t('settings:action_insert'), cls: 'border-green-200 bg-green-50 text-green-700' },
  update: { label: t('settings:action_update'), cls: 'border-sky-200 bg-sky-50 text-sky-700' },
  delete: { label: t('settings:action_delete'), cls: 'border-red-200 bg-red-50 text-red-600' },
})

export const fieldLabels = (t: TFunction): Record<string, string> => ({
  name: t('settings:field_name'), phone: t('settings:field_phone'), email: t('settings:field_email'), notes: t('settings:field_notes'), status: t('settings:field_status'), role: t('settings:field_role'), active: t('settings:field_active'),
  surgery_date: t('settings:field_surgery_date'), ct_date: t('settings:field_ct_date'), side: t('settings:field_side'), hospital_id: t('settings:field_hospital_id'), surgeon_id: t('settings:field_surgeon_id'),
  patient_name: t('settings:field_patient_name'), patient_phone: t('settings:field_patient_phone'), patient_id_number: t('settings:field_patient_id_number'), is_done: t('settings:field_is_done'), due_date: t('settings:field_due_date'),
  assignee_id: t('settings:field_assignee_id'), description: t('settings:field_description'), priority: t('settings:field_priority'), summary: t('settings:field_summary'), subject: t('settings:field_subject'), meeting_date: t('settings:field_meeting_date'),
  contact_cadence_days: t('settings:field_contact_cadence_days'), plan_ready: t('settings:field_plan_ready'), scanned: t('settings:field_scanned'), disk_collected: t('settings:field_disk_collected'),
  impersonating_id: t('settings:field_impersonating_id'), password_reset_link: t('settings:field_password_reset_link'), pipeline_stage: t('settings:field_pipeline_stage'), tracking_notes: t('settings:field_tracking_notes'), title: t('settings:field_title'),
})

/** admin-only: who changed what and when */
export function AuditLog() {
  const { t } = useTranslation('settings')
  const [lang] = useLang()
  const TABLE_LABELS = tableLabels(t)
  const ACTION_LABELS = actionLabels(t)
  const FIELD_LABELS = fieldLabels(t)
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const users = useAllUsers()
  const [f, setF] = useState<AuditFilters>({ userId: '', table: '', action: '', from: '', to: '', limit: 100 })
  const log = useAuditLog(f)
  const set = (p: Partial<AuditFilters>) => setF((x) => ({ ...x, ...p, limit: p.limit ?? 100 }))

  return (
    <div className="space-y-3">
      <div className="card grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-5">
        <select className="input col-span-2 sm:col-span-1" value={f.userId} onChange={(e) => set({ userId: e.target.value })} aria-label={t('user')}>
          <option value="">{t('allUsers')}</option>
          {(users.data ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name || u.email}
            </option>
          ))}
        </select>
        <select className="input" value={f.table} onChange={(e) => set({ table: e.target.value })} aria-label={t('recordType')}>
          <option value="">{t('allTypes')}</option>
          {Object.entries(TABLE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className="input" value={f.action} onChange={(e) => set({ action: e.target.value })} aria-label={t('action')}>
          <option value="">{t('allActions')}</option>
          <option value="insert">{t('action_insert')}</option>
          <option value="update">{t('action_update')}</option>
          <option value="delete">{t('action_delete')}</option>
        </select>
        <label className="block text-xs text-slate-600">{t('fromDate')}
          <input type="date" className="input mt-0.5" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label className="block text-xs text-slate-600">{t('toDate')}
          <input type="date" className="input mt-0.5" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
      </div>

      {log.isLoading ? (
        <Spinner />
      ) : log.error ? (
        <ErrorState error={log.error} />
      ) : (log.data ?? []).length === 0 ? (
        <EmptyState title={t('noLoggedActions')} hint={t('noLoggedActionsHint')} />
      ) : (
        <>
          <ul className="card divide-y divide-slate-100">
            {(log.data ?? []).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2.5 text-sm">
                <span className={classNames('chip !px-2 !py-0 text-xs', ACTION_LABELS[e.action]?.cls)}>{ACTION_LABELS[e.action]?.label ?? e.action}</span>
                <span className="font-medium text-slate-700">{TABLE_LABELS[e.table_name] ?? e.table_name}</span>
                <span className="me-auto text-xs text-slate-500">{fmt(e.at)}</span>
                <span className="basis-full text-xs text-slate-600">{e.user_name || t('system')}</span>
                {e.label && <span dir="auto" className="basis-full font-medium text-slate-800 [overflow-wrap:anywhere]">{e.label}</span>}
                {e.changed_fields.length > 0 && (
                  <span className="basis-full text-xs text-slate-500">
                    {t('changedFields')}: {e.changed_fields.map((c) => FIELD_LABELS[c] ?? c).join(', ')}
                  </span>
                )}
                {e.detail && typeof e.detail === 'object' && !Array.isArray(e.detail) && (e.detail as Record<string, unknown>).as_user_name != null && (
                  <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0 text-xs text-amber-700">
                    {t('developerModeImpersonating', { name: String((e.detail as Record<string, unknown>).as_user_name) })}
                  </span>
                )}
                {e.table_name === 'profiles' && e.detail && typeof e.detail === 'object' && !Array.isArray(e.detail) && (
                  <span className="text-xs text-violet-700">
                    {t('roleLabel')}: {String((e.detail as Record<string, unknown>).role)} · {(e.detail as Record<string, unknown>).active === 'true' ? t('active') : t('disabled')}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {(log.data ?? []).length >= f.limit && (
            <button className="btn-secondary w-full" onClick={() => setF((x) => ({ ...x, limit: x.limit + 200 }))}>
              {t('loadMore')}
            </button>
          )}
        </>
      )}
      <p className="text-xs text-slate-500">{t('auditLogDescription')}</p>
    </div>
  )
}
