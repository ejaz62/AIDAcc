# Deploying AIDA

This guide takes the application from your computer to a live website using
**Supabase** (PostgreSQL database) and **Vercel** (hosting). Steps marked
**You** need your own accounts or secrets. Secrets are only ever typed into
`.env.local` (never committed) or the Vercel dashboard. Never paste them into
code, chat or documents.

---

## 1. Supabase database

> **Status (17 Nov 2026):** done. The project is in region ap-southeast-2 (Sydney), its tables are
> created, all tests pass against it, and `.env.local` points at it. Remaining for you: step 6.

1. **You:** create a project at <https://supabase.com/dashboard> (generated database password; save it).
2. **You:** in **Connect → Connection String**, copy the **Transaction pooler** string (port 6543) into
   `.env.supabase.local` as `SUPABASE_TRANSACTION_URL`, and the password as `SUPABASE_DB_PASSWORD`.
   The Session pooler string (port 5432) is the same with the port changed (`SUPABASE_SESSION_URL`).
   This file is git-ignored; strings may keep their `[YOUR-PASSWORD]` placeholder.
3. **You:** *Project Settings → Database → SSL Configuration → Download certificate*. It is stored in the
   repository as `certs/supabase-ca.crt` (a public certificate, not a secret). All connections to Supabase
   are encrypted **and verified** against it (`src/lib/db-ssl.ts`; migrations via `sslcert`/`sslaccept=strict`).
4. **Developer:** check, migrate and test without touching `.env.local`:
   ```bash
   npm run db:check -- --supabase-file          # read-only connection check
   npm run supabase -- npx prisma migrate deploy  # create/update tables
   npm run supabase -- npx vitest run             # full test suite against Supabase
   ```
5. **Developer:** point the local site at Supabase (the local settings are saved in `.env.localdb.local`):
   ```bash
   npm run use-db -- supabase    # switch back any time with: npm run use-db -- local
   ```
6. **You:** create your own staff account (you type the password; it is never shown or stored in plain text):
   ```bash
   npm run admin:create
   ```
7. **Developer:** after a release that adds knowledge-base sections, load them (adds missing sections and FAQ
   questions only; never overwrites staff edits):
   ```bash
   npm run supabase -- npm run kb:seed
   ```

## 2. Code on GitHub

> **Status (17 Nov 2026):** done — private repository `ejaz62/AIDAcc`, branch `main`.

1. **You:** create an empty **private** repository on GitHub (no README or licence).
2. Push this project to it:
   ```bash
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

## 3. Vercel hosting

> **Status (17 Nov 2026):** project `aid-acc` (https://aid-acc.vercel.app) created and its environment
> variables added (generated into the git-ignored `.env.vercel.local`, with production-only secrets).

1. **You:** sign in at <https://vercel.com> with GitHub, choose **Add New → Project** and import the repository.
   The framework is detected as Next.js automatically. Leave the build settings as they are: Vercel runs
   `npm run vercel-build`, which applies any new database migrations and then builds.
2. **You:** before the first deploy, add these **Environment Variables** (Production and Preview):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Copy from your `.env.local` (Supabase transaction pooler, port 6543, `?pgbouncer=true`) |
   | `DIRECT_URL` | Copy from your `.env.local` (session pooler, port 5432, with `sslmode=require&sslcert=certs/supabase-ca.crt&sslaccept=strict`) |
   | `IP_HASH_SALT` | New random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `BETTER_AUTH_SECRET` | New random value: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
   | `BETTER_AUTH_URL` | The site's public address, e.g. `https://aida-xyz.vercel.app` (later your own domain) |
   | `SITE_URL` | Same as `BETTER_AUTH_URL` |
   | `CRON_SECRET` | New random value (as above). Vercel sends it to the daily job |
   | `ALLOW_SEARCH_INDEXING` | Leave **empty** until launch day |
   | `EMAIL_PROVIDER` etc. | Optional, see section 5 (Email) |

   Use **new** random values for production. Do not reuse the ones from your local `.env.local`.
3. **You:** click **Deploy**. When it finishes, open the site.
4. **Developer:** run the post-deploy checks (section 4).
5. **Later, you:** add your own domain under **Project → Settings → Domains**, then update
   `BETTER_AUTH_URL` and `SITE_URL` to it and redeploy.

