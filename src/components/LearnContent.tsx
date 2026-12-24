import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpenText, Check, ChevronDown, ChevronUp, FileText, Pencil, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import { openInfoDocument, useInfoDocuments, useProcedures, useSaveInfoDoc } from '../lib/api'
import { useApprove, useCanEditLearning, useCases, useDeleteCard, useDeleteCase, useDeleteLesson, useDeleteSequence, useLearnCards, useLessons, useSaveCase, useSaveLesson, useSaveSequence, useSequences } from '../lib/learnApi'
import { SequenceStudy } from './LearnModes'
import type { InfoDocument, LearnCard, LearnCase, LearnLesson, LearnSequence } from '../lib/types'
import { DocReader } from './DocReader'
import { GenerateQuestions } from './GenerateQuestions'
import { LearnCardModal } from './LearnCardModal'
import { DuplicateWarning } from './DuplicateWarning'
import { CategorySelect } from './CategorySelect'
import { fileHash, findSimilarDocs, type DupMatch } from '../lib/docDuplicates'
import { LearnImage, VideoLink } from './LearnMedia'
import { ConfirmButton, EmptyState, Field, Modal, MultiSelectChips, Spinner } from './ui'
import { classNames } from '../lib/utils'
import { useTranslation } from 'react-i18next'

/** the "waiting for approval" tag, with the manager's approve button */
export function ApprovalTag({ approved, table, id, topicId, label }: { approved: boolean; table: 'learn_cards' | 'learn_lessons' | 'learn_cases' | 'learn_sequences'; id: string; topicId: string; label: string }) {
  const { t } = useTranslation('learn')
  const { isAdmin } = useAuth()
  const approve = useApprove()
  if (approved) return null
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0 text-[11px] text-amber-700">{t('pendingApproval')}</span>
      {isAdmin && (
        <button className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#17805a] px-2.5 py-1 text-xs text-white hover:bg-[#126a4a]" onClick={() => approve.mutate([{ table, id, topic_id: topicId, label }])}>
          <Check size={11} /> {t('approve')}
        </button>
      )}
    </span>
  )
}

/* ---------------------------------------------------------------- lessons */

