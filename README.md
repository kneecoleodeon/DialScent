# DialScent by Auly

Online appointment booking and 10-stamp sauna loyalty web application for DialScent by Auly.

## Folder Structure
- `index.html` — Client portal entry point
- `owner/index.html` — Owner portal entry point
- `src/client/` — Client portal scripts & styles (`app.js`, `styles.css`)
- `src/owner/` — Owner portal scripts & styles (`app.js`, `styles.css`)
- `src/config/` — Public client configuration (`supabase-config.js`)
- `assets/` — Static images & branding assets
- `_headers` / `vercel.json` — Security headers for Cloudflare Pages & Vercel

## Security Notes
- Never commit `.env` files, API secrets, `service_role` keys, or database backups to this repository.
- Only public client configuration belongs in `src/config/supabase-config.js`.
- All data access is enforced server-side via Supabase Row-Level Security (RLS) policies and validated RPC functions.
