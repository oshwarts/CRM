import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUpsertContact } from '../lib/api'
import { CONTACT_ROLES } from '../lib/types'
import { Field, Modal } from './ui'
import { ImportContactButton } from './ImportContactButton'

/** adds a contact to a hospital (procurement, imaging institute, secretary…) — no doctor needed */
export function HospitalContactModal({
  hospitalId,
  hospitalName,
  onClose,
}: {
  hospitalId: string
  hospitalName: string
  onClose: () => void
}) {
  const { t } = useTranslation('hospitals')
  const upsert = useUpsertContact()
  const [d, setD] = useState({ name: '', role: '', phone: '', office_phone: '', email: '', notes: '' })
  const [error, setError] = useState('')
  const busy = useRef(false)
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))

  async function save() {
    if (busy.current) return
    if (!d.name.trim()) return setError(t('contactModal.nameRequired'))
    setError('')
    busy.current = true
    try {
      await upsert.mutateAsync({
        name: d.name.trim(),
        role: d.role.trim(),
        phone: d.phone.trim(),
        office_phone: d.office_phone.trim(),
        email: d.email.trim(),
        notes: d.notes.trim(),
        hospital_id: hospitalId,
        doctor_id: null,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('contactModal.saveFailed'))
    } finally {
      busy.current = false
    }
  }

  return (
    <Modal open onClose={onClose} title={t('contactModal.title', { hospitalName })} size="md">
      <form
        noValidate
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <ImportContactButton
          onPick={(c) =>
            set({ name: d.name || c.name, phone: c.phone || d.phone, email: c.email || d.email })
          }
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('contactModal.name')}>
            <input className="input" dir="auto" autoComplete="off" value={d.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
          </Field>
          <Field label={t('contactModal.role')}>
            <input className="input" dir="auto" list="hospital-contact-roles" placeholder={t('contactModal.rolePlaceholder')} value={d.role} onChange={(e) => set({ role: e.target.value })} />
            <datalist id="hospital-contact-roles">
              {CONTACT_ROLES.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
          <Field label={t('contactModal.phone')}>
            <input type="tel" inputMode="tel" autoComplete="off" dir="ltr" className="input text-start" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label={t('contactModal.officePhone')}>
            <input type="tel" inputMode="tel" autoComplete="off" dir="ltr" className="input text-start" value={d.office_phone} onChange={(e) => set({ office_phone: e.target.value })} />
          </Field>
          <Field label={t('contactModal.email')}>
            <input type="email" inputMode="email" autoComplete="off" dir="ltr" className="input text-start" value={d.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label={t('contactModal.notes')} className="sm:col-span-2">
            <input className="input" dir="auto" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </div>
        <p className="text-xs text-slate-400">{t('contactModal.hint')}</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('contactModal.cancel')}
          </button>
          <button type="submit" className="btn-primary" disabled={upsert.isPending}>
            {t('contactModal.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
