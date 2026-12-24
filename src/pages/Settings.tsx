import { PipelineStagesSettings } from '../components/PipelineStagesSettings'
import { AmiSecretarySettings } from '../components/AmiSecretarySettings'
import { RobotLinks } from '../components/RobotLinks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { UploadRequests } from '../components/UploadRequests'
import { SystemHealth } from '../components/SystemHealth'
import { useAuth } from '../context/AuthProvider'
import { BookUser, Check, FileUp, Image as ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react'
import { SmartContactImport } from '../components/SmartContactImport'
import {
  useAgents,
  useCompanies,
  useContacts,
  useDeleteCompany,
  useDeleteContact,
  useDeleteEquipmentItem,
  useDeleteHospital,
  useDeleteOrganization,
  useDeleteRoboticSystem,
  useDoctors,
  useEquipmentItems,
  useHospitalAgents,
  useHospitals,
  useOrganizations,
  useRoboticSystems,
  useSetHospitalAgents,
  useSetHospitalRoboticSystems,
  useUpsertCompany,
  useUpsertContact,
  useUpsertHospital,
  useUpsertOrganization,
  useUpsertRoboticSystem,
} from '../lib/api'
import { ContactsSection } from '../components/ContactsSection'
import { CaseVolumesEditor } from '../components/CaseVolumesEditor'
import {
  ConfirmButton,
  Field,
  Modal,
  MultiSelectChips,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '../components/ui'
import { ImplantSettings } from '../components/ImplantSettings'
import {
  CONTACT_ROLES,
  itemImages,
  SECTOR_LABELS,
  type EquipmentItemWithCompany,
  type HospitalListItem,
} from '../lib/types'

import { ProceduresSettings } from '../components/ProcedureSettings'
import { ImportContactButton } from '../components/ImportContactButton'
import { ConsumablesSettings } from '../components/ConsumablesSettings'
import { CourseTemplatesSettings } from '../components/CourseTemplatesSettings'
import { InfoCategoriesSettings } from '../components/InfoCategoriesSettings'
import { EquipmentItemModal } from '../components/EquipmentItemModal'
import { EquipmentViewModal } from '../components/EquipmentViewModal'
import { EquipmentPdfImport } from '../components/EquipmentPdfImport'
import { EmptyRow, ListSearch, Section } from '../components/SettingsKit'
import { normalizeHe } from '../lib/contactMatch'

/** the areas of the settings, in the order of the tabs (on the phone they are a list to choose from) - the second item is an i18n key into the 'settings' namespace */
const AREAS: [id: string, labelKey: string][] = [
  ['lists', 'area_lists'],
  ['procedures', 'area_procedures'],
  ['equipment', 'area_equipment'],
  ['implants', 'area_implants'],
  ['consumables', 'area_consumables'],
  ['course', 'area_course'],
  ['info', 'area_info'],
  ['hospitals', 'area_hospitals'],
  ['contacts', 'area_contacts'],
  ['uploads', 'area_uploads'],
  ['health', 'area_health'],
]

export default function Settings() {
  const { t } = useTranslation('settings')
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? 'lists')

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-brand-800 sm:text-3xl">{t('settingsTitle')}</h1>

      <Tabs value={tab} onChange={setTab}>
        {/* phone: 11 tabs do not fit in a row, so the area is picked from a list; wider screens keep the tabs */}
        <div className="sm:hidden">
          <label className="label" htmlFor="settings-area">
            {t('settingsArea')}
          </label>
          <select id="settings-area" className="input font-semibold" value={tab} onChange={(e) => setTab(e.target.value)}>
            {AREAS.map(([id, labelKey]) => (
              <option key={id} value={id}>
                {t(labelKey)}
              </option>
            ))}
          </select>
        </div>
        <div className="hidden sm:block">
          <TabList>
            {AREAS.map(([id, labelKey]) => (
              <Tab key={id} id={id}>
                {t(labelKey)}
              </Tab>
            ))}
          </TabList>
        </div>

        <TabPanel id="lists">
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <SimpleListSettings
              title={t('companies')}
              placeholder={t('newCompanyName')}
              defaultOpen
              extra={(id) => <RobotLinks kind="company" ownerId={id} editable />}
              useList={useCompanies}
              useUpsert={useUpsertCompany}
              useDelete={useDeleteCompany}
            />
            <SimpleListSettings
              title={t('hospitalOrganizations')}
              placeholder={t('hospitalOrgPlaceholder')}
              useList={useOrganizations}
              useUpsert={useUpsertOrganization}
              useDelete={useDeleteOrganization}
            />
            <PipelineStagesSettings />
            <AmiSecretarySettings />
            <SimpleListSettings
              title={t('roboticSystems')}
              placeholder={t('roboticSystemsPlaceholder')}
              useList={useRoboticSystems}
              useUpsert={useUpsertRoboticSystem}
              useDelete={useDeleteRoboticSystem}
            />
          </div>
        </TabPanel>
        <TabPanel id="procedures">
          <ProceduresSettings />
        </TabPanel>
        <TabPanel id="equipment">
          <EquipmentSettings />
        </TabPanel>
        <TabPanel id="implants">
          <ImplantSettings />
        </TabPanel>
        <TabPanel id="info">
          <InfoCategoriesSettings />
        </TabPanel>
        <TabPanel id="course">
          <CourseTemplatesSettings />
        </TabPanel>
        <TabPanel id="consumables">
          <ConsumablesSettings />
        </TabPanel>
        <TabPanel id="hospitals">
          <HospitalsSettings />
        </TabPanel>
        <TabPanel id="health">
          <SystemHealth />
        </TabPanel>
        <TabPanel id="uploads">
          <UploadRequests />
        </TabPanel>
        <TabPanel id="contacts">
          <ContactsSettings />
        </TabPanel>
      </Tabs>
    </div>
  )
}

