import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, GraduationCap, Lock, Plus, Repeat, Route, Settings2 } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import { bestPercent, useApprove, useCanEditLearning, useLearnAttempts, useLearnProgress, useLearnTopics, usePendingApprovals, useSaveTopic, useTracks } from '../lib/learnApi'
import { TrackManager } from '../components/TrackManager'
import { LearnStats } from '../components/LearnStats'
import { EmptyState, ErrorState, Field, Modal, Spinner } from '../components/ui'
import { classNames, todayISO } from '../lib/utils'

/** the learning module: my tracks, the spaced-repetition review, and all topics */
export default function Learn() {
  const { t } = useTranslation('learn')
  const AUDIENCE: Record<string, string> = { new: t('audienceNew'), veteran: t('audienceVeteran'), all: '' }
  const { user, isAdmin } = useAuth()
  const canEdit = useCanEditLearning()
  const topics = useLearnTopics()
  const tracks = useTracks()
  const progress = useLearnProgress(user?.id)
  const attempts = useLearnAttempts(user?.id)
  const pending = usePendingApprovals(canEdit)
  const approve = useApprove()
  const save = useSaveTopic()
  const [adding, setAdding] = useState(false)
  const [managing, setManaging] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  if (topics.isLoading) return <Spinner />
  if (topics.error && !topics.data) return <ErrorState error={topics.error} />

  const today = todayISO()
  const topicOf = (id: string) => (topics.data ?? []).find((t) => t.id === id)
  const best = bestPercent(attempts.data ?? [])
  const due = (progress.data ?? []).filter((p) => p.due_on <= today && (p.correct_count > 0 || p.wrong_count > 0)).length
  const waiting = pending.data ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-brand-800 sm:text-3xl">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#00326d] text-white"><GraduationCap size={20} /></span>
            {t('pageTitle')}
          </h1>
          <p className="text-sm text-slate-500">{t('pageSubtitle')}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <button className="btn-secondary" onClick={() => setManaging(true)}>
              <Settings2 size={15} /> {t('tracks')}
            </button>
          )}
          {canEdit && (
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Plus size={16} /> {t('newTopic')}
            </button>
          )}
        </div>
      </div>

      {due > 0 && (
        <Link to="/learn/review" className="card flex flex-col gap-3 border-brand-300 bg-brand-50/50 p-4 transition hover:bg-brand-50 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-3">
            <Repeat size={22} className="mt-0.5 shrink-0 text-brand-600" aria-hidden="true" />
            <span>
              <span className="block font-semibold text-slate-800">{t('dueToday', { count: due })}</span>
              <span className="block text-xs text-slate-600">{t('dueHint')}</span>
            </span>
          </span>
          <span className="btn-primary w-full sm:w-auto">{t('startReview')}</span>
        </Link>
      )}

      <LearnStats />

      {canEdit && waiting.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-amber-900">{t('waitingApproval', { count: waiting.length })}</p>
            {isAdmin && (
              <button className="btn-primary !bg-[#17805a] hover:!bg-[#126a4a]" disabled={approve.isPending} onClick={() => approve.mutate(waiting)}>
                <Check size={15} /> {t('approveAll')}
              </button>
            )}
          </div>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {waiting.slice(0, 8).map((w) => (
              <li key={`${w.table}-${w.id}`} className="flex items-center justify-between gap-2">
                <Link to={`/learn/${w.topic_id}`} dir="auto" className="min-w-0 flex-1 truncate py-1 hover:underline">
                  {topicOf(w.topic_id)?.title}: {w.label}
                </Link>
                {isAdmin && (
                  <button className="btn-secondary !px-3 !py-1 text-xs" onClick={() => approve.mutate([w])}>
                    {t('approve')}
                  </button>
                )}
              </li>
            ))}
            {waiting.length > 8 && <li className="text-xs text-amber-700">{t('andMore', { count: waiting.length - 8 })}</li>}
          </ul>
        </div>
      )}

      {(tracks.data ?? [])
        .filter((tr) => tr.items.length > 0)
        .map((tr) => {
          let blocked = false
          const doneCount = tr.items.filter((i) => (best.get(i.topic_id) ?? -1) >= i.pass_pct).length
          return (
            <section key={tr.id} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold text-brand-800">
                  <Route size={16} className="text-brand-500" />
                  {tr.title}
                  {AUDIENCE[tr.audience] && <span className="chip border-slate-200 bg-slate-50 !px-2 !py-0 text-[11px] text-slate-500">{AUDIENCE[tr.audience]}</span>}
                </h2>
                <span className="text-xs text-slate-500">
                  {t('stepsCompleted', { done: doneCount, total: tr.items.length })}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-500" style={{ width: `${(doneCount / tr.items.length) * 100}%` }} />
              </div>
              <ol className="space-y-2">
                {tr.items.map((it, i) => {
                  const topic = topicOf(it.topic_id)
                  const score = best.get(it.topic_id)
                  const passed = score !== undefined && score >= it.pass_pct
                  const locked = blocked
                  if (!passed) blocked = true
                  const body = (
                    <>
                      <span className={classNames('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold', passed ? 'bg-emerald-100 text-emerald-700' : locked ? 'bg-slate-100 text-slate-400' : 'bg-brand-100 text-brand-700')}>
                        {passed ? <Check size={14} /> : locked ? <Lock size={13} /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block break-words font-medium text-slate-800">{topic?.title ?? '—'}</span>
                        <span className="block text-xs text-slate-600">
                          {passed ? t('passedWithScore', { score }) : locked ? t('unlocksAfterPrevious') : score !== undefined ? t('lastScoreHigh', { score, required: it.pass_pct }) : t('finalExamRequired', { required: it.pass_pct })}
                        </span>
                      </span>
                    </>
                  )
                  return (
                    <li key={it.id}>
                      {locked ? (
                        <div className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 p-2.5">{body}</div>
                      ) : (
                        <Link to={`/learn/${it.topic_id}`} className={classNames('flex items-center gap-3 rounded-lg border p-2.5 transition hover:border-brand-300', passed ? 'border-emerald-100 bg-emerald-50/40' : 'border-brand-200 bg-white')}>
                          {body}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        })}

      <section className="space-y-2">
        <h2 className="font-semibold text-brand-800">{t('allTopics')}</h2>
        {(topics.data ?? []).length === 0 ? (
          <EmptyState title={t('noTopics')} hint={canEdit ? t('noTopicsHintEdit') : t('noTopicsHintView')} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(topics.data ?? []).map((tp) => {
              const known = (progress.data ?? []).filter((p) => p.topic_id === tp.id && p.known).length
              const pct = tp.cards ? Math.round((known / tp.cards) * 100) : 0
              return (
                <li key={tp.id}>
                  <Link to={`/learn/${tp.id}`} className="card block p-4 transition hover:border-brand-300">
                    <p dir="auto" className="break-words font-semibold text-slate-800">{tp.title}</p>
                    {tp.description && <p dir="auto" className="break-words text-xs text-slate-500">{tp.description}</p>}
                    <p className="mt-2 text-xs text-slate-500">
                      {t('questionsCount', { count: tp.cards })} {tp.cards > 0 && t('knownCount', { count: known, pct })}
                      {best.get(tp.id) !== undefined && t('examScore', { score: best.get(tp.id) })}
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <Modal open={adding} onClose={() => setAdding(false)} title={t('newTopic')} size="md">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ title, description, sort: (topics.data ?? []).length }, { onSuccess: () => { setAdding(false); setTitle(''); setDescription('') } })
          }}
        >
          <Field label={t('fieldTopicName')}>
            <input className="input" required dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t('fieldShortDescription')}>
            <input className="input" dir="auto" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>
              {t('cancel')}
            </button>
            <button className="btn-primary" disabled={!title.trim() || save.isPending}>
              {t('create')}
            </button>
          </div>
        </form>
      </Modal>
      {managing && <TrackManager onClose={() => setManaging(false)} />}
    </div>
  )
}
