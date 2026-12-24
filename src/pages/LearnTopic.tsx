import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, FileUp, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import {
  useCanEditLearning,
  useDeleteCard,
  useDeleteTopic,
  useLearnAttempts,
  useLearnCards,
  useLearnProgress,
  useLearnTopics,
  useResetProgress,
  useLessons,
  useSaveTopic,
  useTracks,
} from '../lib/learnApi'
import type { LearnCard } from '../lib/types'
import { FlashStudy, QuizStudy } from '../components/LearnStudy'
import { LearnImport } from '../components/LearnImport'
import { LearnImage } from '../components/LearnMedia'
import { LearnCardModal } from '../components/LearnCardModal'
import { ApprovalTag, CasesPanel, LessonsPanel, SequencesPanel } from '../components/LearnContent'
import { ClozeStudy, MatchStudy, TrueFalseStudy } from '../components/LearnModes'
import { ConfirmButton, EmptyState, Spinner, Tab, TabList, TabPanel, Tabs } from '../components/ui'
import { classNames, formatDate } from '../lib/utils'

export default function LearnTopic() {
  const { t } = useTranslation('learn')
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const canEdit = useCanEditLearning()
  const topics = useLearnTopics()
  const cards = useLearnCards(id)
  const progress = useLearnProgress(user?.id)
  const attempts = useLearnAttempts(user?.id)
  const tracks = useTracks()
  const saveTopic = useSaveTopic()
  const delTopic = useDeleteTopic()
  const delCard = useDeleteCard()
  const reset = useResetProgress()
  const [params, setParams] = useSearchParams()
  const lessons = useLessons(id)
  const lessonFilter = params.get('lesson')
  const [tab, setTab] = useState(params.get('tab') ?? 'lessons')
  const [importing, setImporting] = useState(false)
  const [cardModal, setCardModal] = useState<{ card: LearnCard | null } | null>(null)
  const [search, setSearch] = useState('')

  const topic = (topics.data ?? []).find((tp) => tp.id === id)
  if (topics.isLoading || cards.isLoading) return <Spinner />
  if (!topic || !id) return <EmptyState title={t('topicNotFound')} />

  // the cards agents study are the approved ones; editors also see (and mark) what waits for approval
  const all = cards.data ?? []
  const studied = all.filter((c) => c.approved && (!lessonFilter || c.lesson_id === lessonFilter))
  const filterLesson = (lessons.data ?? []).find((l) => l.id === lessonFilter)
  const mine = (progress.data ?? []).filter((p) => p.topic_id === id)
  const known = new Set(mine.filter((p) => p.known).map((p) => p.card_id))
  const myAttempts = (attempts.data ?? []).filter((a) => a.topic_id === id)
  const passPct = (tracks.data ?? []).flatMap((t) => t.items).find((i) => i.topic_id === id)?.pass_pct
  const knownCount = studied.filter((c) => known.has(c.id)).length
  const knownPct = studied.length ? Math.round((knownCount / studied.length) * 100) : 0
  const shown = search.trim() ? all.filter((c) => (c.question + ' ' + c.answer).toLowerCase().includes(search.trim().toLowerCase())) : all

  return (
    <div className="space-y-4">
      <Link to="/learn" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
        <ArrowRight size={15} /> {t('allTopics')}
      </Link>
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h1 dir="auto" className="min-w-0 break-words text-2xl font-semibold text-brand-800 sm:text-3xl">{topic.title}</h1>
          {isAdmin && (
            <span className="flex shrink-0 gap-1">
              <button
                className="btn-ghost !px-2"
                aria-label={t('renameTopic')}
                onClick={() => {
                  const title = window.prompt(t('fieldTopicName'), topic.title)
                  if (title?.trim()) saveTopic.mutate({ id, title, description: topic.description })
                }}
              >
                <Pencil size={16} />
              </button>
              <ConfirmButton
                className="btn-ghost !px-2 text-red-500"
                message={t('deleteTopicConfirm', { title: topic.title })}
                onConfirm={() => delTopic.mutate(id, { onSuccess: () => navigate('/learn') })}
              >
                <Trash2 size={16} />
              </ConfirmButton>
            </span>
          )}
        </div>
        <div className="card space-y-2 p-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-xl font-bold leading-tight text-slate-800">{studied.length}</p>
              <p className="text-xs text-slate-500">{t('questions')}</p>
            </div>
            <div>
              <p className="text-xl font-bold leading-tight text-slate-800">{knownPct}%</p>
              <p className="text-xs text-slate-500">{t('knownWithCount', { count: knownCount })}</p>
            </div>
            <div>
              <p className="text-xl font-bold leading-tight text-slate-800">{myAttempts[0] ? `${myAttempts[0].score}/${myAttempts[0].total}` : '—'}</p>
              <p className="text-xs text-slate-500">{myAttempts[0] ? t('lastExamOn', { date: formatDate(myAttempts[0].taken_at.slice(0, 10)) }) : t('notTestedYet')}</p>
            </div>
          </div>
          <div role="progressbar" aria-label={t('knownPercentAria')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={knownPct} className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-emerald-500" style={{ width: `${knownPct}%` }} />
          </div>
          {passPct !== undefined && <p className="text-xs text-slate-500">{t('examPassScore', { pct: passPct })}</p>}
        </div>
        {(mine.length > 0 || canEdit) && (
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button className="btn-secondary" onClick={() => setImporting(true)}>
                <FileUp size={15} /> {t('importQuestions')}
              </button>
            )}
            {mine.length > 0 && (
              <ConfirmButton className="btn-ghost text-xs" message={t('resetProgressConfirm')} onConfirm={() => reset.mutate(id)}>
                <RotateCcw size={14} /> {t('resetProgress')}
              </ConfirmButton>
            )}
          </div>
        )}
      </div>

      <Tabs value={tab} onChange={setTab}>
        <TabList>
          <Tab id="lessons">{t('tabLessons')}</Tab>
          <Tab id="flash">{t('tabFlashcards')}</Tab>
          <Tab id="quiz">{t('tabQuiz')}</Tab>
          <Tab id="tf">{t('tabTrueFalse')}</Tab>
          <Tab id="cloze">{t('tabCloze')}</Tab>
          <Tab id="match">{t('tabMatch')}</Tab>
          <Tab id="order">{t('tabOrder')}</Tab>
          <Tab id="cases">{t('tabCases')}</Tab>
          <Tab id="list">{t('tabAllQuestions', { count: all.length })}</Tab>
        </TabList>
        <TabPanel id="lessons">
          <LessonsPanel topicId={id} topicTitle={topic.title} />
        </TabPanel>
        {lessonFilter && tab !== 'lessons' && tab !== 'cases' && tab !== 'list' && tab !== 'order' && (
          <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
            {t('practicingLessonOnly', { title: filterLesson?.title ?? '' })}
            <button className="text-xs underline" onClick={() => setParams({}, { replace: true })}>
              {t('backToAllTopicQuestions')}
            </button>
          </p>
        )}
        <TabPanel id="flash">
          <FlashStudy key={lessonFilter ?? 'all'} cards={studied} progress={mine} />
        </TabPanel>
        <TabPanel id="quiz">
          <QuizStudy key={lessonFilter ?? 'all'} topicId={id} cards={studied} progress={mine} passPct={lessonFilter ? undefined : passPct} />
        </TabPanel>
        <TabPanel id="tf">
          <TrueFalseStudy key={lessonFilter ?? 'all'} cards={studied} progress={mine} />
        </TabPanel>
        <TabPanel id="cloze">
          <ClozeStudy key={lessonFilter ?? 'all'} cards={studied} progress={mine} />
        </TabPanel>
        <TabPanel id="match">
          <MatchStudy key={lessonFilter ?? 'all'} cards={studied} progress={mine} />
        </TabPanel>
        <TabPanel id="order">
          <SequencesPanel topicId={id} />
        </TabPanel>
        <TabPanel id="cases">
          <CasesPanel topicId={id} />
        </TabPanel>
        <TabPanel id="list">
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label={t('searchQA')} className="input min-w-0 flex-1 sm:!w-64 sm:flex-none" placeholder={t('searchQAPlaceholder')} dir="auto" value={search} onChange={(e) => setSearch(e.target.value)} />
            {canEdit && (
              <button className="btn-secondary shrink-0" onClick={() => setCardModal({ card: null })}>
                <Plus size={15} /> {t('question')}
              </button>
            )}
          </div>
          {shown.length === 0 ? (
            <EmptyState title={all.length === 0 ? t('noQuestionsYetTitle') : t('noQuestionsFound')} hint={canEdit && all.length === 0 ? t('noQuestionsHint') : undefined} />
          ) : (
            <ul className="space-y-2">
              {shown.map((c) => (
                <li key={c.id} className="card p-3" dir="ltr">
                  <div className="flex items-start justify-between gap-2">
                    <p className="whitespace-pre-wrap text-start text-sm font-medium text-slate-800">{c.question}</p>
                    <span className="flex shrink-0 items-center gap-1" dir="rtl">
                      <ApprovalTag approved={c.approved} table="learn_cards" id={c.id} topicId={id} label={c.question} />
                      <span role="img" aria-label={known.has(c.id) ? t('known') : t('notKnownYet')} className={classNames('h-2.5 w-2.5 rounded-full', known.has(c.id) ? 'bg-emerald-500' : 'bg-slate-300')} title={known.has(c.id) ? t('known') : t('notKnownYet')} />
                      {canEdit && (
                        <>
                          <button className="btn-ghost !px-2" aria-label={t('edit')} onClick={() => setCardModal({ card: c })}>
                            <Pencil size={15} />
                          </button>
                          <ConfirmButton className="btn-ghost !px-2 text-red-500" message={t('deleteQuestionConfirm')} onConfirm={() => delCard.mutate(c.id)}>
                            <Trash2 size={15} />
                          </ConfirmButton>
                        </>
                      )}
                    </span>
                  </div>
                  {c.image_path && <LearnImage path={c.image_path} className="mt-2 max-h-40" />}
                  <p className="mt-1 whitespace-pre-wrap text-start text-sm text-slate-600">{c.answer}</p>
                </li>
              ))}
            </ul>
          )}
        </TabPanel>
      </Tabs>

      {importing && <LearnImport topicId={id} topicTitle={topic.title} onClose={() => setImporting(false)} />}
      {cardModal && <LearnCardModal topicId={id} card={cardModal.card} lessons={lessons.data} onClose={() => setCardModal(null)} />}
    </div>
  )
}
