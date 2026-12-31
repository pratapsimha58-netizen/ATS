# Starting a new database

## 1. Create the project

1. In Supabase, click **New project**. Choose the organisation, a name and a strong database password. Save the password in your password manager.
2. Choose a region close to the team, such as Mumbai.
3. Consider a paid plan. Free projects pause after about a week of low activity.

## 2. Create the tables

1. Open **SQL Editor** and start a new query.
2. Paste all of `supabase/setup.sql` and click **Run**. It is for an empty database only. If any part fails, nothing is changed.

## 3. Turn on Google sign-in

1. In Supabase, open **Authentication > Providers > Google**. Copy the callback URL shown there.
2. In Google Cloud, use a separate sign-in client for the ATS (yours is called "ATS sign-in"), not the one rec1 uses. Add that callback URL under **Authorized redirect URIs**.
3. Put that client's ID and client secret into Supabase's Google page, switch it on and save.
4. In Supabase, open **Authentication > URL Configuration**. Set the Site URL to `https://sbhire.sbprism.com`. Under Redirect URLs, add:
   - `https://sbhire.sbprism.com/api/auth/callback`
   - `http://localhost:3001/api/auth/callback`

This only lets the ATS know who is signing in. It gives no access to anyone's calendar or Drive.

## 4. Connect the ATS on this computer

In `ats-app/.env.local`, replace these three values. The keys are under **Settings > API Keys** in Supabase.

| Name | Value |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | the project URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | the publishable key |
| SUPABASE_SERVICE_ROLE_KEY | the secret key. Never share it or paste it into chat |

## 5. Make yourself the admin

1. Run the ATS on this computer and sign in with Google once. It will refuse you, which is expected.
2. In the SQL Editor, run this with your own email:

```sql
update public.users set role = 'admin', is_active = true where email = 'YOUR EMAIL';
```

3. Sign in again.

## 6. Go live

1. Set the same three values in the ATS site's settings in Netlify, plus the rec1 link described in `offer-module.md`.
2. Publish the new ATS code. The new values only take effect with a fresh deploy.

## 7. Add the team

Ask each person to sign in once. They will be refused, then appear on the Team page as inactive. Set their role and click **Reactivate**.

Don't use **Invite Member** yet. Supabase's built-in email only reaches people in your Supabase organisation, about 2 an hour, until you add your own email service there.