## 4. Post-deploy checks

- `https://<site>/api/health` returns `{"status":"ok","database":"ok"}`
- Home, About, Programmes, Register Interest, Contact and Privacy load on desktop and mobile
- A test Register Interest submission appears in **Admin → Registrations** (then delete it)
- Staff sign-in, sign-out and **My account → Change password** work
- `https://<site>/robots.txt` shows `Disallow: /` (indexing is still blocked)
- Security headers are present (e.g. check with <https://securityheaders.com>)
- Vercel → **Settings → Cron Jobs** lists `/api/cron/daily` (runs daily at 03:17 UTC)

## 5. Email (optional until you want real emails)

Without these settings the site runs in **preview mode**: confirmation emails and staff
notifications are recorded in **Admin → Emails** (so you can check them) but not sent.

1. **You:** create an account at <https://resend.com>, add the domain AIDA will send from under
   **Domains**, and add the DNS records it shows at your domain provider. Wait until it shows *Verified*.
2. **You:** create an API key (*Sending access* is enough).
3. **You:** add these to Vercel (and to `.env.local` if you want real emails locally):

   | Variable | Value |
   | --- | --- |
   | `EMAIL_PROVIDER` | `resend` |
   | `RESEND_API_KEY` | the API key |
   | `EMAIL_FROM` | e.g. `AIDA <noreply@your-verified-domain>` |
   | `EMAIL_REPLY_TO` | optional, e.g. the official enquiries address |

   **Quick start without a domain:** Resend lets you send from `AIDA <onboarding@resend.dev>`, but only to the
   email address of the Resend account itself. Sign up with the owner's Gmail and staff alerts (new admission
   applications) reach that Gmail. Confirmations to applicants need a verified domain.

4. Redeploy, then use **Admin → Emails → Send me a test email**.
5. Each staff member chooses *instant alerts*, *daily summary* or *no emails* under **My account**.

### 5a. Sending from AIDA's Gmail (free; needed for activation codes)

Activation codes are emailed to students automatically when staff verify a payment. Resend's test sender can only
reach the account owner's inbox, so use Gmail instead:

1. On the Gmail account that should send (2-Step Verification must be on), open
   https://myaccount.google.com/apppasswords, create an app password named "AIDA website", and copy it.
2. In Vercel → Project → Settings → Environment Variables (Production) set `EMAIL_PROVIDER` = `gmail`,
   `GMAIL_USER` = that Gmail address, and `GMAIL_APP_PASSWORD` = the app password (type: Secret). Redeploy.
   (If `EMAIL_PROVIDER` is already `resend`, you can leave it: Gmail is used automatically once both Gmail settings exist.)
3. Admin → Emails → "Send test email" should now say it was sent through Gmail.

Gmail allows about 500 emails a day. All website emails (staff alerts and confirmations) then go out from this
Gmail account. Activation-code emails are logged with the code masked and are never retried automatically; if one
fails, staff see the code once and can send it by hand, or click "Send a new code".

## 5b. Student Portal — Google sign-in

Students sign in with Google. This needs a free OAuth client from Google Cloud (no billing required):

1. Google Cloud Console → APIs & Services → OAuth consent screen: app name "AIDA Student Portal", user type External, scopes: email, profile, openid. Publish the app (status "In production") so any Gmail user can sign in.
2. Credentials → Create credentials → OAuth client ID → Web application.
   - Authorised JavaScript origin: `https://learnwithaida.vercel.app`
   - Authorised redirect URI: `https://learnwithaida.vercel.app/api/student-auth/callback/google`
3. In Vercel → Project → Settings → Environment Variables (Production), add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (mark the secret as Sensitive), then redeploy.

Activation codes are hashed with `BETTER_AUTH_SECRET`: changing that secret makes all unused codes invalid (redeemed access is not affected).

## 6. Launch-day checklist

1. Privacy notice reviewed by someone qualified, and the data controller details completed.
2. **Admin → Site details**: official contact details and About content entered, **Save and publish**.
3. **Admin → Site details**: untick the *development preview* notice and publish.
4. **Admin → Programmes**: verified programmes published.
5. Vercel: set `ALLOW_SEARCH_INDEXING` to `true` (Production only) and **redeploy**.
6. Check `robots.txt` now allows indexing and lists the sitemap; submit `https://<site>/sitemap.xml` in Google Search Console.

