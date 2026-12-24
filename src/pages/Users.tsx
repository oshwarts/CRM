import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useSearchParams } from 'react-router-dom'
import { Check, Search, ShieldCheck, UserX } from 'lucide-react'
import { useAllUsers, useUpdateUser, useUserActivity } from '../lib/api'
import { useAuth } from '../context/AuthProvider'
import { EmptyState, ErrorState, Spinner, Tab, TabList, TabPanel, Tabs } from '../components/ui'
import { AuditLog } from '../components/AuditLog'
import { SuggestionsInbox } from '../components/SuggestionsInbox'
import { useSuggestions } from '../lib/suggestions'
import { BackupPanel } from '../components/BackupPanel'
import { DataQuality } from '../components/DataQuality'
import { ResetLinkButton } from '../components/ResetLinkButton'
import { AddUserButton } from '../components/AddUserButton'
import { normalizeHe } from '../lib/contactMatch'
import { classNames, formatDate } from '../lib/utils'
import type { Profile } from '../lib/types'

/** admin-only: users, activity log and backup */
export default function Users() {
  const { t } = useTranslation('settings')
  const { isAdmin, isDeveloper } = useAuth()
  const suggestions = useSuggestions()
  const newSuggestions = isDeveloper ? (suggestions.data ?? []).filter((s) => s.status === 'new').length : 0
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? 'users')
  if (!isAdmin) return <EmptyState title={t('noPermission')} hint={t('adminScreenAdminsOnly')} />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-brand-800 sm:text-3xl">{t('systemManagement')}</h1>
      <Tabs value={tab} onChange={setTab}>
        <TabList>
          <Tab id="users">{t('users')}</Tab>
          <Tab id="audit">{t('auditLog')}</Tab>
          <Tab id="quality">{t('dataQuality')}</Tab>
          <Tab id="backup">{t('backup')}</Tab>
          {isDeveloper && <Tab id="suggestions">{t('improvementSuggestions')}{newSuggestions > 0 ? ` (${newSuggestions})` : ''}</Tab>}
        </TabList>
        <TabPanel id="users">
          <UsersTab />
        </TabPanel>
        <TabPanel id="audit">
          <AuditLog />
        </TabPanel>
        <TabPanel id="quality">
          <DataQuality />
        </TabPanel>
        {isDeveloper && (
          <TabPanel id="suggestions">
            <SuggestionsInbox />
          </TabPanel>
        )}
        <TabPanel id="backup">
          <BackupPanel />
        </TabPanel>
      </Tabs>
    </div>
  )
}