/* ---------------- Simple name-only lists ---------------- */

type NamedRow = { id: string; name: string }
type ListHook = () => { data?: NamedRow[]; isLoading: boolean }
type UpsertHook = () => { mutate: (v: { id?: string; name: string }) => void }
type DeleteHook = () => { mutate: (id: string) => void }

function SimpleListSettings({
  title,
  placeholder,
  useList,
  useUpsert,
  useDelete,
  extra,
  defaultOpen,
}: {
  title: string
  placeholder: string
  useList: ListHook
  useUpsert: UpsertHook
  useDelete: DeleteHook
  /** shown under each row (for example the robots of a company) */
  extra?: (id: string) => React.ReactNode
  defaultOpen?: boolean
}) {
  const { t } = useTranslation('settings')
  const list = useList()
  const upsert = useUpsert()
  const del = useDelete()
  const [name, setName] = useState('')

  return (
    <Section title={title} count={list.data?.length} defaultOpen={defaultOpen}>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          upsert.mutate({ name: name.trim() })
          setName('')
        }}
      >
        <input className="input" aria-label={t('listNewNameAria', { title })} enterKeyHint="done" placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={!name.trim()}>
          <Plus size={16} aria-hidden />
          {t('add')}
        </button>
      </form>
      {list.isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {(list.data ?? []).map((c) => (
            <Row
              key={c.id}
              label={c.name}
              onRename={(v) => upsert.mutate({ id: c.id, name: v })}
              onDelete={() => del.mutate(c.id)}
              extra={extra?.(c.id)}
            />
          ))}
          {(list.data ?? []).length === 0 && <EmptyRow>{t('listEmptyAddFirst')}</EmptyRow>}
        </ul>
      )}
    </Section>
  )
}

/* ---------------- Equipment catalog ---------------- */

