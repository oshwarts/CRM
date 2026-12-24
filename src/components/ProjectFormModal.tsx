import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAgents, useHospitals } from '../lib/api'
import { useSaveProject, type ProjectInput } from '../lib/projectsApi'
import { PROJECT_STATUS, PROJECT_TEMPLATES } from '../lib/projects'
import { useAuth } from '../context/AuthProvider'
import type { ProjectWithRelations } from '../lib/types'
import { Field, Modal } from './ui'

/** create a project (blank or from a template) or edit its details */
export function ProjectFormModal({
  project,
  onClose,
  onSaved,
}: {
  project?: ProjectWithRelations | null
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t: tr } = useTranslation('projects')
  const { user, isAdmin } = useAuth()
  const agents = useAgents()
  const hospitals = useHospitals()
  const save = useSaveProject()
  const [d, setD] = useState<ProjectInput>(() =>
    project
      ? {
          id: project.id,
          name: project.name,
          description: project.description,
          hospital_id: project.hospital_id,
          owner_id: project.owner_id,
          status: project.status,
          start_date: project.start_date,
          target_date: project.target_date,
        }
      : { name: '', description: '', hospital_id: null, owner_id: user?.id ?? null, status: 'active', start_date: null, target_date: null, templateKey: PROJECT_TEMPLATES[0]?.key ?? '' },
  )
  const [error, setError] = useState('')
  const set = (p: Partial<ProjectInput>) => setD((x) => ({ ...x, ...p }))

  async function submit() {
    setError('')
    if (!d.name.trim()) return setError(tr('nameRequiredError'))
    try {
      const id = await save.mutateAsync(d)
      onSaved?.(id)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : tr('saveFailedError'))
    }
  }

  return (
    <Modal open onClose={onClose} title={project ? tr('editProjectTitle') : tr('newProjectTitle')} size="lg">
      <div className="space-y-3">
        <Field label={tr('projectNameLabel')}>
          <input className="input" dir="auto" autoFocus value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr('projectNamePlaceholder')} />
        </Field>
        <Field label={tr('descriptionLabel')}>
          <textarea className="input min-h-16" dir="auto" value={d.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('hospitalLabel')}>
            <select className="input" value={d.hospital_id ?? ''} onChange={(e) => set({ hospital_id: e.target.value || null })}>
              <option value="">—</option>
              {(hospitals.data ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </Field>
          {isAdmin ? (
            <Field label={tr('ownerLabelField')}>
              <select className="input" value={d.owner_id ?? ''} onChange={(e) => set({ owner_id: e.target.value || null })}>
                {(agents.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name || a.email}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <div />
          )}
          <Field label={tr('startDateField')}>
            <input type="date" className="input" value={d.start_date ?? ''} onChange={(e) => set({ start_date: e.target.value || null })} />
          </Field>
          <Field label={tr('targetDateField')}>
            <input type="date" className="input" value={d.target_date ?? ''} onChange={(e) => set({ target_date: e.target.value || null })} />
          </Field>
        </div>

        {project ? (
          <Field label={tr('statusField')}>
            <select className="input" value={d.status} onChange={(e) => set({ status: e.target.value })}>
              {Object.entries(PROJECT_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={tr('templateField')}>
            <select className="input" value={d.templateKey ?? ''} onChange={(e) => set({ templateKey: e.target.value })}>
              <option value="">{tr('blankProjectOption')}</option>
              {PROJECT_TEMPLATES.map((t) => (
                <option key={t.key} value={t.key}>
                  {tr('templateSummary', { name: t.name, areas: t.areas.length, tasks: t.areas.reduce((n, a) => n + a.tasks.length, 0) })}
                </option>
              ))}
            </select>
          </Field>
        )}

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {tr('visibilityHint')}
        </p>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button className="btn-secondary" onClick={onClose}>
            {tr('cancelAction')}
          </button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending ? tr('savingEllipsis') : project ? tr('saveAction') : tr('createProjectAction')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
