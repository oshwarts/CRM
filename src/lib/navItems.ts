import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  CalendarRange,
  Users2,
  FolderKanban,
  GraduationCap,
  Activity,
  Workflow,
  LifeBuoy,
  Home,
  ListChecks,
  Map as MapIcon,
  ScanLine,
  Settings,
  Stethoscope,
  Swords,
  UserCheck,
  Users as UsersIcon,
} from 'lucide-react'

// every page of the menu; the grouping and the favourites are in menuConfig and the per-device settings.
// label/short are keys into i18n/locales/{he,en}/nav.json (<key> and <key>_short) - use the t('nav:<key>')
// / t('nav:<key>_short') pattern wherever these are shown, never the key itself.
export const NAV = [
  { to: '/', label: 'home', short: 'home_short', icon: Home, end: true },
  { to: '/activity', label: 'activity', short: 'activity_short', icon: Activity, end: false },
  { to: '/now', label: 'now', short: 'now_short', icon: AlertTriangle, end: false },
  { to: '/doctors', label: 'doctors', short: 'doctors_short', icon: Stethoscope, end: false },
  { to: '/tasks', label: 'tasks', short: 'tasks_short', icon: ListChecks, end: false },
  { to: '/projects', label: 'projects', short: 'projects_short', icon: FolderKanban, end: false },
  { to: '/processes', label: 'processes', short: 'processes_short', icon: Workflow, end: false },
  { to: '/schedule', label: 'schedule', short: 'schedule_short', icon: CalendarRange, end: false },
  { to: '/roster', label: 'roster', short: 'roster_short', icon: Users2, end: false },
  { to: '/meetings', label: 'meetings', short: 'meetings_short', icon: CalendarDays, end: false },
  { to: '/map', label: 'map', short: 'map_short', icon: MapIcon, end: false },
  { to: '/scans', label: 'scans', short: 'scans_short', icon: ScanLine, end: false },
  { to: '/info', label: 'info', short: 'info_short', icon: BookOpen, end: false },
  { to: '/learn', label: 'learn', short: 'learn_short', icon: GraduationCap, end: false },
  { to: '/consumables', label: 'consumables', short: 'consumables_short', icon: Boxes, end: false },
  { to: '/competitors', label: 'competitors', short: 'competitors_short', icon: Swords, end: false },
  { to: '/reports', label: 'reports', short: 'reports_short', icon: BarChart3, end: false },
  { to: '/help', label: 'help', short: 'help_short', icon: LifeBuoy, end: false },
  { to: '/settings', label: 'settings', short: 'settings_short', icon: Settings, end: false, adminOnly: true },
  { to: '/agents', label: 'agents', short: 'agents_short', icon: UserCheck, end: false, adminOnly: true },
  { to: '/users', label: 'users', short: 'users_short', icon: UsersIcon, end: false, adminOnly: true },
]

// shown at the top of the menu until the person picks their own (the star next to an item)
export const DEFAULT_FAVORITES = ['/doctors', '/tasks', '/meetings', '/projects', '/map', '/info', '/learn']
