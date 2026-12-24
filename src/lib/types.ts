import type { Tables } from './database.types'
import type { TFunction } from 'i18next'

export type Profile = Tables<'profiles'>
export type Company = Tables<'companies'>
export type Hospital = Tables<'hospitals'>
export type Procedure = Tables<'procedures'>
export type Doctor = Tables<'doctors'>
export type PreopPlan = Tables<'doctor_preop_plans'>
export type Meeting = Tables<'meetings'>
export type MeetingTask = Tables<'meeting_tasks'>
export type TaskSubtask = Tables<'task_subtasks'>
export type CompetitorIntel = Tables<'competitor_intel'>
export type CompetitorIntelRow = CompetitorIntel & {
  doctor: Pick<Doctor, 'id' | 'name' | 'title'> | null
  hospital: Pick<Hospital, 'id' | 'name'> | null
  /** the meeting this record was written in (its competitor activity) */
  meeting?: { id: string; subject: string } | null
}
export type Competitor = Tables<'competitors'>
export type AuditEntry = Tables<'audit_log'>
/** a task with everything the tasks page shows */
export type AgentGoal = Tables<'agent_goals'>
export type AgentReview = Tables<'agent_reviews'>
export type AgentNote = Tables<'agent_notes'>
export type AgentTraining = Tables<'agent_training'>
export type TrainingStage = Tables<'training_stages'>
export type LearnTopic = Tables<'learn_topics'>
export type LearnCard = Tables<'learn_cards'>
export type LearnProgress = Tables<'learn_progress'>
export type LearnAttempt = Tables<'learn_attempts'>
export type LearnLesson = Tables<'learn_lessons'>
export type LearnCase = Omit<Tables<'learn_cases'>, 'options'> & { options: string[] }
export type LearnTrack = Tables<'learn_tracks'>
export type LearnDaily = Tables<'learn_daily'>
export type LearnSequence = Tables<'learn_sequences'>
export type LearnTrackItem = Tables<'learn_track_items'>
export type Project = Tables<'projects'>
export type ProjectArea = Tables<'project_areas'>
export type ProjectUpdate = Tables<'project_updates'>
export type ProjectFile = Tables<'project_files'>
export type ProjectWithRelations = Project & {
  hospital: Pick<Hospital, 'id' | 'name'> | null
  owner: Pick<Profile, 'id' | 'full_name'> | null
  areas: ProjectArea[]
}
export type TaskRow = MeetingTask & {
  project: { id: string; name: string } | null
  area: { id: string; name: string } | null
  contact: { id: string; name: string; role: string; phone: string; office_phone: string; email: string } | null
  coordinator: { id: string; name: string; role: string; phone: string; office_phone: string; email: string } | null
  subtasks: TaskSubtask[]
  doctor: Pick<Doctor, 'id' | 'name' | 'title'> | null
  hospital: Pick<Hospital, 'id' | 'name'> | null
  assignee: Pick<Profile, 'id' | 'full_name'> | null
  meeting: { id: string; subject: string } | null
}
export type Contact = Tables<'contacts'>
export type RosterAvailabilityRow = Tables<'agent_availability'>
export type RosterAssignmentRow = Tables<'schedule_assignments'>
export type RosterWeek = Tables<'roster_weeks'>
export type RosterNotification = Tables<'roster_notifications'>
export type CaseVolume = Tables<'case_volumes'>
export type Organization = Tables<'organizations'>
export type RoboticSystem = Tables<'robotic_systems'>
export type ImplantOption = Tables<'implant_options'>
export type ImplantField = Tables<'implant_fields'>
export type PatientScan = Tables<'patient_scans'>

export type ConsumableItem = Tables<'consumable_items'>
export type ConsumableMinimum = Tables<'consumable_minimums'>
export type ConsumableCount = Tables<'consumable_counts'>
export type ConsumableCountLine = Tables<'consumable_count_lines'>

export type ConsumableCountRow = ConsumableCount & {
  counter: { full_name: string; email: string } | null
  lines: ConsumableCountLine[]
}

export type PatientScanRow = PatientScan & {
  hospital: Pick<Hospital, 'id' | 'name'> | null
  surgeon: Pick<Doctor, 'id' | 'name' | 'title'> | null
}

export const SCAN_PROCEDURE_LABELS: Record<string, string> = {
  knee: 'ברך',
  uni: 'יוני',
  hip: 'ירך',
}
/** surgery-procedure-type labels, translated (the stored value is always the English code) */
export const scanProcedureLabelsOf = (t: TFunction): Record<string, string> => ({
  knee: t('common:procedureKnee'),
  uni: t('common:procedureUni'),
  hip: t('common:procedureHip'),
})

