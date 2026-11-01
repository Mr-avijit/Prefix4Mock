# Google OAuth Consent Screen Branding Setup Guide

This guide details the exact manual steps required in the Google Cloud Platform (GCP) Console and Supabase Dashboard to ensure that the Google Login consent screen displays the official **Prefix4Mock** brand, logos, and correct contact information.

> [!NOTE]
> Changes to the Google Consent Screen branding (App name, logo, support emails) must be performed inside the Google Cloud Console. Frontend application code cannot override GCP-level branding configuration.

---

## 1. Google Cloud Console Configuration

1. Log in to the [Google Cloud Console](https://console.cloud.google.com/).
2. Select your project from the top dropdown menu.
3. Open the navigation menu on the left and navigate to **APIs & Services** -> **OAuth consent screen**.

### OAuth Consent Screen Settings
Update the fields in the **Edit App Registration** form as follows:

1. **App Information**:
   * **App name**: `Prefix4Mock`
   * **User support email**: *Select your active support email (e.g., support@prefix4mock.com or administrator account email).*
   * **App logo**: *Upload an email-safe square PNG logo of Prefix4Mock (under 1MB).*
2. **App Domain**:
   * **Application home page**: `http://localhost:3000` (for local dev) or your production domain (e.g., `https://prefix4mock.com`).
   * **Application privacy policy link**: Home page URL with `/privacy` path.
   * **Application terms of service link**: Home page URL with `/terms` path.
3. **Authorized Domains**:
   * Add the root domain of your application (e.g., `prefix4mock.com`).
   * Add the Supabase Auth domain for your project (e.g., `supabase.co` or your specific Supabase host `oeqhtwianluoghquplkl.supabase.co`).
4. **Developer Contact Information**:
   * **Email addresses**: *Specify the technical contact email address.*

---

## 2. OAuth Scopes
For user identity resolution, Prefix4Mock requires only basic, non-sensitive scopes:
1. `.../auth/userinfo.email` (See and download primary email address)
2. `.../auth/userinfo.profile` (See personal info, including public info and profile picture)
3. `openid` (Associate your profile with a Google account)

Select **Save and Continue** on the Scopes screen.

---

## 3. Publishing Status / Audience
* **Publishing Status**: 
  * While in development/testing, keep the status as **Testing**. You will need to explicitly add test users under the **Test users** section (up to 100 emails) to allow them to log in.
  * When ready for production, click **Publish App** to change status to **In Production** and remove test-user restrictions.

---

## 4. Credentials Setup (OAuth Client ID)

1. Navigate to **APIs & Services** -> **Credentials**.
2. Click **+ Create Credentials** and select **OAuth client ID**.
3. Set the **Application type** to **Web application**.
4. Set the **Name** to `Prefix4Mock Web Client`.
5. **Authorized JavaScript origins**:
   * `http://localhost:3000` (Local development)
   * `https://oeqhtwianluoghquplkl.supabase.co` (Supabase API domain)
   * *Your production application URLs (e.g., `https://prefix4mock.com` or `https://www.prefix4mock.com`)*
6. **Authorized redirect URIs**:
   * `https://oeqhtwianluoghquplkl.supabase.co/auth/v1/callback` (Required: Redirects OAuth callback back to your Supabase project callback endpoint)
7. Click **Create** and securely copy the generated **Client ID** and **Client Secret**.

---

## 5. Supabase Dashboard Google Provider Configuration

1. Log in to the [Supabase Dashboard](https://supabase.com/dashboard).
2. Select your project `oeqhtwianluoghquplkl`.
3. Navigate to **Authentication** -> **Providers** -> **Google**.
4. Configure the settings:
   * Toggle **Enable Google provider** to `ON`.
   * **Client ID**: *Paste the Client ID from step 4.*
   * **Client Secret**: *Paste the Client Secret from step 4.*
5. Save the configuration.

---

## 6. Variables Safety

> [!WARNING]
> Do NOT store client secrets inside the `.env` or `.env.local` frontend variables. Exposing keys prefixed with `NEXT_PUBLIC_` compromises security. All OAuth Handlers (`signInWithOAuth`) route through Supabase client callbacks, keeping client secrets securely handled in the Supabase server edge.