## Operations

- **Backups:** Supabase takes daily backups on paid plans; on the free plan, export regularly
  (*Database → Backups*) or upgrade before launch.
- **Full backup:** `npm run supabase -- npm run db:backup` only reads the live database. It saves a private file in
  `AIDA-Backups` next to the project and checks it by restoring it into a temporary database.
- **Undo a policy update:** `npm run supabase -- npm run policies:publish -- --restore <policies-before-... file>` puts the
  earlier text back and turns added FAQ questions into drafts. Then redeploy so the pages refresh.
- **Daily job:** queues the staff daily summary, delivers queued emails and retries failed ones, then
  removes rate-limit records older than 30 days, sign-in attempt records older than 90 days, email
  records older than 30 days, and expired sessions. Run it manually with `npm run db:cleanup`.
- **New staff:** **Admin → Staff → Add staff member**. Share the temporary password securely.
- **Schema changes:** create migrations locally with `npm run db:migrate`, commit them, and deploy;
  Vercel applies them automatically.

## Business Questionnaire: automatic WhatsApp delivery

The questionnaire (`/business-questionnaire`) works without this: every submission is saved and shown in Admin. These
steps add the automatic message to +92 322 720 4898, through Meta's official WhatsApp Business Cloud API. The sending
number must be a different one: a number already in use with WhatsApp cannot be registered unless it is deleted there first.

**Test on this computer first.** Only the account owner can do steps 1 to 3. Never paste a key into a chat, email or Git.

1. Register at https://developers.facebook.com/async/registration/. At https://developers.facebook.com/apps choose **Create
   App**, the use case **Connect with customers through WhatsApp**, and select or create a business portfolio. Then
   **Start using the API** opens **API Setup**, with a test sending number. There, add +92 322 720 4898 as the "To" number
   and confirm the code that arrives on that phone.
2. At https://business.facebook.com/settings/ → **System users** → **Add** (role Admin). **Assign assets**: the app (Manage
   app) and the WhatsApp account (full control). **Generate token** with `whatsapp_business_messaging`,
   `whatsapp_business_management` and `business_management`. Note the chosen expiry: sending stops when it passes.
   (The temporary token in API Setup is enough for a first try, but lasts only a few hours.)
3. In `.env.local` fill in `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_BUSINESS_ACCOUNT_ID` (both
   IDs are in API Setup; Meta may call the second one "Messaging account ID") and `WHATSAPP_APP_SECRET` (App settings → Basic). `WHATSAPP_VERIFY_TOKEN` is any random word.
4. `npm run whatsapp -- status` checks them. `npm run whatsapp -- hello` sends Meta's own test message.
5. `npm run whatsapp -- template` sends the text below to Meta for approval; `status` shows when it is approved.
6. Restart the local website and submit a questionnaire. The message must arrive on the phone.
7. Delivery receipts: Meta must reach the webhook over public https. `npm run whatsapp -- receipts` opens port 3999, which
   passes on only `/api/whatsapp/webhook`; point a temporary https tunnel at it. In the app's Use cases → Customize → Configuration,
   enter `https://<tunnel>/api/whatsapp/webhook` and the verify token, and subscribe to **messages**. Without
   receipts, Admin can only say "Sent, delivery not confirmed".

**On the live site,** after the owner's approval: the same settings go into Vercel → Environment Variables (Production,
sensitive), and the webhook address becomes `https://<site>/api/whatsapp/webhook`.

Meta charges for each delivered template message; see its price list for Pakistan before moving from the test number to a
real one. A failed message is tried again by the daily job (up to five times within a week) or from Admin at once.

```text
*New Business Questionnaire*
Reference: {{1}}
Received: {{2}}
Contact: {{3}}

*1. What is your business name?*
{{4}}
*2. Which industry is your business in?*
{{5}}
*3. Where is your business located?*
{{6}}
*4. Which online platforms do you use?*
{{7}}
*5. How do you handle customer enquiries?*
{{8}}
*6. What are your biggest business challenges?*
{{9}}
*7. Which AI solutions interest you?*
{{10}}
*8. How many enquiries do you receive daily?*
{{11}}
*9. When do you want to implement AI?*
{{12}}
*10. What is your role?*
{{13}}

The complete record is in AIDA Admin, under Business Questionnaires.
```