export const SCAN_STATUS_LABELS: Record<string, string> = {
  planned: 'מתוכנן',
  done: 'בוצע',
  postponed: 'נדחה',
  cancelled: 'בוטל',
}

export const HEALTH_FUNDS = ['מכבי', 'כללית', 'לאומית', 'מאוחדת'] as const

/** procedure_type -> the MAKO procedure name used in case_volumes */
export const SCAN_PROCEDURE_TO_NAME: Record<string, string> = {
  knee: 'החלפת ברך – MAKO',
  uni: 'החלפת ברך חלקית (יוני) – MAKO',
  hip: 'החלפת ירך – MAKO',
}

// implant fields shown per procedure type; each maps to an implant_options category
export const IMPLANT_FIELDS: Record<
  string,
  { key: string; label: string; category: string }[]
> = {
  knee: [
    { key: 'type', label: 'סוג (CR/CS/PS)', category: 'knee_type' },
    { key: 'femur', label: 'Femur', category: 'knee_femur' },
    { key: 'tibia', label: 'Tibia', category: 'knee_tibia' },
    { key: 'insert', label: 'Insert', category: 'knee_insert' },
  ],
  uni: [
    { key: 'type', label: 'סוג (Onlay/Inlay)', category: 'uni_type' },
    { key: 'uni_femur', label: 'UNI Femur', category: 'uni_femur' },
    { key: 'uni_tibia', label: 'UNI Tibia', category: 'uni_tibia' },
    { key: 'uni_insert', label: 'Insert', category: 'uni_insert' },
    { key: 'uni_side', label: 'צד', category: 'uni_side' },
  ],
  hip: [
    { key: 'bearing', label: 'משטח נשיאה', category: 'hip_bearing' },
    { key: 'cup', label: 'Cup', category: 'hip_cup' },
    { key: 'stem', label: 'Stem', category: 'hip_stem' },
    { key: 'head', label: 'Head', category: 'hip_head' },
    { key: 'neck', label: 'Neck', category: 'hip_neck' },
    { key: 'mps', label: 'MPS', category: 'mps' },
  ],
}
export type EquipmentItem = Tables<'equipment_items'>
/** one picture of an equipment item: where it is stored and what it shows ("upper tray") */
export type EquipmentImage = { path: string; label: string }
/** the pictures of an item (older rows only have image_path) */
export function itemImages(item: Pick<EquipmentItem, 'images' | 'image_path'>): EquipmentImage[] {
  const raw = Array.isArray(item.images) ? (item.images as unknown[]) : []
  const list = raw
    .map((x) => (x && typeof x === 'object' ? (x as Partial<EquipmentImage>) : null))
    .filter((x): x is EquipmentImage => !!x && typeof x.path === 'string' && x.path !== '')
    .map((x) => ({ path: x.path, label: typeof x.label === 'string' ? x.label : '' }))
  return list.length ? list : item.image_path ? [{ path: item.image_path, label: '' }] : []
}

export type EquipmentItemPart = Tables<'equipment_item_parts'>
export type EquipmentItemWithCompany = EquipmentItem & {
  company: Pick<Company, 'id' | 'name'> | null
  parts: EquipmentItemPart[]
}

export type DoctorProcedureEquipmentRow = Tables<'doctor_procedure_equipment'> & {
  item: EquipmentItemWithCompany | null
  procedure: Pick<Procedure, 'id' | 'name'> | null
}

export const CURRENT_YEAR = new Date().getFullYear()
export const YEAR_OPTIONS = [0, 1, 2, 3, 4].map((n) => CURRENT_YEAR - n)

export const PIPELINE_STAGES = [
  'זיהוי ראשוני',
  'יצירת קשר',
  'פגישת היכרות',
  'הדגמת מוצר',
  'ניתוח ניסיון',
  'משא ומתן',
  'סגירה / הפיכה ללקוח',
] as const

export type CaseVolumeRow = CaseVolume & {
  doctor: Pick<Doctor, 'id' | 'name' | 'title'> | null
  hospital: Pick<Hospital, 'id' | 'name' | 'city'> | null
  procedure: Pick<Procedure, 'id' | 'name' | 'category'> | null
  company: Pick<Company, 'id' | 'name'> | null
}

export const CONTACT_ROLES = [
  'מזכירת רופא',
  'מזכירה רפואית',
  'אחות ראשית',
  'אחות אחראית',
  'אחות חדר ניתוח',
  'אח חדר ניתוח',
  'מכון דימות',
  'מנהל רכש',
  'טכנאי / מהנדס',
  'מנהל מחלקה',
  'רכזת ניתוחים',
  'אחר',
] as const

