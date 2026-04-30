# Know by Heart — Project Context

## What this is
A web app for chronic heart disease patients to log daily symptoms, 
diet, sleep, stress, and exercise. An AI synthesizes their entries 
into a structured clinical report they can bring to cardiology appointments.

## Tech stack
- Framework: Next.js (React)
- Database & auth: Supabase
- Styling: Tailwind CSS
- AI: Anthropic Claude API (claude-sonnet-4-6)
- PDF export: react-pdf
- Hosting: Vercel

## Core features to build (in order)
1. User signup / login (Supabase auth)
2. Daily check-in form (symptoms, diet, sleep, stress, exercise)
3. Entries saved to Supabase database
4. AI report generation from past 7-30 days of entries
5. Report display + PDF export

## Coding preferences
- Keep components small and readable
- Add comments explaining what each section does
- Prefer simple, explicit code over clever shortcuts
- Ask before making large structural changes
