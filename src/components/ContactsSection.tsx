import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Mail, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import {
  useContacts,
  useDeleteContact,
  useUpsertContact,
} from '../lib/api'
import { CONTACT_ROLES, type Contact } from '../lib/types'
import { ConfirmButton, EmptyState, ErrorState, Field, Spinner } from './ui'
import { ImportContactButton } from './ImportContactButton'
import { StickyActions } from './StickyActions'
import { mailHref, telHref } from '../lib/hospitalView'

type Draft = {
  id?: string
  name: string
  role: string
  phone: string
  office_phone: string
  email: string
  notes: string
}

const empty: Draft = { name: '', role: '', phone: '', office_phone: '', email: '', notes: '' }
// a contact added on a doctor's card is usually his secretary
const emptyFor = (doctorId: string | undefined, t: TFunction): Draft => ({ ...empty, role: doctorId ? t('defaultContactRoleSecretary') : '' })

export function ContactsSection({
  hospitalId,
  doctorId,
}: {
  hospitalId?: string
  doctorId?: string
}) {
  const { t } = useTranslation('doctors')
  const contacts = useContacts()
  const upsert = useUpsertContact()
  const del = useDeleteContact()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [nameError, setNameError] = useState('')
  const busy = useRef(false) // a second tap in the same instant must not send a second copy

  const list = (contacts.data ?? []).filter((c) =>
    hospitalId ? c.hospital_id === hospitalId : c.doctor_id === doctorId,
  )

  const change = (d: Draft | null) => {
    setDraft(d)
    setNameError('')
  }

  async function save() {
    if (!draft || busy.current) return
    const name = draft.name.trim()
    if (!name) return setNameError(t('enterContactName'))
    busy.current = true
    try {
      await upsert.mutateAsync({
        ...draft,
        name,
        role: draft.role.trim(),
        phone: draft.phone.trim(),
        office_phone: draft.office_phone.trim(),
        email: draft.email.trim(),
        notes: draft.notes.trim(),
        hospital_id: hospitalId ?? null,
        doctor_id: doctorId ?? null,
      })
      change(null)
    } catch {
      // the message of the failure is shown by the app; the form stays open with what was typed
    } finally {
      busy.current = false
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-48 text-sm text-slate-500">
          {hospitalId ? t('hospitalContactsHint') : t('doctorContactsHint')}
        </p>
        {!draft && (
          <button type="button" className="btn-secondary" onClick={() => change(emptyFor(doctorId, t))}>
            <Plus size={16} />
            {t('contact')}
          </button>
        )}
      </div>

      {contacts.isLoading && <Spinner />}
      {contacts.error && !contacts.data && <ErrorState error={contacts.error} />}
      {list.length === 0 && !draft && !contacts.isLoading && !contacts.error && (
        <EmptyState title={t('noContacts')} hint={t('addContactHint')} />
      )}

      {list.map((c) =>
        draft?.id === c.id ? (
          <ContactForm
            key={c.id}
            draft={draft}
            onChange={change}
            onCancel={() => change(null)}
            onSave={save}
            saving={upsert.isPending}
            nameError={nameError}
          />
        ) : (
          <ContactCard
            key={c.id}
            contact={c}
            onEdit={() =>
              change({
                id: c.id,
                name: c.name,
                role: c.role,
                phone: c.phone,
                office_phone: c.office_phone,
                email: c.email,
                notes: c.notes,
              })
            }
            onDelete={() => del.mutate(c.id)}
          />
        ),
      )}

      {draft && !draft.id && (
        <ContactForm
          draft={draft}
          onChange={change}
          onCancel={() => change(null)}
          onSave={save}
          saving={upsert.isPending}
          nameError={nameError}
        />
      )}
    </div>
  )
}

function ContactCard({
  contact: c,
  onEdit,
  onDelete,
}: {
  contact: Contact
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation('doctors')
  return (
    <div className="card space-y-2 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p dir="auto" className="break-words font-medium text-slate-800">{c.name}</p>
          {c.role && <p dir="auto" className="break-words text-xs text-slate-500">{c.role}</p>}
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" className="btn-ghost !px-2.5" aria-label={t('editContact', { name: c.name })} onClick={onEdit}>
            <Pencil size={16} />
          </button>
          <ConfirmButton className="btn-ghost !px-2.5 text-red-600" label={t('deleteContact', { name: c.name })} message={t('confirmDeleteContact', { name: c.name })} onConfirm={onDelete}>
            <Trash2 size={16} />
          </ConfirmButton>
        </div>
      </div>
      {(c.phone || c.office_phone || c.email) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {c.phone && (
            <a href={telHref(c.phone)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand-50 px-3 text-brand-700" dir="ltr">
              <Phone size={14} /> {c.phone}
            </a>
          )}
          {c.office_phone && (
            <a href={telHref(c.office_phone)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand-50 px-3 text-brand-700" dir="ltr" title={t('officePhoneTitle')}>
              <Phone size={14} /> {c.office_phone} <span className="text-xs text-slate-500">({t('officePhone')})</span>
            </a>
          )}
          {c.email && (
            <a href={mailHref(c.email)} className="inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full bg-brand-50 px-3 text-brand-700" dir="ltr">
              <Mail size={14} className="shrink-0" /> <span className="min-w-0 break-all">{c.email}</span>
            </a>
          )}
        </div>
      )}
      {c.notes && <p dir="auto" className="break-words text-sm text-slate-500">{c.notes}</p>}
    </div>
  )
}

function ContactForm({
  draft,
  onChange,
  onCancel,
  onSave,
  saving,
  nameError,
}: {
  draft: Draft
  onChange: (d: Draft) => void
  onCancel: () => void
  onSave: () => void
  saving: boolean
  nameError: string
}) {
  const { t } = useTranslation('doctors')
  return (
    <form
      noValidate
      className="card space-y-3 border-brand-200 p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('nameField')} error={nameError}>
          <input
            className="input"
            dir="auto"
            autoComplete="off"
            autoFocus
            value={draft.name}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field label={t('roleField')}>
          <input
            className="input"
            dir="auto"
            list="contact-roles" placeholder={t('roleOrFreeTextPlaceholder')}
            value={draft.role}
            onChange={(e) => onChange({ ...draft, role: e.target.value })}
          />
          <datalist id="contact-roles">
            {CONTACT_ROLES.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field>
        <div className="sm:col-span-2">
          <ImportContactButton
            onPick={(c) =>
              onChange({
                ...draft,
                name: draft.name || c.name,
                phone: c.phone || draft.phone,
                email: c.email || draft.email,
              })
            }
          />
        </div>
        <Field label={t('phoneField')}>
          <input
            dir="ltr"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="input text-start"
            value={draft.phone}
            onChange={(e) => onChange({ ...draft, phone: e.target.value })}
          />
        </Field>
        <Field label={t('additionalOfficePhoneField')}>
          <input
            dir="ltr"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="input text-start"
            value={draft.office_phone}
            onChange={(e) => onChange({ ...draft, office_phone: e.target.value })}
          />
        </Field>
        <Field label={t('emailField')}>
          <input
            dir="ltr"
            type="email"
            inputMode="email"
            autoComplete="off"
            className="input text-start"
            value={draft.email}
            onChange={(e) => onChange({ ...draft, email: e.target.value })}
          />
        </Field>
        <Field label={t('notes')} className="sm:col-span-2">
          <input
            className="input"
            dir="auto"
            value={draft.notes}
            onChange={(e) => onChange({ ...draft, notes: e.target.value })}
          />
        </Field>
      </div>
      <StickyActions>
        <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>
          {t('save')}
        </button>
      </StickyActions>
    </form>
  )
}
