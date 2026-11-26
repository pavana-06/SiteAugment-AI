# SRM University–AP Website and Portal

A full university website and role-based portal for **SRM University–AP, Amaravati**. The public site is paired with a MySQL-backed system for student access, university operations and admissions.

## Included

- Public university website: Home, About, Academics, Admissions, Faculty, News & Events, Campus Life and Contact
- Online admissions application form with status tracking for officials
- Secure password hashing with `bcrypt`
- Signed, HTTP-only authentication session cookie
- Student portal: timetable, attendance, grades, fee status, notices and course materials
- Official/admin dashboard: publish notices and events, review applicants, update student records, add faculty
- MySQL relational database schema and starter data
- Responsive layout for mobile, tablet and desktop

## Run locally

1. Open a terminal in this folder.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Create your private environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Edit `.env` with the local MySQL username/password and replace both secret values with strong, private values.
5. Create and seed the portal database:

   ```powershell
   npm run setup-db
   ```

6. Start the website:

   ```powershell
   npm start
   ```

7. Open `http://localhost:4000` (or the `PORT` selected in `.env`).

## Demo accounts

These accounts are added by `npm run setup-db` for local testing only:

| Role | Email | Password |
| --- | --- | --- |
| Student | `aarav.sharma@srm.edu.in` | `Welcome@2026` |
| Official | `academics@srm.edu.in` | `Welcome@2026` |
| Admin | `admin@srm.edu.in` | `Welcome@2026` |

Change or remove these accounts before making the portal public.

## Add official assets

Place SRM University–AP approved assets in [`public/assets`](public/assets):

- official logo (`srm-logo.svg` or `srm-logo.png`)
- hero image (`campus-hero.jpg`)
- gallery images (`campus-gallery-1.jpg` through `campus-gallery-4.jpg`)

The current `srm-ap-mark.svg` is a clearly-labelled temporary mark. Replace it with the official logo before publication. The gallery currently uses abstract campus-style colour panels so it stays polished without using unapproved images.

## Important production hardening

This is a connected foundation, not a finished production deployment. Before making it public, use HTTPS, a managed MySQL service and strong environment secrets; change the official invite code; set up email verification/password recovery; add rate limiting and audit logs; restrict official onboarding to an approved HR/IT workflow; and apply SRM’s approved branding, content and privacy policy.
