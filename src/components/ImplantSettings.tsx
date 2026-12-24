import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Link2, Plus, Trash2 } from 'lucide-react'
import {
  useDeleteImplantField,
  useDeleteImplantOption,
  useImplantFields,
  useImplantOptions,
  useReorderImplantFields,
  useReorderImplantOptions,
  useSaveImplantField,
  useUpsertImplantOption,
} from '../lib/api'
import { generalOptions, implantFieldsOf, type ImplantFieldDef } from '../lib/implants'
import { IMPLANT_FIELDS, SCAN_PROCEDURE_LABELS, type ImplantField, type ImplantOption } from '../lib/types'
import { classNames } from '../lib/utils'
import { Spinner } from './ui'

const message = (e: unknown, t: TFunction) => {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
  return m.includes('duplicate') || m.includes('unique') ? t('valueAlreadyInList') : m || t('actionFailed')
}

/** one list of sizes: every value can be renamed, moved, deleted; new values are typed (several at once with commas) */
function OptionList({ category, parentId, options, placeholder }: { category: string; parentId: string | null; options: ImplantOption[]; placeholder: string }) {
  const { t } = useTranslation('settings')
  const upsert = useUpsertImplantOption()
  const del = useDeleteImplantOption()
  const reorder = useReorderImplantOptions()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null)
  const [error, setError] = useState('')

  const list = useMemo(
    () =>
      options
        .filter((o) => o.category === category && (o.parent_id ?? null) === parentId)
        .sort((a, b) => a.sort - b.sort || a.value.localeCompare(b.value, 'he', { numeric: true })),
    [options, category, parentId],
  )

  async function add() {
    const values = draft.split(/[,\n،]+/).map((v) => v.trim()).filter(Boolean)
    if (!values.length) return
    setError('')
    try {
      let sort = Math.max(0, ...list.map((o) => o.sort))
      for (const v of values) if (!list.some((o) => o.value === v)) await upsert.mutateAsync({ category, parent_id: parentId, value: v, sort: ++sort })
      setDraft('')
    } catch (e) {
      setError(message(e, t))
    }
  }

  async function rename() {
    if (!editing) return
    const value = editing.value.trim()
    const cur = list.find((o) => o.id === editing.id)
    setEditing(null)
    if (!cur || !value || value === cur.value) return
    setError('')
    try {
      await upsert.mutateAsync({ id: editing.id, category, value })
    } catch (e) {
      setError(message(e, t))
    }
  }

  const move = (i: number, by: number) => {
    const ids = list.map((o) => o.id)
    const j = i + by
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder.mutate(ids)
  }

  const editingOpt = editing ? list.find((o) => o.id === editing.id) : undefined
  const editingIndex = editingOpt ? list.indexOf(editingOpt) : -1

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {list.length === 0 && <span className="text-xs text-slate-500">{t('noValues')}</span>}
        {list.map((o) => (
          <button
            key={o.id}
            type="button"
            dir="ltr"
            aria-pressed={editing?.id === o.id}
            aria-label={t('editMoveDeleteValue', { value: o.value })}
            className={classNames(
              'chip min-w-10 justify-center transition',
              editing?.id === o.id ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300',
            )}
            onClick={() => setEditing(editing?.id === o.id ? null : { id: o.id, value: o.value })}
          >
            {o.value}
          </button>
        ))}
      </div>
      {editing && editingOpt && (
        <form
          className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50/50 p-2"
          onSubmit={(e) => {
            e.preventDefault()
            void rename()
          }}
        >
          <input
            autoFocus
            dir="ltr"
            className="input min-w-0 flex-1 basis-24 text-center"
            aria-label={t('valueNameOf', { value: editingOpt.value })}
            value={editing.value}
            onChange={(e) => setEditing({ id: editing.id, value: e.target.value })}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
          />
          <button type="button" className="btn-ghost !px-2 disabled:opacity-30" disabled={editingIndex === 0} onClick={() => move(editingIndex, -1)} aria-label={t('moveForward', { value: editingOpt.value })}>
            <ChevronRight size={18} />
          </button>
          <button type="button" className="btn-ghost !px-2 disabled:opacity-30" disabled={editingIndex === list.length - 1} onClick={() => move(editingIndex, 1)} aria-label={t('moveBackward', { value: editingOpt.value })}>
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="btn-ghost !px-2 text-red-600"
            aria-label={t('deleteNamed', { name: editingOpt.value })}
            onClick={() => {
              del.mutate(editingOpt.id)
              setEditing(null)
            }}
          >
            <Trash2 size={18} />
          </button>
          <button className="btn-primary !px-3" aria-label={t('saveName')}>
            <Check size={18} aria-hidden />
            {t('save')}
          </button>
        </form>
      )}
      <div className="mt-2 flex gap-2">
        <input
          className="input"
          dir="auto"
          aria-label={placeholder}
          enterKeyHint="done"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void add()
            }
          }}
        />
        <button className="btn-secondary shrink-0" disabled={!draft.trim() || upsert.isPending} onClick={() => void add()} aria-label={t('addValue')}>
          <Plus size={16} />
        </button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

