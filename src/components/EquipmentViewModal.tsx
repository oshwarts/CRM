import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, ImageOff, Search, X } from 'lucide-react'
import { useEquipmentImageUrl } from '../lib/api'
import { itemImages, type EquipmentItemWithCompany } from '../lib/types'
import { classNames } from '../lib/utils'
import { Modal, Spinner } from './ui'

/** a tray in a comfortable view: the picture (tap to enlarge) and the parts inside it, searchable and copyable */
export function EquipmentViewModal({ item, onClose }: { item: EquipmentItemWithCompany; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const images = itemImages(item)
  const [idx, setIdx] = useState(0)
  const current = images[Math.min(idx, images.length - 1)]
  const img = useEquipmentImageUrl(current?.path)
  const [q, setQ] = useState('')
  const [zoom, setZoom] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom])

  const parts = [...(item.parts ?? [])].sort((a, b) => a.sort - b.sort)
  const needle = q.trim().toLowerCase()
  const shown = needle ? parts.filter((p) => `${p.catalog_no} ${p.description} ${p.position ?? ''}`.toLowerCase().includes(needle)) : parts

  async function copyList() {
    const text = parts.map((p) => [p.position ?? '', p.catalog_no, p.description, p.qty > 1 ? `x${p.qty}` : ''].filter((x) => x !== '').join('\t')).join('\n')
    try {
      await navigator.clipboard.writeText(`${item.name}\n${text}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('copyListPrompt'), text)
    }
  }

  return (
    <>
      <Modal open onClose={onClose} title={item.name} size="xl">
        <div className="space-y-4">
          <p className="text-sm text-slate-500" dir="auto">
            {[item.company?.name, item.catalog_number && t('catalogNo', { no: item.catalog_number }), parts.length ? t('itemsInTray', { count: parts.length }) : ''].filter(Boolean).join(' · ')}
          </p>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              {images.length === 0 ? (
                <div className="grid h-48 place-items-center rounded-xl border border-dashed border-slate-300 text-slate-400">
                  <span className="flex items-center gap-2 text-sm">
                    <ImageOff size={18} /> {t('noImageUploaded')}
                  </span>
                </div>
              ) : img.isLoading ? (
                <Spinner />
              ) : img.data ? (
                <button type="button" className="block w-full overflow-hidden rounded-xl border border-slate-200 bg-white" onClick={() => setZoom(true)} aria-label={t('enlargeImage')}>
                  <img src={img.data} alt={current?.label || item.name} className="mx-auto max-h-[70vh] w-full object-contain" />
                  <span className="block bg-slate-50 py-1 text-center text-xs text-slate-400">{current?.label ? `${current.label} · ` : ''}{t('clickToEnlarge')}</span>
                </button>
              ) : (
                <p className="text-sm text-red-500">{t('imageLoadFailed')}</p>
              )}
              {images.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {images.map((im, i) => (
                    <button
                      key={im.path}
                      type="button"
                      onClick={() => setIdx(i)}
                      className={classNames('rounded-full border px-3 py-1 text-xs font-medium transition', i === idx ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}
                    >
                      {im.label || t('imageN', { n: i + 1 })}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0">
              {parts.length === 0 ? (
                <p className="text-sm text-slate-400">{t('noCatalogNosForTray')}</p>
              ) : (
                <>
                  <div className="mb-2 flex gap-2">
                    <label className="relative block flex-1">
                      <Search size={16} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input type="search" className="input !py-1.5 !pe-9" placeholder={t('searchCatalogOrDescription')} value={q} onChange={(e) => setQ(e.target.value)} />
                    </label>
                    <button className="btn-secondary shrink-0" onClick={copyList}>
                      {copied ? <Check size={15} /> : <Copy size={15} />}
                      {copied ? t('copied2') : t('copyList')}
                    </button>
                  </div>
                  <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="p-2 text-center font-medium">#</th>
                          <th className="p-2 text-center font-medium">{t('catalogNoShort')}</th>
                          <th className="p-2 text-start font-medium">{t('description')}</th>
                          <th className="p-2 text-center font-medium">{t('quantity')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((p) => (
                          <tr key={p.id} className="border-t border-slate-100">
                            <td className="p-2 text-center text-slate-400">{p.position ?? ''}</td>
                            <td className="p-2 text-center font-mono text-xs" dir="ltr">
                              {p.catalog_no}
                            </td>
                            <td className="p-2 text-slate-700" dir="auto">
                              {p.description}
                            </td>
                            <td className="p-2 text-center text-slate-500">{p.qty > 1 ? p.qty : ''}</td>
                          </tr>
                        ))}
                        {shown.length === 0 && (
                          <tr>
                            <td colSpan={4} className="p-4 text-center text-slate-400">
                              {t('noItemsFound')}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {zoom && img.data && (
        <div className="fixed inset-0 z-[60] overflow-auto bg-black/90" onClick={() => setZoom(false)}>
          <button className="fixed end-3 top-3 z-10 rounded-full bg-white/90 p-2" aria-label={t('close')} onClick={() => setZoom(false)}>
            <X size={20} />
          </button>
          {/* the picture can be scrolled and pinch-zoomed on a phone */}
          <img src={img.data} alt={item.name} className="mx-auto min-h-full w-auto min-w-full max-w-none object-contain sm:min-w-0 sm:max-w-full" />
        </div>
      )}
    </>
  )
}
