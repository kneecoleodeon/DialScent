# DialScent by Auly — Production Web System

Real Supabase-connected booking and 10-stamp sauna loyalty system (Client App + Owner Portal) with zero placeholders or demo data.

## Structure
- `index.html`, `app.js`, `styles.css` — Mobile-first **Client App** (guest menu browsing, sign up/login/OTP/password reset, real-date booking, reschedule, cancel, digital 10-stamp loyalty card + history, live notifications).
- `owner/index.html`, `owner/app.js`, `owner/styles.css` — Desktop **Owner Portal** (live dashboard, calendar, appointments, services CRUD, therapist schedules CRUD, single-use card codes, stamp & reward verification, reports + CSV export, spa settings, password change).
- `supabase-config.js` — Public Supabase URL & publishable key (safe for browser clients under RLS).
- `vercel.json` — Ready-to-deploy security headers for Vercel.

## Run Locally
Start a local static server from inside `dialscent-app/`:

```powershell
cd C:\Users\Nicole\.gemini\antigravity\scratch\DialScentt\dialscent-app
python -m http.server 8080
```

Then open:
- **Client App:** `http://localhost:8080/`
- **Owner Portal:** `http://localhost:8080/owner/`

## First-Time Owner Setup Checklist (3 minutes)
1. Open the **Owner Portal** (`http://localhost:8080/owner/`) and sign in with your Owner account (`owner@dialscent.ph`).
2. Go to **Spa Settings → Owner Account Security** and change your password to your own private password.
3. Go to **Services & Schedules**, review the 26 official DialScent services, and click **`+ Add Therapist`** to add your real therapists and their shift hours (clients cannot book online until at least one available therapist is added).
4. Go to **Loyalty & Card Codes** and click **`+ New Card Code`** whenever you want to issue a single-use code to unlock a client's 10-stamp loyalty card.

## Before Public Launch (Optional)
- In Supabase Auth settings (`Authentication → Email Templates / SMTP`), connect a custom SMTP provider (e.g., Resend or Brevo) if you expect more than 2 new signups/hour — Supabase's free built-in mailer is rate-limited.
- Enable **Leaked Password Protection** in Supabase Dashboard (`Authentication → Password Security`).
- Deploy `dialscent-app/` to Vercel (static site, no build step needed) when you're ready to share a live link with customers.