export type HospitalWithOrg = Hospital & {
  organization: Organization | null
}

export type HospitalListItem = Hospital & {
  organization: Organization | null
  hospital_robotic_systems: { system_id: string }[]
}

export type DoctorHospitalLink = Tables<'doctor_hospitals'> & {
  hospital: HospitalWithOrg | null
}

export type PreopPlanWithProcedure = PreopPlan & {
  procedure: Procedure | null
}

export type DoctorWithRelations = Doctor & {
  doctor_companies: { company: Company | null }[]
  doctor_hospitals: DoctorHospitalLink[]
  doctor_procedures: { procedure: Procedure | null }[]
  doctor_preop_plans: PreopPlanWithProcedure[]
  doctor_robotic_systems: { system: RoboticSystem | null }[]
}

export type DoctorListItem = Doctor & {
  doctor_companies: { company_id: string }[]
  doctor_hospitals: { hospital_id: string; hospital: Hospital | null }[]
  doctor_procedures: { procedure_id: string }[]
  doctor_robotic_systems: { system_id: string }[]
}

export type MeetingWithRelations = Meeting & {
  responsible_agent: Pick<Profile, 'id' | 'full_name'> | null
  meeting_doctors: { doctor: Pick<Doctor, 'id' | 'name' | 'title'> | null }[]
  meeting_contacts: { contact: Pick<Contact, 'id' | 'name' | 'role' | 'hospital_id'> | null }[]
  meeting_agents: { agent: Pick<Profile, 'id' | 'full_name' | 'role'> | null }[]
  hospital: Pick<Hospital, 'id' | 'name'> | null
  meeting_tasks: MeetingTask[]
}

export const TITLES = ['דוקטור', 'פרופסור', 'מר', 'גברת'] as const
/** the doctor-title options offered when adding/editing a doctor, translated (the stored value is whichever option is picked, same as any free-typed field) */
export const titlesOf = (t: TFunction): readonly string[] => [t('common:titleDoctor'), t('common:titleProfessor'), t('common:titleMr'), t('common:titleMs')]

export const DOCTOR_STATUS_LABELS: Record<string, string> = {
  client: 'לקוח',
  potential: 'פוטנציאלי',
  lost: 'לא רלוונטי',
}
/** doctor-status labels, translated (the stored value is always the English code: client/potential/lost) */
export const doctorStatusLabelsOf = (t: TFunction): Record<string, string> => ({
  client: t('common:doctorStatusClient'),
  potential: t('common:doctorStatusPotential'),
  lost: t('common:doctorStatusLost'),
})

export const MEETING_STATUS_LABELS: Record<string, string> = {
  scheduled: 'מתוכננת',
  done: 'בוצעה',
  cancelled: 'בוטלה',
  needs_followup: 'דורשת מעקב',
}
/** meeting-status labels, translated (the stored value is always the English code) */
export const meetingStatusLabelsOf = (t: TFunction): Record<string, string> => ({
  scheduled: t('common:meetingStatusScheduled'),
  done: t('common:meetingStatusDone'),
  cancelled: t('common:meetingStatusCancelled'),
  needs_followup: t('common:meetingStatusNeedsFollowup'),
})

export const PROCEDURE_CATEGORY_LABELS: Record<string, string> = {
  knee: 'ברך',
  hip: 'ירך',
  shoulder: 'כתף',
  spine: 'עמוד שדרה',
  other: 'אחר',
}

export const SECTOR_LABELS: Record<string, string> = {
  public: 'ציבורי',
  private: 'פרטי',
}
/** hospital-sector labels, translated (the stored value is always the English code: public/private) */
export const sectorLabelsOf = (t: TFunction): Record<string, string> => ({
  public: t('common:sectorPublic'),
  private: t('common:sectorPrivate'),
})

export type TemplateStage = Tables<'procedure_template_stages'>
export type CourseItem = Tables<'doctor_course_items'>
export type CourseStage = Tables<'doctor_course_stages'> & { items: CourseItem[] }
export type SurgicalCourse = Tables<'doctor_surgical_courses'> & {
  procedure: Pick<Procedure, 'id' | 'name'> | null
  stages: CourseStage[]
}

export type InfoCategory = Tables<'info_categories'>
export type InfoDocument = Tables<'info_documents'> & {
  category: Pick<InfoCategory, 'id' | 'name'> | null
  procedures: { procedure_id: string }[]
  uploader: { full_name: string } | null
}
