Edge function `admin-create-user` (deployed to the project; source kept in the Supabase dashboard / deploy history, and in this file next to it).
Admin-only: creates a new user directly (active immediately, no self-signup wait) and returns a one-time
password-set link for the admin to pass on (service role), records it in audit_log.
