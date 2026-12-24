import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { CalendarPlus, ExternalLink, Pencil } from 'lucide-react'
import { downloadIcs, type CalEvent } from '../../lib/scanExport'
import { formatDate } from '../../lib/utils'
import { Modal } from '../ui'
import { KINDS, type Item } from './shared'

/** a calendar item as an appointment file Outlook opens (a single event, the user's own timezone) */
export function itemToCalEvent(it: Item, t: TFunction): CalEvent {
  return { uid: it.id, title: `${t(KINDS[it.kind].label)}: ${it.title}`, date: it.date, time: it.time || null, durationMin: it.durationMin ?? 60, location: it.sub, description: it.sub }
}

export function addToOutlook(it: Item, t: TFunction) {
  downloadIcs([itemToCalEvent(it, t)], `${t(KINDS[it.kind].label)}-${it.date}.ics`)
}

/** what is behind an event on the calendar: its details, a way to open it and "add to Outlook" */
export function EventSheet({ item, onClose, onEdit }: { item: Item; onClose: () => void; onEdit: (item: Item) => void }) {
  const { t } = useTranslation('roster')
  const opensForm = !!item.surgery || !!item.task
  return (
    <Modal open onClose={onClose} title={`${t(KINDS[item.kind].label)}${item.muted ? ` · ${t('done')}` : ''}`} size="md">
      <div className="space-y-3">
        <div>
          <p dir="auto" className="text-base font-semibold text-slate-800 [overflow-wrap:anywhere]">
            {item.title}
          </p>
          <p className="text-sm text-slate-600">
            {formatDate(item.date)}
            {item.time ? (
              <>
                {' · '}
                <span dir="ltr">{item.time}</span>
              </>
            ) : (
              ` · ${t('allDay')}`
            )}
          </p>
          {item.sub && (
            <p dir="auto" className="mt-1 text-sm text-slate-600 [overflow-wrap:anywhere]">
              {item.sub}
            </p>
          )}
        </div>
        {item.group && item.group.length > 1 && (
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">{t('groupedRecords', { count: item.group.length })}</p>
            <ul className="space-y-1">
              {item.group.map((g) => (
                <li key={g.id}>
                  <button type="button" className="btn-secondary w-full justify-between" onClick={() => onEdit({ ...item, surgery: g })}>
                    <span dir="auto">
                      {g.cases} × {g.procedure || t('surgery')}
                      {g.surgery_time ? ` · ${g.surgery_time.slice(0, 5)}` : ''}
                      {g.agent ? ` · ${g.agent.full_name}` : ''}
                    </span>
                    <Pencil size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {opensForm ? (
            <button type="button" className="btn-primary" onClick={() => onEdit(item)}>
              <Pencil size={16} aria-hidden /> {t('edit')}
            </button>
          ) : (
            <Link to={item.to} className="btn-primary" onClick={onClose}>
              <ExternalLink size={16} aria-hidden /> {t('open')}
            </Link>
          )}
          <button type="button" className="btn-secondary" onClick={() => addToOutlook(item, t)}>
            <CalendarPlus size={16} aria-hidden /> {t('addToOutlook')}
          </button>
        </div>
        <p className="text-xs text-slate-500">{t('outlookFileNote')}</p>
      </div>
    </Modal>
  )
}