/** approve new sign-ups, change roles, deactivate accounts */
function UsersTab() {
  const { t } = useTranslation('settings')
  const { isAdmin, user, isDeveloper } = useAuth()
  const users = useAllUsers()
  const activity = useUserActivity()
  const update = useUpdateUser()
  const [q, setQ] = useState('')
  const [error, setError] = useState('')

  const words = normalizeHe(q).split(' ').filter(Boolean)
  const list = useMemo(
    () =>
      (users.data ?? []).filter((u) => {
        if (!words.length) return true
        const hay = normalizeHe(`${u.full_name} ${u.email}`)
        return words.every((w) => hay.includes(w))
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users.data, q],
  )

  if (!isAdmin) {
    return <EmptyState title={t('noPermission')} hint={t('userMgmtAdminsOnly')} />
  }
  if (users.isLoading) return <Spinner />
  if (users.error && !users.data) return <ErrorState error={users.error} /> // cached data stays visible when only a background refresh failed

  const inactive = list.filter((u) => !u.active)
  const active = list.filter((u) => u.active)
  const all = users.data ?? []
  const admins = all.filter((u) => u.active && u.role === 'admin').length
  const waiting = all.filter((u) => !u.active && !u.status_changed_at).length

  function change(u: Profile, patch: { role?: string; active?: boolean; is_content_editor?: boolean }) {
    setError('')
    update.mutate(
      { id: u.id, ...patch },
      { onError: (e) => setError(translateError(e instanceof Error ? e.message : '', t)) },
    )
  }

  const lastSeen = (id: string) => {
    const v = activity.data?.get(id)
    return v ? formatDate(v.slice(0, 10)) : '—'
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label={t('activeUsers')} value={all.filter((u) => u.active).length} />
        <Stat label={t('admins')} value={admins} />
        <Stat label={t('pendingApproval')} value={waiting} warn />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block flex-1">
          <Search size={18} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <span className="sr-only">{t('searchUser')}</span>
          <input
            type="search"
            enterKeyHint="search"
            className="input !pe-10"
            placeholder={t('searchByNameOrEmail')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <AddUserButton />
      </div>

      {inactive.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-brand-800">
            {t('pendingOrDeactivated')} <span className="text-sm font-normal text-slate-500">{inactive.length}</span>
          </h2>
          <ul className="space-y-2">
            {inactive.map((u) => (
              <li key={u.id} className="card flex flex-wrap items-center justify-between gap-2 border-amber-200 bg-amber-50/40 p-3">
                <Who u={u} sub={u.status_changed_at ? t('accountDeactivated') : t('registeredOn', { date: formatDate(u.created_at.slice(0, 10)) })} />
                <button className="btn-primary max-sm:w-full" onClick={() => change(u, { active: true })} disabled={update.isPending}>
                  <Check size={16} />
                  {u.status_changed_at ? t('reactivate') : t('approveAccess')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-800">
          {t('activeUsers')} <span className="text-sm font-normal text-slate-500">{active.length}</span>
        </h2>
        {active.length === 0 ? (
          <EmptyState title={t('noUsersFound')} />
        ) : (
          <ul className="space-y-2">
            {active.map((u) => {
              const me = u.id === user?.id
              return (
                <li key={u.id} className="card p-3">
                  <Who u={u} me={me} sub={t('registeredLastSeen', { date: formatDate(u.created_at.slice(0, 10)), lastSeen: lastSeen(u.id) })} />
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    {u.role === "agent" && (
                      <label className="flex min-h-[40px] w-full items-center gap-2 text-sm text-slate-700 sm:w-auto" title={t('contentEditorHint')}>
                        <input type="checkbox" className="h-5 w-5" checked={u.is_content_editor} disabled={update.isPending} onChange={(e) => change(u, { is_content_editor: e.target.checked })} />
                        {t('contentEditor')}
                      </label>
                    )}
                    {!me && !u.is_developer && (u.role !== 'admin' || isDeveloper) && <ResetLinkButton user={u} />}
                    <select
                      className="input !w-auto max-sm:flex-1"
                      aria-label={t('permissionOfNamed', { name: u.full_name || u.email })}
                      value={u.role}
                      disabled={me || update.isPending}
                      title={me ? t('cantChangeOwnPermission') : undefined}
                      onChange={(e) => change(u, { role: e.target.value })}
                    >
                      <option value="agent">{t('agent')}</option>
                      <option value="admin">{t('admin')}</option>
                    </select>
                    <button
                      className={classNames('btn-secondary max-sm:flex-1', !me && 'text-red-600')}
                      disabled={me || update.isPending}
                      title={me ? t('cantDeactivateSelf') : undefined}
                      onClick={() => {
                        if (confirm(t('deactivateConfirm', { name: u.full_name || u.email }))) change(u, { active: false })
                      }}
                    >
                      <UserX size={16} />
                      {t('deactivate')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" />
        {t('usersFooterNote')}
      </p>
    </div>
  )
}

function Who({ u, sub, me }: { u: Profile; sub: string; me?: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-slate-800 [overflow-wrap:anywhere]">
        {u.full_name || '—'}
        {me && <span className="me-2 text-xs font-normal text-brand-600">{t('youParen')}</span>}
      </p>
      <p dir="ltr" className="text-start text-xs text-slate-600 [overflow-wrap:anywhere]">
        {u.email}
      </p>
      <p className="text-xs text-slate-500">{sub}</p>
    </div>
  )
}

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className={classNames('card p-2.5 sm:p-3', warn && value > 0 && 'border-amber-300 bg-amber-50')}>
      <p className="text-2xl font-bold text-slate-800">{value}</p>
      <p className="text-xs leading-tight text-slate-600">{label}</p>
    </div>
  )
}

function translateError(msg: string, t: TFunction) {
  if (msg.includes('last active admin')) return t('cannotRemoveLastAdmin')
  if (msg.includes('only admins')) return t('onlyAdminCanDoThis')
  return msg || t('actionFailed')
}
