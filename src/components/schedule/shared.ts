import type { PlannedSurgery } from '../../lib/plannedSurgeries'
import type { TaskRow } from '../../lib/types'

export type Kind = 'meeting' | 'surgery' | 'ct' | 'rescan' | 'followup' | 'task'

/** one thing on the calendar, whatever it came from */
export type Item = {
  id: string
  date: string
  /** "HH:mm", empty for something that has a day but no hour (it goes to the all-day row) */
  time: string
  durationMin?: number
  kind: Kind
  title: string
  sub: string
  /** the page it opens (empty when it opens a form instead) */
  to: string
  /** a surgery entered by hand: opens the quick-entry form */
  surgery?: PlannedSurgery
  /** every entry that was added up into this line (a line can stand for several rows of the same surgeon, hospital, day and type) */
  group?: PlannedSurgery[]
  /** a task: opens the task form */
  task?: TaskRow
  muted?: boolean
  agentIds: string[]
}

// label is an i18n key in the "roster" namespace ("kind_meeting", "kind_surgery", ...) - translate it with t(`kind_${kind}`)
export const KINDS: Record<Kind, { label: string; chip: string; dot: string }> = {
  meeting: { label: 'kind_meeting', chip: 'border-brand-200 bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  surgery: { label: 'kind_surgery', chip: 'border-violet-200 bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
  ct: { label: 'kind_ct', chip: 'border-sky-200 bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  rescan: { label: 'kind_rescan', chip: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  followup: { label: 'kind_followup', chip: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  task: { label: 'kind_task', chip: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
}

// i18n keys in the "roster" namespace ("day_sun".."day_sat") - translate with t(`day_${DAY_KEYS[i]}`)
export const DAY_NAMES = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']
