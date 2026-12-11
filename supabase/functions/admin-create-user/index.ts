// Admin-only: creates a new user directly (no self-signup wait) and returns a one-time
// password-set link for the admin to pass on. Every creation is written to the audit log.
import { createClient } from 'npm:@supabase/supabase-js@2'

const ALLOWED_ORIGINS = ['https://crm-a5ak.vercel.app', 'http://localhost:5173']
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: me } = await caller.auth.getUser()
    if (!me.user) return json({ error: 'unauthorized' }, 401)
    const { data: isAdmin } = await caller.rpc('is_admin')
    if (isAdmin !== true) return json({ error: 'forbidden' }, 403)

    const body = await req.json().catch(() => ({}))
    const email = String(body.email ?? '').trim().toLowerCase()
    const fullName = String(body.full_name ?? '').trim()
    const role = body.role === 'admin' ? 'admin' : 'agent'
    const isContentEditor = body.is_content_editor === true
    const origin = ALLOWED_ORIGINS.includes(String(body.origin ?? '')) ? String(body.origin) : ALLOWED_ORIGINS[0]

    if (!fullName) return json({ error: 'missing name' }, 400)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'bad email' }, 400)

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })
    if (createErr || !created.user) {
      const msg = createErr?.message ?? ''
      return json({ error: msg.includes('already been registered') ? 'כבר קיים משתמש עם האימייל הזה' : msg || 'יצירת המשתמש נכשלה' }, 400)
    }
    const newId = created.user.id

    // the trigger on auth.users already inserted a profile row (role 'agent', inactive) — bring it in line with the form
    const { error: updateErr } = await admin
      .from('profiles')
      .update({ role, active: true, is_content_editor: isContentEditor })
      .eq('id', newId)
    if (updateErr) return json({ error: updateErr.message }, 500)

    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: origin } })
    if (linkErr || !link?.properties?.action_link) return json({ error: linkErr?.message ?? 'המשתמש נוצר אבל יצירת הקישור נכשלה' }, 500)

    const { data: actor } = await admin.from('profiles').select('full_name').eq('id', me.user.id).maybeSingle()
    await admin.from('audit_log').insert({
      user_id: me.user.id,
      user_name: actor?.full_name ?? '',
      table_name: 'profiles',
      action: 'create',
      record_id: newId,
      label: fullName || email,
      changed_fields: ['user_created'],
    })

    return json({ link: link.properties.action_link, email, name: fullName })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'failed' }, 500)
  }
})
