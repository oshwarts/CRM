import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { copyText } from '../lib/scanExport'
import { Modal } from './ui'

/** admins: create a user directly (active immediately, no self-signup wait) and get a one-time link to set their password */
export function AddUserButton() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'agent' | 'admin'>('agent')
  const [isContentEditor, setIsContentEditor] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState<null | { link: string; name: string; email: string }>(null)
  const [copied, setCopied] = useState(false)

  function reset() {
    setFullName('')
    setEmail('')
    setRole('agent')
    setIsContentEditor(false)
    setError('')
  }

  async function create() {
    setError('')
    if (!fullName.trim()) return setError('יש להזין שם מלא')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('כתובת אימייל לא תקינה')
    setBusy(true)
    const { data, error: err } = await supabase.functions.invoke('admin-create-user', {
      body: { full_name: fullName.trim(), email: email.trim(), role, is_content_editor: isContentEditor, origin: window.location.origin },
    })
    setBusy(false)
    if (err || !data?.link) {
      setError(data?.error ?? err?.message ?? 'יצירת המשתמש נכשלה')
      return
    }
    qc.invalidateQueries({ queryKey: ['all-users'] })
    qc.invalidateQueries({ queryKey: ['agents'] })
    setLink({ link: data.link as string, name: data.name as string, email: data.email as string })
    setOpen(false)
    reset()
  }

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>
        <UserPlus size={16} />
        הוספת משתמש
      </button>

      {open && (
        <Modal open onClose={() => { setOpen(false); reset() }} title="הוספת משתמש" size="md">
          <div className="space-y-3 text-sm">
            <label className="block">
              <span className="mb-1 block text-slate-600">שם מלא</span>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">אימייל</span>
              <input dir="ltr" type="email" className="input text-right" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">הרשאה</span>
              <select className="input" value={role} onChange={(e) => setRole(e.target.value as 'agent' | 'admin')}>
                <option value="agent">סוכן</option>
                <option value="admin">מנהל</option>
              </select>
            </label>
            {role === 'agent' && (
              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" className="h-5 w-5" checked={isContentEditor} onChange={(e) => setIsContentEditor(e.target.checked)} />
                עורך תוכן בלומדה
              </label>
            )}
            {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
            <p className="text-xs text-slate-500">המשתמש יהיה פעיל מיידית. בסוף התהליך תקבל קישור חד-פעמי להעתקה ושליחה למשתמש, כדי שיבחר סיסמה.</p>
            <div className="flex justify-end gap-2">
              <button className="btn-primary" disabled={busy} onClick={create}>
                {busy ? 'יוצר…' : 'יצירת משתמש'}
              </button>
              <button className="btn-secondary" onClick={() => { setOpen(false); reset() }}>
                ביטול
              </button>
            </div>
          </div>
        </Modal>
      )}

      {link && (
        <Modal open onClose={() => setLink(null)} title={`המשתמש נוצר — ${link.name}`} size="md">
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">
              שלח את הקישור ל{link.name} בהודעה פרטית (וואטסאפ, מייל). הוא פותח את המערכת ובוחר סיסמה. הקישור חד-פעמי ותקף לזמן מוגבל, ומי שמחזיק בו יכול להיכנס לחשבון — אל תפרסם אותו.
            </p>
            <textarea className="input min-h-24 font-mono text-xs" dir="ltr" readOnly value={link.link} onFocus={(e) => e.currentTarget.select()} />
            <div className="flex justify-end gap-2">
              <button
                className="btn-primary"
                onClick={async () => {
                  setCopied(await copyText(link.link))
                }}
              >
                {copied ? 'הועתק ✓' : 'העתק קישור'}
              </button>
              <button className="btn-secondary" onClick={() => setLink(null)}>
                סגור
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
