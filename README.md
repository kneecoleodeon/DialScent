# DialScent by Auly

Online appointment booking and 10-stamp sauna loyalty web application for DialScent by Auly.

## Security Notes
- Never commit `.env` files, API secrets, `service_role` keys, or database backups to this repository.
- Only public client configuration belongs in `supabase-config.js`.
- All data access is enforced server-side via Supabase Row-Level Security (RLS) policies and validated RPC functions.
