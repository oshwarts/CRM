import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUp, Sparkles } from 'lucide-react'
import { useDoctors, useMakoHospitals, usePatientScans } from '../lib/api'
import { analyzeReferral } from '../lib/referral'
import { isImageFile } from '../lib/ocr'
import type { ScanDraft } from './ScanFormModal'
import { Modal } from './ui'

export function ReferralImportModal({
  onClose,
  onResult,
}: {
  onClose: () => void
  onResult: (draft: Partial<ScanDraft>, notices: string[]) => void
}) {
  const { t } = useTranslation('doctors')
  const doctors = useDoctors()
  const hospitals = useMakoHospitals()
  const scans = usePatientScans()
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  // what is written by hand on the paper — OCR cannot read handwriting
  const [hSide, setHSide] = useState<'' | 'ימין' | 'שמאל'>('')
  const [hProc, setHProc] = useState<'' | 'knee' | 'uni' | 'hip'>('')
  const [hDate, setHDate] = useState('')
  const [hOrder, setHOrder] = useState('')
  const [error, setError] = useState('')

  async function run() {
    setError('')
    setBusy(true)
    try {
      const { draft, notices } = await analyzeReferral({
        message: text.trim(),
        file,
        doctors: doctors.data ?? [],
        hospitals: hospitals.data ?? [],
        existing: scans.data ?? [],
        hand: { side: hSide, procedure: hProc, date: hDate, order: hOrder },
        onStatus: setStatus,
      })
      onResult(draft, notices)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('analysisFailed'))
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  return (
    <Modal open onClose={onClose} title={t('importReferral')} size="lg">
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{t('importReferralHint')}</p>

        <label className="block">
          <span className="label">{t('whatsappMessage')}</span>
          <textarea
            className="input min-h-32"
            placeholder={t('whatsappMessagePlaceholder')}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>

        <div>
          <span className="label">{t('referralFile')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
              <FileUp size={16} />
              {file ? t('replaceFile') : t('chooseFileOrImage')}
            </button>
            {file && (
              <span className="text-sm text-slate-600">
                {file.name}{' '}
                <button type="button" className="inline-flex min-h-[32px] items-center text-red-600 underline" onClick={() => setFile(null)}>
                  {t('remove')}
                </button>
              </span>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-3">
          <span className="label">{t('handwrittenOnReferral')}</span>
          <p className="mb-2 text-xs text-slate-500">{t('handwrittenHint')}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select className="input min-w-0" aria-label={t('procedureType')} value={hProc} onChange={(e) => setHProc(e.target.value as typeof hProc)}>
              <option value="">{t('procedureType')}</option>
              <option value="knee">{t('procedureKnee')}</option>
              <option value="uni">{t('procedureUni')}</option>
              <option value="hip">{t('procedureHip')}</option>
            </select>
            <select className="input min-w-0" aria-label={t('procedureSide')} value={hSide} onChange={(e) => setHSide(e.target.value as typeof hSide)}>
              <option value="">{t('side')}</option>
              <option value="שמאל">{t('sideLeft')}</option>
              <option value="ימין">{t('sideRight')}</option>
            </select>
            <input type="date" className="input min-w-0" value={hDate} onChange={(e) => setHDate(e.target.value)} aria-label={t('procedureDate')} />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              className="input"
              placeholder={t('procedureOrderOfDay')} aria-label={t('procedureOrderOfDay')}
              value={hOrder}
              onChange={(e) => setHOrder(e.target.value)}
            />
          </div>
        </div>

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{t('referralReadingPrivacyNote')}</p>

        {busy && status && file && isImageFile(file) && <p className="text-sm text-slate-500">{status}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
          <button className="btn-primary" onClick={run} disabled={busy || (!text.trim() && !file)}>
            <Sparkles size={16} />
            {busy ? t('readingReferral') : t('readReferral')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