function FieldCard({
  f,
  row,
  index,
  total,
  siblings,
  options,
  onMove,
}: {
  f: ImplantFieldDef
  row: ImplantField | undefined
  index: number
  total: number
  siblings: ImplantFieldDef[]
  options: ImplantOption[]
  onMove: (by: number) => void
}) {
  const { t } = useTranslation('settings')
  const save = useSaveImplantField()
  const del = useDeleteImplantField()
  const [label, setLabel] = useState(f.label)
  const parent = siblings.find((s) => s.category === f.depends_on)
  const parentValues = parent ? generalOptions(parent.category, options) : []

  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="mb-3 space-y-2">
        <div className="flex items-center gap-1">
          <input
            className="input min-w-0 flex-1 font-semibold"
            dir="auto"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => row && label.trim() && label !== f.label && save.mutate({ id: row.id, procedure_type: row.procedure_type, label, depends_on: row.depends_on })}
            aria-label={t('fieldName')}
          />
          <button className="btn-ghost !px-2 disabled:opacity-30" disabled={index === 0 || !row} onClick={() => onMove(-1)} aria-label={t('moveUpNamed', { name: f.label })}>
            <ArrowUp size={16} />
          </button>
          <button className="btn-ghost !px-2 disabled:opacity-30" disabled={index === total - 1 || !row} onClick={() => onMove(1)} aria-label={t('moveDownNamed', { name: f.label })}>
            <ArrowDown size={16} />
          </button>
          {row && (
            <button
              className="btn-ghost !px-2 text-red-600"
              aria-label={t('deleteFieldNamed', { name: f.label })}
              onClick={() => {
                if (window.confirm(t('deleteFieldConfirm', { name: f.label }))) del.mutate({ id: row.id, category: f.category })
              }}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <Link2 size={14} aria-hidden className="shrink-0" />
          <span className="shrink-0">{t('dependsOnColon')}</span>
          <select
            className="input min-w-0 flex-1"
            value={f.depends_on ?? ''}
            disabled={!row}
            onChange={(e) => row && save.mutate({ id: row.id, procedure_type: row.procedure_type, label: f.label, depends_on: e.target.value || null })}
          >
            <option value="">{t('singleListOption')}</option>
            {siblings
              .filter((s) => s.category !== f.category)
              .map((s) => (
                <option key={s.category} value={s.category}>
                  {s.label}
                </option>
              ))}
          </select>
        </label>
      </div>

      {parent && parentValues.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">{t('perParentValueListHint', { parent: parent.label })}</p>
          {parentValues.map((pv) => {
            const n = options.filter((o) => o.parent_id === pv.id).length
            return (
              <div key={pv.id} className={classNames('rounded-lg border p-2', n ? 'border-brand-200 bg-brand-50/40' : 'border-slate-100 bg-slate-50/60')}>
                <p className="mb-1 text-xs font-medium text-slate-600">
                  {t('whenParentEquals', { parent: parent.label })} <span dir="ltr">{pv.value}</span> {n ? '' : t('noOwnListSuffix')}
                </p>
                <OptionList category={f.category} parentId={pv.id} options={options} placeholder={t('addSizesForThisValue')} />
              </div>
            )
          })}
          <div className="rounded-lg border border-slate-100 p-2">
            <p className="mb-1 text-xs font-medium text-slate-600">{t('generalListForOthers')}</p>
            <OptionList category={f.category} parentId={null} options={options} placeholder={t('addSizeMultiple')} />
          </div>
        </div>
      ) : (
        <OptionList category={f.category} parentId={null} options={options} placeholder={t('addSizeMultiple')} />
      )}
    </div>
  )
}

