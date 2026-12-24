import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUp } from 'lucide-react'
import { parseCards, type Separator } from '../lib/learnParse'
import { useImportCards } from '../lib/learnApi'
import { Modal } from './ui'

/** managers: add many questions at once from text they paste or a file they upload (their own material) */
export function LearnImport({ topicId, topicTitle, onClose }: { topicId: string; topicTitle: string; onClose: () => void }) {
  const { t } = useTranslation('learn')
  const importCards = useImportCards()
  const [raw, setRaw] = useState('')
  const [sep, setSep] = useState<Separator>('auto')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(true)
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null)
  const cards = useMemo(() => parseCards(raw, sep), [raw, sep])

  async function onFile(f: File | undefined) {
    if (!f) return
    setRaw(await f.text())
  }

  return (
    <Modal open onClose={onClose} title={t('importQuestionsTitle', { topicTitle })} size="xl">
      {result ? (
        <div className="space-y-3 text-center">
          <p className="text-lg font-bold text-emerald-700">{t('questionsAdded', { count: result.added })}</p>
          {result.skipped > 0 && <p className="text-sm text-slate-500">{t('questionsSkipped', { count: result.skipped })}</p>}
          <button className="btn-primary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">{t('importInstructions')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-secondary cursor-pointer">
              <FileUp size={15} /> {t('uploadFile')}
              <input type="file" accept=".csv,.tsv,.txt,text/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            <select className="input !w-auto" value={sep} onChange={(e) => setSep(e.target.value as Separator)} aria-label={t('separator')}>
              <option value="auto">{t('separatorAuto')}</option>
              <option value="tab">{t('separatorTab')}</option>
              <option value="comma">{t('separatorComma')}</option>
              <option value="semicolon">{t('separatorSemicolon')}</option>
              <option value="dash">{t('separatorDash')}</option>
            </select>
          </div>
          <textarea
            className="input min-h-48 font-mono text-xs"
            dir="ltr"
            placeholder={'Question 1\tAnswer 1\nQuestion 2\tAnswer 2'}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          {cards.length > 0 && (
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <p className="mb-1 font-medium">{t('detectedQuestions', { count: cards.length })}</p>
              <ul dir="ltr" className="space-y-1 text-start">
                {cards.slice(0, 3).map((c, i) => (
                  <li key={i}>
                    <b>{c.question.slice(0, 100)}</b> → {c.answer.slice(0, 100)}
                    {c.wrong && c.wrong.length > 0 && <span className="text-slate-400"> (+{c.wrong.length} wrong answers{c.explanation ? ', explanation' : ''})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />
            {t('saveAsDraft')}
          </label>
          {raw.trim() && cards.length === 0 && <p className="text-sm text-amber-600">{t('noQuestionsDetected')}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white py-3">
            <button className="btn-secondary" onClick={onClose}>
              {t('cancel')}
            </button>
            <button
              className="btn-primary"
              disabled={cards.length === 0 || importCards.isPending}
              onClick={() => importCards.mutate({ topicId, cards, draft }, { onSuccess: setResult, onError: (e) => setError(e instanceof Error ? e.message : t('importFailed')) })}
            >
              {importCards.isPending ? t('importing') : t('importCount', { count: cards.length })}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