function EquipmentSettings() {
  const { t } = useTranslation('settings')
  const items = useEquipmentItems()
  const del = useDeleteEquipmentItem()
  const [editing, setEditing] = useState<EquipmentItemWithCompany | 'new' | null>(null)
  const [viewing, setViewing] = useState<EquipmentItemWithCompany | null>(null)
  const [importing, setImporting] = useState(false)
  const [q, setQ] = useState('')

  const shown = useMemo(() => {
    const words = normalizeHe(q).split(' ').filter(Boolean)
    return (items.data ?? []).filter((it) => {
      if (!words.length) return true
      const hay = normalizeHe(`${it.name} ${it.catalog_number} ${it.company?.name ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [items.data, q])

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-800">
          {t('surgicalEquipment')} <span className="text-sm font-normal text-slate-500">{items.data?.length ?? 0}</span>
        </h2>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <button className="btn-secondary" onClick={() => setImporting(true)}>
            <FileUp size={16} aria-hidden />
            {t('importFromPdf')}
          </button>
          <button className="btn-primary" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden />
            {t('newEquipment')}
          </button>
        </div>
      </div>
      <p className="text-sm text-slate-600">{t('equipmentHint')}</p>
      {(items.data ?? []).length > 5 && <ListSearch value={q} onChange={setQ} label={t('equipmentSearchLabel')} placeholder={t('equipmentSearchPlaceholder')} />}
      {items.isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((it) => (
            <li key={it.id} className="flex items-center gap-1 py-1.5 text-sm">
              <button className="min-w-0 flex-1 py-1 text-start" onClick={() => setViewing(it)}>
                <span className="block font-medium text-slate-800 [overflow-wrap:anywhere] hover:underline" dir="auto">
                  {it.name}
                </span>
                {(it.catalog_number || it.company?.name) && (
                  <span className="block text-xs text-slate-500" dir="auto">
                    {[it.catalog_number, it.company?.name].filter(Boolean).join(' · ')}
                  </span>
                )}
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                  {itemImages(it).length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon size={12} aria-hidden /> {itemImages(it).length > 1 ? t('imagesCount', { count: itemImages(it).length }) : t('image')}
                    </span>
                  )}
                  {it.parts.length > 0 && <span>{t('catalogNumbersCount', { count: it.parts.length })}</span>}
                </span>
              </button>
              <button className="btn-ghost !px-2" onClick={() => setEditing(it)} aria-label={t('editNamed', { name: it.name })}>
                <Pencil size={16} />
              </button>
              <ConfirmButton className="btn-ghost !px-2 text-red-600" label={t('deleteNamed', { name: it.name })} onConfirm={() => del.mutate(it.id)}>
                <Trash2 size={16} />
              </ConfirmButton>
            </li>
          ))}
          {(items.data ?? []).length === 0 && <EmptyRow>{t('catalogEmpty')}</EmptyRow>}
          {(items.data ?? []).length > 0 && shown.length === 0 && <EmptyRow>{t('noEquipmentFound')}</EmptyRow>}
        </ul>
      )}
      {editing && <EquipmentItemModal item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {viewing && <EquipmentViewModal item={viewing} onClose={() => setViewing(null)} />}
      {importing && <EquipmentPdfImport onClose={() => setImporting(false)} />}
    </div>
  )
}

/* ---------------- Hospitals ---------------- */

function HospitalsSettings() {
  const { t } = useTranslation('settings')
  const hospitals = useHospitals()
  const agents = useAgents()
  const hospitalAgents = useHospitalAgents()
  const del = useDeleteHospital()
  const { isAdmin } = useAuth()
  const [editing, setEditing] = useState<HospitalListItem | 'new' | null>(null)
  const [q, setQ] = useState('')

  const shown = useMemo(() => {
    const words = normalizeHe(q).split(' ').filter(Boolean)
    return (hospitals.data ?? []).filter((h) => {
      if (!words.length) return true
      const hay = normalizeHe(`${h.name} ${h.city} ${h.organization?.name ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [hospitals.data, q])

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-800">
          {t('hospitals')} <span className="text-sm font-normal text-slate-500">{hospitals.data?.length ?? 0}</span>
        </h2>
        <button className="btn-primary max-sm:w-full" onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden />
          {t('newHospital')}
        </button>
      </div>
      {(hospitals.data ?? []).length > 5 && <ListSearch value={q} onChange={setQ} label={t('hospitalSearchLabel')} placeholder={t('hospitalSearchPlaceholder')} />}
      {hospitals.isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((h) => {
            const assigned = (hospitalAgents.data ?? [])
              .filter((ha) => ha.hospital_id === h.id)
              .map((ha) => (agents.data ?? []).find((a) => a.id === ha.agent_id)?.full_name)
              .filter(Boolean)
            return (
              <li key={h.id} className="flex items-center gap-1 py-1.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800 [overflow-wrap:anywhere]">{h.name}</p>
                  <p className="text-xs text-slate-500">
                    {[h.city, h.organization?.name].filter(Boolean).join(' · ')}
                    {h.lat == null && <span className="me-1 font-medium text-amber-700">{h.city || h.organization ? ' · ' : ''}{t('noMapLocation')}</span>}
                  </p>
                  {assigned.length > 0 && <p className="text-xs text-brand-700">{t('assignedAgent', { names: assigned.join(', ') })}</p>}
                </div>
                <button className="btn-ghost !px-2" onClick={() => setEditing(h)} aria-label={t('editNamed', { name: h.name })}>
                  <Pencil size={16} />
                </button>
                {isAdmin && (
                  <ConfirmButton
                    className="btn-ghost !px-2 text-red-600"
                    label={t('deleteNamed', { name: h.name })}
                    message={t('deleteHospitalConfirm', { name: h.name })}
                    onConfirm={() => del.mutate(h.id)}
                  >
                    <Trash2 size={16} />
                  </ConfirmButton>
                )}
              </li>
            )
          })}
          {(hospitals.data ?? []).length === 0 && <EmptyRow>{t('noHospitalsYet')}</EmptyRow>}
          {(hospitals.data ?? []).length > 0 && shown.length === 0 && <EmptyRow>{t('noHospitalFound')}</EmptyRow>}
        </ul>
      )}

      {editing && <HospitalModal hospital={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function HospitalModal({ hospital, onClose }: { hospital?: HospitalListItem; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const agents = useAgents()
  const doctors = useDoctors()
  const organizations = useOrganizations()
  const roboticSystems = useRoboticSystems()
  const hospitalAgents = useHospitalAgents()
  const upsert = useUpsertHospital()
  const setAgents = useSetHospitalAgents()
  const setSystems = useSetHospitalRoboticSystems()

  const [form, setForm] = useState({
    name: hospital?.name ?? '',
    city: hospital?.city ?? '',
    sector: hospital?.sector ?? 'public',
    organization_id: hospital?.organization_id ?? '',
    address: hospital?.address ?? '',
    lat: hospital?.lat != null ? String(hospital.lat) : '',
    lng: hospital?.lng != null ? String(hospital.lng) : '',
  })
  const [agentIds, setAgentIds] = useState<string[]>([])
  const [systemIds, setSystemIds] = useState<string[]>(hospital?.hospital_robotic_systems.map((r) => r.system_id) ?? [])
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState('')

  useEffect(() => {
    if (!hospital) return
    setAgentIds((hospitalAgents.data ?? []).filter((ha) => ha.hospital_id === hospital.id).map((ha) => ha.agent_id))
  }, [hospital, hospitalAgents.data])

  const hospitalDoctors = (doctors.data ?? []).filter((d) => (hospital ? d.doctor_hospitals.some((h) => h.hospital_id === hospital.id) : false))

  async function save() {
    setError(null)
    setNameError('')
    if (!form.name.trim()) {
      setNameError(t('enterHospitalName'))
      return
    }
    try {
      const saved = await upsert.mutateAsync({
        id: hospital?.id,
        name: form.name.trim(),
        city: form.city.trim(),
        sector: form.sector,
        organization_id: form.organization_id || null,
        address: form.address.trim(),
        lat: form.lat ? Number(form.lat) : null,
        lng: form.lng ? Number(form.lng) : null,
      })
      await setAgents.mutateAsync({ hospitalId: saved.id, agentIds })
      await setSystems.mutateAsync({ hospitalId: saved.id, systemIds })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('saveFailed'))
    }
  }

  return (
    <Modal open onClose={onClose} title={hospital ? t('editHospital') : t('newHospital')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('name')} error={nameError} className="sm:col-span-2">
          <input className="input" value={form.name} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label={t('city')}>
          <input className="input" value={form.city} autoComplete="off" onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </Field>
        <Field label={t('organization')}>
          <select className="input" value={form.organization_id} onChange={(e) => setForm({ ...form, organization_id: e.target.value })}>
            <option value="">— {t('none')} —</option>
            {(organizations.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('sectorLabel')} className="sm:col-span-2">
          <select className="input" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
            {Object.entries(SECTOR_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">{t('sectorHint')}</p>
        </Field>
        <Field label={t('address')} className="sm:col-span-2">
          <input className="input" value={form.address} autoComplete="off" onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2">
          <Field label={t('latitude')}>
            <input dir="ltr" inputMode="decimal" className="input text-start" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="31.7683" />
          </Field>
          <Field label={t('longitude')}>
            <input dir="ltr" inputMode="decimal" className="input text-start" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="35.2137" />
          </Field>
        </div>
      </div>

      <div className="mt-4">
        <Field label={t('assignedAgentLabel')}>
          <MultiSelectChips
            options={(agents.data ?? []).map((a) => ({ id: a.id, label: a.full_name || a.email }))}
            selected={agentIds}
            onToggle={(id) => setAgentIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            labelOf={(o) => o.label}
          />
        </Field>
      </div>

      <div className="mt-4">
        <Field label={t('roboticsAtHospital')}>
          <MultiSelectChips
            options={roboticSystems.data ?? []}
            selected={systemIds}
            onToggle={(id) => setSystemIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            labelOf={(o) => o.name}
          />
        </Field>
      </div>

      {hospital && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          <p className="mb-2 text-sm font-medium text-slate-600">{t('caseVolumes')}</p>
          {hospitalDoctors.length === 0 ? (
            <p className="text-sm text-slate-500">{t('noDoctorsAssignedHint')}</p>
          ) : (
            <CaseVolumesEditor hospitalId={hospital.id} entityOptions={hospitalDoctors.map((d) => ({ id: d.id, label: `${d.title} ${d.name}` }))} />
          )}
        </div>
      )}

      {hospital && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          <ContactsSection hospitalId={hospital.id} />
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
        {error && (
          <p role="alert" className="basis-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <button className="btn-secondary" onClick={onClose}>
          {t('cancel')}
        </button>
        <button className="btn-primary" onClick={save} disabled={upsert.isPending || setAgents.isPending || setSystems.isPending}>
          {upsert.isPending || setAgents.isPending || setSystems.isPending ? t('saving') : t('save')}
        </button>
      </div>
    </Modal>
  )
}

/* ---------------- Contacts ---------------- */

const EMPTY_CONTACT = {
  name: '',
  role: '',
  phone: '',
  office_phone: '',
  email: '',
  notes: '',
  hospital_id: '',
  doctor_id: '',
}
type ContactDraft = typeof EMPTY_CONTACT & { id?: string }

function ContactsSettings() {
  const { t } = useTranslation('settings')
  const contacts = useContacts()
  const hospitals = useHospitals()
  const doctors = useDoctors()
  const upsert = useUpsertContact()
  const del = useDeleteContact()
  const [importing, setImporting] = useState(false)
  const [draft, setDraft] = useState<ContactDraft | null>(null)
  const [q, setQ] = useState('')

  const hospitalName = (id: string | null) => hospitals.data?.find((h) => h.id === id)?.name
  const doctorName = (id: string | null) => {
    const d = doctors.data?.find((x) => x.id === id)
    return d ? `${d.title} ${d.name}` : undefined
  }

  const shown = useMemo(() => {
    const words = normalizeHe(q).split(' ').filter(Boolean)
    return (contacts.data ?? []).filter((c) => {
      if (!words.length) return true
      const hay = normalizeHe(`${c.name} ${c.role} ${c.phone} ${c.office_phone} ${c.email} ${hospitals.data?.find((h) => h.id === c.hospital_id)?.name ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [contacts.data, hospitals.data, q])

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-800">
          {t('contacts')} <span className="text-sm font-normal text-slate-500">{contacts.data?.length ?? 0}</span>
        </h2>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <button className="btn-secondary" onClick={() => setImporting(true)}>
            <BookUser size={16} aria-hidden />
            {t('importFromPhone')}
          </button>
          <button className="btn-primary" onClick={() => setDraft({ ...EMPTY_CONTACT })}>
            <Plus size={16} aria-hidden />
            {t('newContact')}
          </button>
        </div>
      </div>
      <p className="text-sm text-slate-600">
        {t('contactsHintPrefix')} <b>{t('contactsHintHospital')}</b> {t('contactsHintMiddle')} <b>{t('contactsHintDoctor')}</b> {t('contactsHintSuffix')}
      </p>
      {(contacts.data ?? []).length > 5 && <ListSearch value={q} onChange={setQ} label={t('contactSearchLabel')} placeholder={t('contactSearchPlaceholder')} />}

      {contacts.isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((c) => {
            const where = [hospitalName(c.hospital_id), doctorName(c.doctor_id)].filter(Boolean).join(' · ')
            return (
              <li key={c.id} className="flex items-center gap-1 py-1.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800 [overflow-wrap:anywhere]">
                    {c.name}
                    {c.role && <span className="me-2 text-xs font-normal text-slate-500">{c.role}</span>}
                  </p>
                  {where && <p className="text-xs text-slate-500">{where}</p>}
                  <p className="flex flex-wrap gap-x-3 text-xs text-slate-600" dir="ltr">
                    {c.phone && <a href={`tel:${c.phone}`} className="inline-flex min-h-[32px] items-center">{c.phone}</a>}
                    {c.office_phone && <a href={`tel:${c.office_phone}`} className="inline-flex min-h-[32px] items-center">{c.office_phone}</a>}
                    {c.email && (
                      <a href={`mailto:${c.email}`} className="inline-flex min-h-[32px] items-center [overflow-wrap:anywhere]">
                        {c.email}
                      </a>
                    )}
                    {!c.phone && !c.office_phone && !c.email && <span className="text-slate-500">—</span>}
                  </p>
                </div>
                <button
                  className="btn-ghost !px-2"
                  onClick={() =>
                    setDraft({
                      id: c.id,
                      name: c.name,
                      role: c.role,
                      phone: c.phone,
                      office_phone: c.office_phone,
                      email: c.email,
                      notes: c.notes,
                      hospital_id: c.hospital_id ?? '',
                      doctor_id: c.doctor_id ?? '',
                    })
                  }
                  aria-label={t('editNamed', { name: c.name })}
                >
                  <Pencil size={16} />
                </button>
                <ConfirmButton className="btn-ghost !px-2 text-red-600" label={t('deleteNamed', { name: c.name })} onConfirm={() => del.mutate(c.id)}>
                  <Trash2 size={16} />
                </ConfirmButton>
              </li>
            )
          })}
          {(contacts.data ?? []).length === 0 && <EmptyRow>{t('noContactsHint')}</EmptyRow>}
          {(contacts.data ?? []).length > 0 && shown.length === 0 && <EmptyRow>{t('noContactFound')}</EmptyRow>}
        </ul>
      )}
      {draft && (
        <ContactModal
          draft={draft}
          setDraft={setDraft}
          hospitals={hospitals.data ?? []}
          doctors={doctors.data ?? []}
          saving={upsert.isPending}
          onClose={() => setDraft(null)}
          onSave={async () => {
            if (!draft.name.trim()) return
            await upsert.mutateAsync({
              id: draft.id,
              name: draft.name.trim(),
              role: draft.role,
              phone: draft.phone,
              office_phone: draft.office_phone,
              email: draft.email,
              notes: draft.notes,
              hospital_id: draft.hospital_id || null,
              doctor_id: draft.doctor_id || null,
            })
            setDraft(null)
          }}
        />
      )}
      {importing && <SmartContactImport onClose={() => setImporting(false)} />}
    </div>
  )
}

/** add / edit one contact: a dialog, so that the form is in front of the user wherever in the list the contact was */
function ContactModal({
  draft,
  setDraft,
  hospitals,
  doctors,
  saving,
  onClose,
  onSave,
}: {
  draft: ContactDraft
  setDraft: (d: ContactDraft) => void
  hospitals: { id: string; name: string }[]
  doctors: { id: string; title: string; name: string }[]
  saving: boolean
  onClose: () => void
  onSave: () => Promise<void>
}) {
  const { t } = useTranslation('settings')
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')
  return (
    <Modal open onClose={onClose} title={draft.id ? t('editContact') : t('newContact')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ImportContactButton
            onPick={(c) =>
              setDraft({
                ...draft,
                name: draft.name || c.name,
                phone: c.phone || draft.phone,
                email: c.email || draft.email,
              })
            }
          />
        </div>
        <Field label={t('name')} error={nameError}>
          <input className="input" autoComplete="off" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label={t('role')}>
          <input className="input" list="settings-contact-roles" placeholder={t('rolePlaceholder')} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} />
          <datalist id="settings-contact-roles">
            {CONTACT_ROLES.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field>
        <Field label={t('phone')}>
          <input dir="ltr" type="tel" inputMode="tel" autoComplete="off" className="input text-start" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
        </Field>
        <Field label={t('officePhone')}>
          <input dir="ltr" type="tel" inputMode="tel" autoComplete="off" className="input text-start" value={draft.office_phone} onChange={(e) => setDraft({ ...draft, office_phone: e.target.value })} />
        </Field>
        <Field label={t('email')} className="sm:col-span-2">
          <input dir="ltr" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" className="input text-start" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        </Field>
        <Field label={t('linkToHospital')}>
          <select className="input" value={draft.hospital_id} onChange={(e) => setDraft({ ...draft, hospital_id: e.target.value })}>
            <option value="">— {t('none')} —</option>
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('linkToDoctor')}>
          <select className="input" value={draft.doctor_id} onChange={(e) => setDraft({ ...draft, doctor_id: e.target.value })}>
            <option value="">— {t('none')} —</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} {d.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('notes')} className="sm:col-span-2">
          <input className="input" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
        {error && (
          <p role="alert" className="basis-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <button className="btn-secondary" onClick={onClose}>
          {t('cancel')}
        </button>
        <button
          className="btn-primary"
          disabled={saving}
          onClick={async () => {
            setError('')
            if (!draft.name.trim()) return setNameError(t('enterName'))
            setNameError('')
            try {
              await onSave()
            } catch (e) {
              setError(e instanceof Error ? e.message : t('saveFailed'))
            }
          }}
        >
          {saving ? t('saving') : t('save')}
        </button>
      </div>
    </Modal>
  )
}

/* ---------------- shared row ---------------- */

function Row({
  label,
  onRename,
  onDelete,
  extra,
}: {
  label: string
  onRename: (v: string) => void
  onDelete: () => void
  extra?: React.ReactNode
}) {
  const { t } = useTranslation('settings')
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(label)

  function done() {
    if (value.trim()) onRename(value.trim())
    setEditing(false)
  }
  function cancel() {
    setValue(label)
    setEditing(false)
  }

  return (
    <li className="py-1.5 text-sm">
      {editing ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            done()
          }}
        >
          <input
            className="input basis-full sm:max-w-xs sm:basis-auto sm:flex-1"
            aria-label={t('renameInPlaceOf', { label })}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && cancel()}
            enterKeyHint="done"
            autoFocus
          />
          <button className="btn-primary flex-1 sm:flex-none">
            <Check size={16} aria-hidden />
            {t('save')}
          </button>
          <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={cancel}>
            {t('cancel')}
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-1">
          <span className="min-w-0 flex-1 py-1 font-medium text-slate-800 [overflow-wrap:anywhere]">{label}</span>
          <button className="btn-ghost !px-2" onClick={() => setEditing(true)} aria-label={t('renameNamed', { label })}>
            <Pencil size={16} />
          </button>
          <ConfirmButton className="btn-ghost !px-2 text-red-600" label={t('deleteNamed', { name: label })} onConfirm={onDelete}>
            <Trash2 size={16} />
          </ConfirmButton>
        </div>
      )}
      {extra && !editing && <div className="mt-1">{extra}</div>}
    </li>
  )
}
