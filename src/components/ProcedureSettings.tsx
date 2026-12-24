import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Pencil, Plus, Stethoscope, Trash2, X } from 'lucide-react'
import { useDeleteProcedure, useProceduresRaw, useUpsertProcedure } from '../lib/api'
import { groupParentIds, procedureGroups, useDecideProcedureRequest, useProcedureRequests, type ProcedureRequest } from '../lib/procedures'
import { PROCEDURE_CATEGORY_LABELS, type Procedure } from '../lib/types'
import { toast } from '../lib/toast'
import { formatDate } from '../lib/utils'
import { ConfirmButton, Field, Modal, Spinner } from './ui'
import { EmptyRow } from './SettingsKit'

const errText = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '')

/** the procedures: one level of sub-procedures under a parent (GMRS with its options), and the requests of the agents for new ones */
export function ProceduresSettings() {
  const { t } = useTranslation('settings')
  const procedures = useProceduresRaw()
  const upsert = useUpsertProcedure()
  const del = useDeleteProcedure()
  const [form, setForm] = useState({ name: '', category: 'knee', is_mako: false, parent_id: '' })
  const [editing, setEditing] = useState<Procedure | null>(null)
  const list = procedures.data ?? []
  const parents = list.filter((p) => !p.parent_id)

  function remove(p: Procedure) {
    del.mutate(p.id, {
      onError: (e) => toast(/foreign key|violates/i.test(errText(e)) ? t('cannotDeleteProcedureWithChildren') : t('deleteFailed'), { kind: 'error' }),
    })
  }

  const row = (p: Procedure, child: boolean) => (
    <li key={p.id} className={`flex items-center gap-1 py-1.5 text-sm ${child ? 'me-5 border-e-2 border-slate-200 pe-2' : ''}`}>
      <span className="min-w-0 flex-1 text-slate-800">
        <span className={`[overflow-wrap:anywhere] ${child ? '' : 'font-medium'}`}>{p.name}</span>
        <span className="block text-xs text-slate-500">
          {PROCEDURE_CATEGORY_LABELS[p.category] ?? p.category}
          {p.is_mako ? ' · MAKO' : ''}
        </span>
      </span>
      <button type="button" className="btn-ghost !px-2" aria-label={t('editNamed', { name: p.name })} onClick={() => setEditing(p)}>
        <Pencil size={16} />
      </button>
      <ConfirmButton className="btn-ghost !px-2 text-red-600" label={t('deleteNamed', { name: p.name })} onConfirm={() => remove(p)}>
        <Trash2 size={16} />
      </ConfirmButton>
    </li>
  )

  return (
    <div className="space-y-4">
      <ProcedureRequestsPanel />
      <div className="card space-y-4 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-800">{t('procedures')}</h2>
          <span className="text-sm text-slate-500">{t('procedureCount', { count: list.length })}</span>
        </div>
        <p className="text-xs text-slate-500">{t('procedureHint')}</p>
        <form
          className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.name.trim()) return
            upsert.mutate(
              { name: form.name.trim(), category: form.category, is_mako: form.is_mako, parent_id: form.parent_id || null },
              { onSuccess: () => setForm({ ...form, name: '' }), onError: () => toast(t('addFailed'), { kind: 'error' }) },
            )
          }}
        >
          <input className="input" aria-label={t('procedureName')} enterKeyHint="done" placeholder={t('newProcedureName')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-[1fr_auto] items-center gap-2 sm:contents">
            <select className="input" aria-label={t('field_category')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {Object.entries(PROCEDURE_CATEGORY_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <label className="flex min-h-[40px] items-center gap-2 px-1 text-sm text-slate-700">
              <input type="checkbox" className="h-5 w-5" checked={form.is_mako} onChange={(e) => setForm({ ...form, is_mako: e.target.checked })} />
              MAKO
            </label>
          </div>
          <button className="btn-primary" disabled={!form.name.trim() || upsert.isPending}>
            <Plus size={16} aria-hidden />
            {t('addProcedure')}
          </button>
          <select className="input sm:col-span-4" aria-label={t('subProcedureOf')} value={form.parent_id} onChange={(e) => setForm({ ...form, parent_id: e.target.value })}>
            <option value="">{t('standaloneProcedure')}</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {t('subProcedureOfNamed', { name: p.name })}
              </option>
            ))}
          </select>
        </form>
        {procedures.isLoading ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-slate-100">
            {procedureGroups(list).map(({ parent, children }) => (
              <li key={parent.id} className="list-none">
                <ul>
                  {row(parent, false)}
                  {children.map((c) => row(c, true))}
                </ul>
              </li>
            ))}
            {list.length === 0 && <EmptyRow>{t('noProceduresYet')}</EmptyRow>}
          </ul>
        )}
      </div>
      {editing && <ProcedureEditModal procedure={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ProcedureEditModal({ procedure, onClose }: { procedure: Procedure; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const procedures = useProceduresRaw()
  const upsert = useUpsertProcedure()
  const [f, setF] = useState({ name: procedure.name, category: procedure.category, is_mako: procedure.is_mako, parent_id: procedure.parent_id ?? '' })
  const list = procedures.data ?? []
  const hasChildren = groupParentIds(list).has(procedure.id)
  // a parent cannot move under another procedure, and only a procedure that is not itself a sub-procedure can be a parent
  const parents = list.filter((p) => !p.parent_id && p.id !== procedure.id)

  return (
    <Modal open onClose={onClose} title={t('editProcedure')} size="md">
      <div className="space-y-3">
        <Field label={t('procedureName')}>
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('field_category')}>
          <select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {Object.entries(PROCEDURE_CATEGORY_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex min-h-[40px] items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="h-5 w-5" checked={f.is_mako} onChange={(e) => setF({ ...f, is_mako: e.target.checked })} />
          {t('makoProcedure')}
        </label>
        <Field label={t('subProcedureOf')}>
          <select className="input" disabled={hasChildren} value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}>
            <option value="">{t('standaloneProcedureShort')}</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        {hasChildren && <p className="text-xs text-slate-500">{t('procedureHasChildrenNote')}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn-primary max-sm:flex-1"
            disabled={!f.name.trim() || upsert.isPending}
            onClick={() =>
              upsert.mutate(
                { id: procedure.id, name: f.name.trim(), category: f.category, is_mako: f.is_mako, parent_id: f.parent_id || null },
                { onSuccess: onClose, onError: () => toast(t('saveFailed'), { kind: 'error' }) },
              )
            }
          >
            {t('save')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** managers: the requests waiting for a decision (edit the name or the parent, then approve or reject); everybody: the answers to their own */
export function ProcedureRequestsPanel() {
  const { t } = useTranslation('settings')
  const q = useProcedureRequests()
  const decide = useDecideProcedureRequest()
  const procedures = useProceduresRaw()
  const [deciding, setDeciding] = useState<ProcedureRequest | null>(null)
  const rows = q.data ?? []
  const pending = rows.filter((r) => r.status === 'pending')
  if (q.isLoading || pending.length === 0) return null

  function reject(r: ProcedureRequest) {
    const note = window.prompt(t('rejectProcedureRequestPrompt', { name: r.name }), '')
    if (note === null) return
    decide.mutate({ id: r.id, approve: false, note }, { onSuccess: () => toast(t('requestRejected')), onError: () => toast(t('actionFailed'), { kind: 'error' }) })
  }

  return (
    <section className="card border-amber-200 p-4">
      <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-800">
        <Stethoscope size={16} className="text-amber-600" aria-hidden />
        {t('newProcedureRequests', { count: pending.length })}
      </h2>
      <ul className="divide-y divide-slate-100">
        {pending.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
            <div className="min-w-0 flex-1 basis-48">
              <p dir="auto" className="font-medium text-slate-800 [overflow-wrap:anywhere]">
                {r.name}
                {r.parent ? <span className="font-normal text-slate-500"> · {t('subProcedureOfNamed', { name: r.parent.name })}</span> : ''}
              </p>
              <p className="text-xs text-slate-500">
                {[r.requester?.full_name, r.doctor ? t('forDoctorNamed', { title: r.doctor.title, name: r.doctor.name }) : '', formatDate(r.created_at.slice(0, 10))].filter(Boolean).join(' · ')}
              </p>
              {r.note && (
                <p dir="auto" className="mt-0.5 text-xs text-slate-600 [overflow-wrap:anywhere]">
                  {r.note}
                </p>
              )}
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:gap-1.5">
              <button type="button" className="btn-primary" disabled={decide.isPending} onClick={() => setDeciding(r)}>
                <Check size={15} /> {t('approve')}
              </button>
              <button type="button" className="btn-secondary" disabled={decide.isPending} onClick={() => reject(r)}>
                <X size={15} /> {t('reject')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {deciding && <ApproveModal request={deciding} parents={(procedures.data ?? []).filter((p) => !p.parent_id)} onClose={() => setDeciding(null)} />}
    </section>
  )
}

function ApproveModal({ request, parents, onClose }: { request: ProcedureRequest; parents: Procedure[]; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const decide = useDecideProcedureRequest()
  const [name, setName] = useState(request.name)
  const [parent, setParent] = useState(request.parent_id ?? '')
  return (
    <Modal open onClose={onClose} title={t('approveNewProcedure')} size="md">
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          {t('approveProcedureNote')}
          {request.doctor ? t('procedureAlsoAddedToDoctor', { title: request.doctor.title, name: request.doctor.name }) : ''}
        </p>
        <Field label={t('procedureName')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('subProcedureOf')}>
          <select className="input" value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">{t('standaloneProcedureShort')}</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn-primary max-sm:flex-1"
            disabled={!name.trim() || decide.isPending}
            onClick={() =>
              decide.mutate(
                { id: request.id, approve: true, name: name.trim(), parent: parent || null },
                { onSuccess: () => { toast(t('procedureAddedToList')); onClose() }, onError: () => toast(t('approvalFailed'), { kind: 'error' }) },
              )
            }
          >
            {t('approveAndAdd')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
