# Publishing on GitHub Pages

The app is built as plain files and published free on GitHub Pages (D-029). It talks straight to the
Supabase project, and the database decides what each person can see and change.

Site address: `https://dragonrush69.github.io/pipeline-crm/`

## One-off setup

### 1. GitHub: turn on Pages
Repository → **Settings → Pages** → under *Build and deployment*, set **Source** to **GitHub Actions**.

### 2. GitHub: add the two public Supabase values
Repository → **Settings → Secrets and variables → Actions → Variables** tab → **New repository variable**:

| Name | Value (from Supabase → Project Settings → API) |
|------|------|
| `SUPABASE_URL` | Project URL, e.g. `https://yjodfdfhftpuhkaafgcp.supabase.co` |
| `SUPABASE_ANON_KEY` | The **anon / publishable** key |

Both are public by design. **Never** add the `service_role` / secret key anywhere in GitHub.

### 3. Supabase: tell sign-in about the site
Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://dragonrush69.github.io/pipeline-crm/`
- **Redirect URLs**: add `https://dragonrush69.github.io/pipeline-crm/auth/callback/`

### 4. Google sign-in
1. In Google Cloud Console → **APIs & Services → Credentials** → **Create credentials → OAuth client ID** → *Web application*.
2. **Authorised redirect URI**: `https://yjodfdfhftpuhkaafgcp.supabase.co/auth/v1/callback`
3. Copy the client ID and secret into Supabase → **Authentication → Sign In / Providers → Google**, and turn it on.
   Paste the secret there yourself; it never goes in the repository or in chat.

## Publishing
Every push to `main` publishes the site (the **Publish to GitHub Pages** workflow). You can also run it by hand
from the **Actions** tab.

## Checks the publish makes
- Both Supabase values are present, and the key isn't a secret key.
- The built files contain no secret keys and no test sign-in (S-10, S-12).