/** Settings → implant sizes: the fields of each procedure, their sizes, and the sizes that fit another field's value */
export function ImplantSettings() {
  const { t } = useTranslation('settings')
  const options = useImplantOptions()
  const fieldRows = useImplantFields()
  const saveField = useSaveImplantField()
  const reorderFields = useReorderImplantFields()
  const procedures = useMemo(() => [...new Set([...Object.keys(IMPLANT_FIELDS), ...(fieldRows.data ?? []).map((r) => r.procedure_type)])], [fieldRows.data])
  const [proc, setProc] = useState('knee')
  const [newLabel, setNewLabel] = useState('')
  const [error, setError] = useState('')

  const fields = useMemo(() => implantFieldsOf(proc, fieldRows.data), [proc, fieldRows.data])
  const rowOf = (key: string) => (fieldRows.data ?? []).find((r) => r.procedure_type === proc && r.key === key)

  if (options.isLoading || fieldRows.isLoading) return <Spinner />

  async function addField() {
    setError('')
    try {
      await saveField.mutateAsync({ procedure_type: proc, label: newLabel, sort: fields.length + 1 })
      setNewLabel('')
    } catch (e) {
      setError(message(e, t))
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-slate-600">{t('implantSizesHint')}</p>
        <details className="mt-1 text-sm text-slate-600">
          <summary className="cursor-pointer py-1 font-medium text-brand-700">{t('fieldDependsOnField')}</summary>
          <p className="mt-1">{t('fieldDependsOnFieldExplanation')}</p>
        </details>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {procedures.map((p) => (
          <button
            key={p}
            aria-pressed={proc === p}
            className={classNames('chip transition', proc === p ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}
            onClick={() => setProc(p)}
          >
            {SCAN_PROCEDURE_LABELS[p] ?? p}
          </button>
        ))}
      </div>

      {!fieldRows.data && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{t('fieldsListNotLoaded')}</p>}

      <div className="space-y-3">
        {fields.map((f, i) => (
          <FieldCard
            key={f.key}
            f={f}
            row={rowOf(f.key)}
            index={i}
            total={fields.length}
            siblings={fields}
            options={options.data ?? []}
            onMove={(by) => {
              const ids = (fieldRows.data ?? []).filter((r) => r.procedure_type === proc).sort((a, b) => a.sort - b.sort).map((r) => r.id)
              const j = i + by
              if (j < 0 || j >= ids.length) return
              ;[ids[i], ids[j]] = [ids[j], ids[i]]
              reorderFields.mutate(ids)
            }}
          />
        ))}
        {fields.length === 0 && <p className="text-sm text-slate-400">{t('noFieldsForProcedure')}</p>}
      </div>

      <div className="flex gap-2 sm:max-w-md">
        <input className="input" dir="auto" aria-label={t('newFieldName')} enterKeyHint="done" placeholder={t('newFieldPlaceholder')} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void addField()} />
        <button className="btn-primary shrink-0" disabled={!newLabel.trim() || saveField.isPending || !fieldRows.data} onClick={() => void addField()}>
          <Plus size={16} /> {t('addField')}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