function LessonModal({ topicId, lesson, nextSort, onClose }: { topicId: string; lesson: LearnLesson | null; nextSort: number; onClose: () => void }) {
  const { t } = useTranslation('learn')
  const save = useSaveLesson()
  const infoDocs = useInfoDocuments()
  const saveDoc = useSaveInfoDoc()
  const procedures = useProcedures()
  const [docIds, setDocIds] = useState<string[]>(lesson?.doc_ids ?? [])
  const [find, setFind] = useState('')
  const [uploads, setUploads] = useState<{ file: File; title: string; categoryId: string; procedureIds: string[]; matches: DupMatch[]; allow: boolean }[]>([])
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState(lesson?.title ?? '')
  const [body, setBody] = useState(lesson?.body ?? '')
  const [video, setVideo] = useState(lesson?.video_url ?? '')
  const [image, setImage] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal open onClose={onClose} title={lesson ? t('editLessonTitle') : t('newLessonTitle')} size="xl">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setError('')
          setBusy(true)
          try {
            // a file uploaded here goes into the clinical-information library, so it exists once and is found in both places
            const blocked = uploads.find((u) => u.matches.length > 0 && !u.allow)
            if (blocked) {
              setError(t('duplicateDocError', { name: blocked.file.name }))
              setBusy(false)
              return
            }
            const noCategory = uploads.find((u) => !u.categoryId)
            if (noCategory) {
              setError(t('categoryRequiredError', { name: noCategory.file.name }))
              setBusy(false)
              return
            }
            const newIds: string[] = []
            for (const u of uploads) {
              newIds.push(await saveDoc.mutateAsync({ title: u.title.trim() || u.file.name, description: '', categoryId: u.categoryId || null, procedureIds: u.procedureIds, tags: [], kind: 'file', url: '', file: u.file }))
            }
            save.mutate(
              { id: lesson?.id, topic_id: topicId, title, body, video_url: video, doc_ids: [...docIds, ...newIds], sort: lesson?.sort ?? nextSort, image, removeImage, existingImage: lesson?.image_path },
              { onSuccess: onClose, onError: (er) => setError(er instanceof Error ? er.message : t('saveFailed')), onSettled: () => setBusy(false) },
            )
          } catch (er) {
            setError(er instanceof Error ? er.message : t('uploadFailed'))
            setBusy(false)
          }
        }}
      >
        <Field label={t('fieldTitle')}>
          <input className="input" dir="auto" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('fieldLessonBody')}>
          <textarea className="input min-h-40" dir="auto" value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Field label={t('fieldImageOptional')}>
          {lesson?.image_path && !removeImage && (
            <div className="mb-1 space-y-1">
              <LearnImage path={lesson.image_path} className="max-h-32" />
              <button type="button" className="text-xs text-red-500 hover:underline" onClick={() => setRemoveImage(true)}>
                {t('removeImage')}
              </button>
            </div>
          )}
          <input type="file" accept="image/*" className="input" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label={t('fieldVideoLink')}>
          <input className="input" dir="ltr" placeholder="https://…" value={video} onChange={(e) => setVideo(e.target.value)} />
        </Field>
        <Field label={t('fieldDocs')}>
          <div className="space-y-2">
            {(docIds.length > 0 || uploads.length > 0) && (
              <ul className="space-y-1">
                {docIds.map((id) => {
                  const d = (infoDocs.data ?? []).find((x) => x.id === id)
                  return (
                    <li key={id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-sm">
                      <span className="flex items-center gap-1.5 text-slate-700">
                        <FileText size={14} className="text-red-500" /> {d?.title ?? t('deletedDoc')}
                      </span>
                      <button type="button" className="text-xs text-red-500 hover:underline" onClick={() => setDocIds((x) => x.filter((v) => v !== id))}>
                        {t('remove')}
                      </button>
                    </li>
                  )
                })}
                {uploads.map((u, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-brand-300 bg-brand-50/40 px-2 py-1 text-sm">
                    <Upload size={14} className="text-brand-600" />
                    <input className="input !w-44 !py-0.5 text-xs" dir="auto" value={u.title} onChange={(e) => setUploads((x) => x.map((v, k) => (k === i ? { ...v, title: e.target.value } : v)))} aria-label={t('docNameLabel')} />
                    <button type="button" className="text-xs text-red-500 hover:underline" onClick={() => setUploads((x) => x.filter((_, k) => k !== i))}>
                      {t('remove')}
                    </button>
                    <div className="basis-full space-y-2 rounded-lg bg-white/70 p-2">
                      <p className="text-xs font-semibold text-slate-600">{t('willAlsoSaveTo')}</p>
                      <label className="block text-xs text-slate-500">
                        {t('categoryRequired')}
                        <CategorySelect
                          className="mt-0.5 !py-1 text-sm"
                          emptyLabel={t('chooseCategoryPlaceholder')}
                          invalid={!u.categoryId}
                          value={u.categoryId}
                          onChange={(id) => setUploads((x) => x.map((v, k) => (k === i ? { ...v, categoryId: id } : v)))}
                        />
                      </label>
                      <div className="text-xs text-slate-500">
                        <p className="mb-1">{t('proceduresHint')}</p>
                        <MultiSelectChips
                          options={(procedures.data ?? []).map((pr) => ({ id: pr.id, label: pr.name }))}
                          selected={u.procedureIds}
                          onToggle={(pid) =>
                            setUploads((x) => x.map((v, k) => (k === i ? { ...v, procedureIds: v.procedureIds.includes(pid) ? v.procedureIds.filter((y) => y !== pid) : [...v.procedureIds, pid] } : v)))
                          }
                          labelOf={(o) => o.label}
                        />
                      </div>
                    </div>
                    {u.matches.length > 0 && (
                      <div className="basis-full space-y-1">
                        <DuplicateWarning
                          matches={u.matches}
                          onUse={(d) => {
                            setDocIds((x) => (x.includes(d.id) ? x : [...x, d.id]))
                            setUploads((x) => x.filter((_, k) => k !== i))
                          }}
                        />
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                          <input type="checkbox" checked={u.allow} onChange={(e) => setUploads((x) => x.map((v, k) => (k === i ? { ...v, allow: e.target.checked } : v)))} />
                          {t('checkedUploadAnyway')}
                        </label>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <input className="input" type="search" dir="auto" placeholder={t('searchExistingDoc')} value={find} onChange={(e) => setFind(e.target.value)} />
            {find.trim() && (
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {(infoDocs.data ?? [])
                  .filter((d) => !docIds.includes(d.id) && (d.title + ' ' + d.file_name).toLowerCase().includes(find.trim().toLowerCase()))
                  .slice(0, 8)
                  .map((d) => (
                    <li key={d.id}>
                      <button type="button" className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-start text-sm hover:bg-slate-100" onClick={() => { setDocIds((x) => [...x, d.id]); setFind('') }}>
                        <Plus size={13} className="text-brand-600" /> {d.title}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <label className="btn-secondary inline-flex cursor-pointer text-xs">
              <Upload size={13} /> {t('uploadNewFile')}
              <input
                type="file"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  // is the same / a similar file already in the library (the learning module shares it)?
                  const matches = findSimilarDocs({ names: [f.name], size: f.size, hash: await fileHash(f) }, infoDocs.data ?? [])
                  setUploads((x) => [...x, { file: f, title: f.name.replace(/\.[^.]+$/, ''), categoryId: '', procedureIds: [], matches, allow: false }])
                }}
              />
            </label>
          </div>
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <p className="text-xs text-slate-400">{t('publishNote')}</p>
        <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white py-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="btn-primary" disabled={!title.trim() || save.isPending || busy}>
            {save.isPending || busy ? t('saving') : t('save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** short lessons with text, a picture and a video — read before the questions of the topic */
export function LessonsPanel({ topicId, topicTitle }: { topicId: string; topicTitle: string }) {
  const { t } = useTranslation('learn')
  const lessons = useLessons(topicId)
  const canEdit = useCanEditLearning()
  const del = useDeleteLesson()
  const infoDocs = useInfoDocuments()
  const allCards = useLearnCards(topicId)
  const delCard = useDeleteCard()
  const [docError, setDocError] = useState('')
  const [reader, setReader] = useState<{ doc: InfoDocument; lessonId: string } | null>(null)
  const [gen, setGen] = useState<{ doc: InfoDocument; lessonId: string; text: string } | null>(null)
  const [cardModal, setCardModal] = useState<{ card: LearnCard | null; lessonId: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [modal, setModal] = useState<{ lesson: LearnLesson | null } | null>(null)
  if (lessons.isLoading) return <Spinner />
  const list = lessons.data ?? []
  return (
    <div className="space-y-3">
      {canEdit && (
        <button className="btn-secondary" onClick={() => setModal({ lesson: null })}>
          <Plus size={15} /> {t('lesson')}
        </button>
      )}
      {list.length === 0 ? (
        <EmptyState title={t('noLessonsTitle')} hint={canEdit ? t('noLessonsHint') : undefined} />
      ) : (
        <ul className="space-y-2">
          {list.map((l, i) => {
            const isOpen = open === l.id
            return (
              <li key={l.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-center">
                  <button className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-2 p-3 text-start" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.id)}>
                    <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs text-brand-700">{i + 1}</span>
                      <span dir="auto" className="min-w-0 break-words">{l.title}</span>
                    </span>
                    {isOpen ? <ChevronUp size={18} className="shrink-0" aria-hidden="true" /> : <ChevronDown size={18} className="shrink-0" aria-hidden="true" />}
                  </button>
                  {!l.approved && (
                    <div className="w-full px-3 pb-2">
                      <ApprovalTag approved={l.approved} table="learn_lessons" id={l.id} topicId={topicId} label={l.title} />
                    </div>
                  )}
                </div>
                {isOpen && (
                  <div className="space-y-3 border-t border-slate-100 p-4">
                    {l.body && (
                      <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {l.body}
                      </p>
                    )}
                    <LearnImage path={l.image_path} />
                    <VideoLink url={l.video_url} />
                    {l.doc_ids.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-400">{t('docsLabel')}</p>
                        <div className="flex flex-wrap gap-2">
                          {l.doc_ids.map((id) => {
                            const d = (infoDocs.data ?? []).find((x) => x.id === id)
                            return d ? (
                              <span key={id} className="inline-flex max-w-full overflow-hidden rounded-lg border border-slate-200">
                                <button className="flex min-h-[36px] min-w-0 items-center gap-1.5 bg-white px-2.5 py-1 text-start text-sm hover:bg-slate-50" onClick={() => setReader({ doc: d, lessonId: l.id })}>
                                  <BookOpenText size={14} className="text-brand-600" /> {t('readDoc', { title: d.title })}
                                </button>
                                <button
                                  className="border-e border-slate-200 bg-slate-50 px-3 text-xs text-slate-500 hover:bg-slate-100" aria-label={t('openOriginalFile')}
                                  title={t('openOriginalFile')}
                                  onClick={async () => setDocError((await openInfoDocument(d)) ?? '')}
                                >
                                  <FileText size={13} />
                                </button>
                              </span>
                            ) : null
                          })}
                        </div>
                        {docError && <p className="text-xs text-red-600">{docError}</p>}
                      </div>
                    )}
                    {(() => {
                      const mine = (allCards.data ?? []).filter((c) => c.lesson_id === l.id)
                      const docsOfLesson = l.doc_ids.map((id) => (infoDocs.data ?? []).find((x) => x.id === id)).filter((x): x is InfoDocument => !!x)
                      return (
                        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-700">{t('lessonQuestions', { count: mine.filter((c) => c.approved).length })}</p>
                            <span className="flex flex-wrap gap-2">
                              {mine.some((c) => c.approved) && (
                                <Link to={`/learn/${topicId}?lesson=${l.id}&tab=quiz`} className="btn-primary !py-1.5 text-xs">
                                  {t('practiceLessonQuestions')}
                                </Link>
                              )}
                              {canEdit && (
                                <>
                                  <button className="btn-secondary !py-1.5 text-xs" onClick={() => setCardModal({ card: null, lessonId: l.id })}>
                                    <Plus size={13} /> {t('question')}
                                  </button>
                                  {docsOfLesson.length > 0 && (
                                    <button className="btn-secondary !py-1.5 text-xs" onClick={() => setReader({ doc: docsOfLesson[0], lessonId: l.id })} title={t('generateFromDocTitle')}>
                                      <Sparkles size={13} /> {t('generateFromDoc')}
                                    </button>
                                  )}
                                </>
                              )}
                            </span>
                          </div>
                          {mine.length === 0 ? (
                            <p className="text-xs text-slate-400">{t('noQuestionsYet')}</p>
                          ) : (
                            <ul className="space-y-1">
                              {mine.map((c) => (
                                <li key={c.id} className="flex items-start justify-between gap-2 rounded-lg bg-white px-2 py-1.5 text-sm">
                                  <span dir="auto" className="min-w-0 flex-1 break-words py-1 text-slate-700">
                                    {c.question}
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    <ApprovalTag approved={c.approved} table="learn_cards" id={c.id} topicId={topicId} label={c.question} />
                                    {canEdit && (
                                      <>
                                        <button className="btn-ghost !px-2" aria-label={t('edit')} onClick={() => setCardModal({ card: c, lessonId: l.id })}>
                                          <Pencil size={15} />
                                        </button>
                                        <ConfirmButton className="btn-ghost !px-2 text-red-500" message={t('deleteQuestionConfirm')} onConfirm={() => delCard.mutate(c.id)}>
                                          <Trash2 size={15} />
                                        </ConfirmButton>
                                      </>
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )
                    })()}
                    {canEdit && (
                      <div className="flex gap-1">
                        <button className="btn-ghost !px-2" aria-label={t('edit')} onClick={() => setModal({ lesson: l })}>
                          <Pencil size={16} />
                        </button>
                        <ConfirmButton className="btn-ghost !px-2 text-red-500" message={t('deleteLessonConfirm')} onConfirm={() => del.mutate(l.id)}>
                          <Trash2 size={16} />
                        </ConfirmButton>
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {modal && <LessonModal topicId={topicId} lesson={modal.lesson} nextSort={list.length} onClose={() => setModal(null)} />}
      {reader && (
        <DocReader
          doc={reader.doc}
          onClose={() => setReader(null)}
          onGenerate={canEdit ? (text) => { setGen({ doc: reader.doc, lessonId: reader.lessonId, text }); setReader(null) } : undefined}
        />
      )}
      {gen && <GenerateQuestions topicId={topicId} topicTitle={topicTitle} lessonId={gen.lessonId} docTitle={gen.doc.title} text={gen.text} onClose={() => setGen(null)} />}
      {cardModal && <LearnCardModal topicId={topicId} card={cardModal.card} lessons={list} defaultLessonId={cardModal.lessonId} onClose={() => setCardModal(null)} />}
    </div>
  )
}

/* ---------------------------------------------------------------- clinical cases */

function CaseModal({ topicId, item, nextSort, onClose }: { topicId: string; item: LearnCase | null; nextSort: number; onClose: () => void }) {
  const { t } = useTranslation('learn')
  const save = useSaveCase()
  const [title, setTitle] = useState(item?.title ?? '')
  const [scenario, setScenario] = useState(item?.scenario ?? '')
  const [question, setQuestion] = useState(item?.question ?? '')
  const [options, setOptions] = useState<string[]>(() => {
    const o = item?.options ?? []
    return [...o, '', '', '', ''].slice(0, Math.max(4, o.length))
  })
  const [correct, setCorrect] = useState(item?.correct_index ?? 0)
  const [explanation, setExplanation] = useState(item?.explanation ?? '')
  const [image, setImage] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [error, setError] = useState('')
  const filled = options.filter((o) => o.trim()).length
  return (
    <Modal open onClose={onClose} title={item ? t('editCaseTitle') : t('newCaseTitle')} size="xl">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setError('')
          // the right answer is given by its position among the filled options
          const idx = options.slice(0, correct).filter((o) => o.trim()).length
          save.mutate(
            { id: item?.id, topic_id: topicId, title, scenario, question, options, correct_index: idx, explanation, sort: item?.sort ?? nextSort, image, removeImage, existingImage: item?.image_path },
            { onSuccess: onClose, onError: (er) => setError(er instanceof Error ? er.message : t('saveFailed')) },
          )
        }}
      >
        <Field label={t('fieldCaseTitle')}>
          <input className="input" dir="auto" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('fieldScenario')}>
          <textarea className="input min-h-28" dir="auto" value={scenario} onChange={(e) => setScenario(e.target.value)} />
        </Field>
        <Field label={t('fieldImageXray')}>
          {item?.image_path && !removeImage && (
            <div className="mb-1 space-y-1">
              <LearnImage path={item.image_path} className="max-h-32" />
              <button type="button" className="text-xs text-red-500 hover:underline" onClick={() => setRemoveImage(true)}>
                {t('removeImage')}
              </button>
            </div>
          )}
          <input type="file" accept="image/*" className="input" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label={t('fieldQuestion')}>
          <input className="input" dir="auto" required value={question} onChange={(e) => setQuestion(e.target.value)} />
        </Field>
        <Field label={t('fieldAnswers')}>
          <div className="space-y-1.5">
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} aria-label={t('correctAnswerAria')} />
                <input className="input" dir="auto" value={o} onChange={(e) => setOptions((x) => x.map((v, k) => (k === i ? e.target.value : v)))} />
              </div>
            ))}
            <button type="button" className="text-xs text-brand-600 hover:underline" onClick={() => setOptions((x) => [...x, ''])}>
              + {t('answer')}
            </button>
          </div>
        </Field>
        <Field label={t('fieldExplanation')}>
          <textarea className="input min-h-20" dir="auto" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white py-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="btn-primary" disabled={!title.trim() || !question.trim() || filled < 2 || !options[correct]?.trim() || save.isPending}>
            {save.isPending ? t('saving') : t('save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CaseCard({ c, topicId, onEdit }: { c: LearnCase; topicId: string; onEdit?: () => void }) {
  const { t } = useTranslation('learn')
  const del = useDeleteCase()
  const [picked, setPicked] = useState<number | null>(null)
  const answered = picked !== null
  return (
    <li className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
          {c.title}
          <ApprovalTag approved={c.approved} table="learn_cases" id={c.id} topicId={topicId} label={c.title} />
        </h3>
        {onEdit && (
          <span className="flex shrink-0 gap-1">
            <button className="btn-ghost !px-2" aria-label={t('edit')} onClick={onEdit}>
              <Pencil size={16} />
            </button>
            <ConfirmButton className="btn-ghost !px-2 text-red-500" message={t('deleteCaseConfirm')} onConfirm={() => del.mutate(c.id)}>
              <Trash2 size={16} />
            </ConfirmButton>
          </span>
        )}
      </div>
      {c.scenario && (
        <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
          {c.scenario}
        </p>
      )}
      <LearnImage path={c.image_path} />
      <p dir="auto" className="font-medium text-slate-800">
        {c.question}
      </p>
      <div className="space-y-2">
        {c.options.map((o, i) => (
          <button
            key={i}
            type="button"
            disabled={answered}
            onClick={() => setPicked(i)}
            className={classNames(
              'flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-start text-sm transition',
              !answered && 'border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50',
              answered && i === c.correct_index && 'border-emerald-400 bg-emerald-50 text-emerald-800',
              answered && i !== c.correct_index && i === picked && 'border-red-400 bg-red-50 text-red-700',
              answered && i !== c.correct_index && i !== picked && 'border-slate-200 text-slate-400',
            )}
          >
            {answered && i === c.correct_index && <Check size={14} />}
            {answered && i === picked && i !== c.correct_index && <X size={14} />}
            <span dir="auto">{o}</span>
          </button>
        ))}
      </div>
      {answered && (
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className={classNames('font-semibold', picked === c.correct_index ? 'text-emerald-700' : 'text-red-600')}>{picked === c.correct_index ? t('correct') : t('incorrect')}</p>
          {c.explanation && (
            <p dir="auto" className="mt-1 whitespace-pre-wrap text-slate-600">
              {c.explanation}
            </p>
          )}
          <button className="mt-2 text-xs text-brand-600 hover:underline" onClick={() => setPicked(null)}>
            {t('tryAgain')}
          </button>
        </div>
      )}
    </li>
  )
}

/** clinical cases: a scenario, a decision question with explanation */
export function CasesPanel({ topicId }: { topicId: string }) {
  const { t } = useTranslation('learn')
  const cases = useCases(topicId)
  const canEdit = useCanEditLearning()
  const [modal, setModal] = useState<{ item: LearnCase | null } | null>(null)
  if (cases.isLoading) return <Spinner />
  const list = cases.data ?? []
  return (
    <div className="space-y-3">
      {canEdit && (
        <button className="btn-secondary" onClick={() => setModal({ item: null })}>
          <Plus size={15} /> {t('clinicalCase')}
        </button>
      )}
      {list.length === 0 ? (
        <EmptyState title={t('noCasesTitle')} hint={canEdit ? t('noCasesHint') : undefined} />
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <CaseCard key={c.id} c={c} topicId={topicId} onEdit={canEdit ? () => setModal({ item: c }) : undefined} />
          ))}
        </ul>
      )}
      {modal && <CaseModal topicId={topicId} item={modal.item} nextSort={list.length} onClose={() => setModal(null)} />}
    </div>
  )
}

/* ---------------------------------------------------------------- the right order */

function SequenceModal({ topicId, item, nextSort, onClose }: { topicId: string; item: LearnSequence | null; nextSort: number; onClose: () => void }) {
  const { t } = useTranslation('learn')
  const save = useSaveSequence()
  const [title, setTitle] = useState(item?.title ?? '')
  const [steps, setSteps] = useState((item?.steps ?? []).join('\n'))
  const [error, setError] = useState('')
  const list = steps.split('\n').map((x) => x.trim()).filter(Boolean)
  return (
    <Modal open onClose={onClose} title={item ? t('editSequenceTitle') : t('newSequenceTitle')} size="lg">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate({ id: item?.id, topic_id: topicId, title, steps: list, sort: item?.sort ?? nextSort }, { onSuccess: onClose, onError: (er) => setError(er instanceof Error ? er.message : t('saveFailed')) })
        }}
      >
        <Field label={t('fieldSequenceTitle')}>
          <input className="input" dir="auto" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('fieldSteps')}>
          <textarea className="input min-h-40" dir="auto" value={steps} onChange={(e) => setSteps(e.target.value)} />
        </Field>
        <p className="text-xs text-slate-400">{t('stepsHint', { count: list.length })}</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white py-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button className="btn-primary" disabled={!title.trim() || list.length < 3 || save.isPending}>
            {t('save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** exercises where the steps of a procedure must be put in the right order */
export function SequencesPanel({ topicId }: { topicId: string }) {
  const { t } = useTranslation('learn')
  const seqs = useSequences(topicId)
  const canEdit = useCanEditLearning()
  const del = useDeleteSequence()
  const [modal, setModal] = useState<{ item: LearnSequence | null } | null>(null)
  if (seqs.isLoading) return <Spinner />
  const list = seqs.data ?? []
  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="space-y-2">
          <button className="btn-secondary" onClick={() => setModal({ item: null })}>
            <Plus size={15} /> {t('orderingExercise')}
          </button>
          {list.length > 0 && (
            <ul className="space-y-1">
              {list.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-sm">
                  <span dir="auto" className="flex items-center gap-2">
                    {q.title}
                    <ApprovalTag approved={q.approved} table="learn_sequences" id={q.id} topicId={topicId} label={q.title} />
                  </span>
                  <span className="flex gap-1">
                    <button className="btn-ghost !px-2" aria-label={t('edit')} onClick={() => setModal({ item: q })}>
                      <Pencil size={15} />
                    </button>
                    <ConfirmButton className="btn-ghost !px-2 text-red-500" message={t('deleteSequenceConfirm')} onConfirm={() => del.mutate(q.id)}>
                      <Trash2 size={15} />
                    </ConfirmButton>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <SequenceStudy sequences={list.filter((q) => q.approved && q.steps.length >= 3)} />
      {modal && <SequenceModal topicId={topicId} item={modal.item} nextSort={list.length} onClose={() => setModal(null)} />}
    </div>
  )
}
