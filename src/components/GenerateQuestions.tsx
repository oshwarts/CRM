import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkles, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAddGeneratedCards } from '../lib/learnApi'
import { useAppSetting } from '../lib/api'
import { Modal } from './ui'

type Draft = { question: string; correct: string; wrong: string[]; explanation: string; keep: boolean }

/** drafts questions from a document with AI; the editor reviews and edits them, they are saved as drafts for approval */
export function GenerateQuestions({
  topicId,
  topicTitle,
  lessonId,
  docTitle,
  text,
  onClose,
}: {
  topicId: string
  topicTitle: string
  lessonId: string | null
  docTitle: string
  text: string
  onClose: () => void
}) {
  const { t } = useTranslation('learn')
  const add = useAddGeneratedCards()
  const enabled = useAppSetting('ai.enabled')
  const [count, setCount] = useState(10)
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ added: number; skipped: number } | null>(null)

  async function generate() {
    if (enabled.data !== '1') return setError(t('aiGenerationDisabled'))
    if (!window.confirm(t('aiGenerationConfirm'))) return
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase.functions.invoke('generate-questions', { body: { text, count, topic: topicTitle } })
    setBusy(false)
    if (err || !data?.questions) {
      // on a non-2xx answer the client gives no data: the reason is in the response the error carries
      let info = (data ?? null) as { error?: string; status?: number; detail?: string } | null
      const ctx = (err as { context?: unknown } | null)?.context
      if (!info && ctx instanceof Response) info = await ctx.clone().json().catch(() => null)
      const code = info?.error
      setError(
        code === 'disabled'
          ? t('aiGenerationDisabled')
          : code === 'not_configured'
          ? t('aiNotConfigured')
          : code === 'text_too_short'
            ? t('aiTextTooShort')
            : code === 'forbidden'
              ? t('aiForbidden')
              : code === 'ai_failed'
                ? t('aiFailedWithDetail', { status: info?.status ?? '', detail: info?.detail ?? '' })
                : t('aiGenerationFailed', { code: code ? ` (${code})` : err ? ` (${err.message})` : '' }),
      )
      return
    }
    setDrafts((data.questions as Omit<Draft, 'keep'>[]).map((q) => ({ ...q, keep: true })))
  }

  const patch = (i: number, p: Partial<Draft>) => setDrafts((d) => d!.map((x, k) => (k === i ? { ...x, ...p } : x)))
  const chosen = (drafts ?? []).filter((d) => d.keep && d.question.trim() && d.correct.trim())

  return (
    <Modal open onClose={onClose} title={t('questionsFromDocTitle', { docTitle })} size="xl">
      {done ? (
        <div className="space-y-3 text-center">
          <p className="text-lg font-bold text-emerald-700">{t('savedAsDraft', { count: done.added })}</p>
          {done.skipped > 0 && <p className="text-sm text-slate-500">{t('questionsAlreadyExist', { count: done.skipped })}</p>}
          <p className="text-sm text-slate-500">{t('draftsAwaitingApproval')}</p>
          <button className="btn-primary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      ) : !drafts ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">{t('generateQuestionsExplain')}</p>
          <label className="flex items-center gap-2 text-sm">
            {t('numberOfQuestions')}
            <select className="input !w-auto" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 10, 15, 20, 25].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{t('aiExternalServiceWarning')}</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={onClose}>
              {t('cancel')}
            </button>
            <button className="btn-primary" disabled={busy} onClick={generate}>
              <Sparkles size={15} /> {busy ? t('generatingQuestions') : t('generateQuestions')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">{t('reviewEachQuestion')}</p>
          <ul className="max-h-[60vh] space-y-3 overflow-y-auto pe-1">
            {drafts.map((d, i) => (
              <li key={i} className={`rounded-xl border p-3 ${d.keep ? 'border-slate-200' : 'border-slate-100 opacity-50'}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <input type="checkbox" checked={d.keep} onChange={(e) => patch(i, { keep: e.target.checked })} /> {t('questionNumber', { n: i + 1 })}
                  </label>
                  <button className="text-slate-400 hover:text-red-500" aria-label={t('delete')} onClick={() => setDrafts((x) => x!.filter((_, k) => k !== i))}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <textarea className="input min-h-14 text-sm" dir="auto" value={d.question} onChange={(e) => patch(i, { question: e.target.value })} aria-label={t('question')} />
                <div className="mt-2 space-y-1.5">
                  <input className="input !border-emerald-300 text-sm" dir="auto" value={d.correct} onChange={(e) => patch(i, { correct: e.target.value })} aria-label={t('correctAnswer')} />
                  {d.wrong.map((w, k) => (
                    <input key={k} className="input text-sm" dir="auto" value={w} onChange={(e) => patch(i, { wrong: d.wrong.map((v, j) => (j === k ? e.target.value : v)) })} aria-label={t('wrongAnswerAria', { n: k + 1 })} />
                  ))}
                  <textarea className="input min-h-12 text-xs" dir="auto" placeholder={t('explanation')} value={d.explanation} onChange={(e) => patch(i, { explanation: e.target.value })} />
                </div>
              </li>
            ))}
          </ul>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={onClose}>
              {t('cancel')}
            </button>
            <button
              className="btn-primary"
              disabled={chosen.length === 0 || add.isPending}
              onClick={() =>
                add.mutate(
                  { topicId, lessonId, items: chosen },
                  { onSuccess: setDone, onError: (e) => setError(e instanceof Error ? e.message : t('saveFailed')) },
                )
              }
            >
              {add.isPending ? t('saving') : t('saveAsDraftCount', { count: chosen.length })}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
