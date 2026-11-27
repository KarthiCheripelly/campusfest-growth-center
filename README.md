# CampusFest Growth Center — Challenge A (Attendee Growth)

**Author:** Cheripelly Karthik · [Portfolio](https://cheripelly-karthik-portfolio-22.vercel.app) · [Live demo](https://campusfest-growth-center-gray.vercel.app) · Strategy slides: [`docs/Growth_Strategy_Cheripelly_Karthik.pdf`](docs/Growth_Strategy_Cheripelly_Karthik.pdf)

A working command center for the festival team:
- **Overview:** the whole funnel and target vs actual.
- **Campaigns:** a scorecard per campaign, with editing.
- **Decide:** scale / fix / stop advice and a what-if budget planner.
- **Tasks:** owners, deadlines and status.
- **Data:** edit the daily numbers and the targets.
- **AI Growth Analyst:** a chatbot that answers from the live saved data and proposes tasks you confirm.

## Run it

```bash
cd growth-center
npm install
echo GEMINI_API_KEY=your-key > .env.local        # free key from aistudio.google.com (or ANTHROPIC_API_KEY)
npm run dev                                      # http://localhost:3000
```

**Reset data** (top right) restores the original dataset. All edits save to `data/db.json`.

To rebuild the seed from the Excel file:

```bash
python scripts/build_seed.py "Attendee Dataset.xlsx" data/seed.json
```

## Data: sourced facts vs assumptions

**Source:** `Attendee Dataset.xlsx`. It describes CampusFest 2025, a fictional event held 12–13 Apr 2025. It covers 7 campaigns and 481 daily rows, plus people, engagement, registrations, status history and check-ins.

**Cleaning (from the dataset's own "Read me" sheet):**
- Removed repeated IDs left by import retries: 2 daily rows, 20 check-ins and 4 status-history rows.
- Each registration counts at its latest status.

**Definitions:**

| Measure | Rule |
|---|---|
| People | Identified **external** people. Internal (40), staff (10) and test (10) people are excluded. |
| Registrations | Registrations by external people. |
| Attendee | A **unique** external person with a check-in that is `admitted` **and** `verified`. Denied, pending and unverified scans (80) and repeat scans are not counted. |
| Attribution | The campaign on the person's record. Walk-ins (125) have no campaign. |
| Views, clicks, reach | Anonymous counts. They are **not** unique people. |

**Key results (original data):**

| | Actual | Revised target | % of target |
|---|---|---|---|
| Identified people | 3,625 | 3,600 | 101% |
| Registrations | 2,800 | 3,200 | 88% |
| Unique visitors | **2,050** | 2,200 | 93% |
| Spend | ₹2,74,000 | ₹3,00,000 | 91% |

Overall, each attendee cost ₹134 and each registration cost ₹98. 73% of registrations turned into attendees.

| Campaign | Spend | Sign-ups | Attended | ₹ / attendee | Verdict |
|---|---|---|---|---|---|
| Student Referrals | ₹19k | 350 | 275 | 69 | scale |
| Organic Search | ₹14k | 250 | 195 | 72 | scale |
| College Partnerships | ₹31k | 450 | 385 | 81 | scale |
| Community Groups | ₹16k | 200 | 165 | 97 | scale |
| Campus Ambassadors | ₹42k | 520 | 390 | 108 | scale |
| Paid Social | ₹93k | 680 | 340 | 274 | stop / rework |
| Creator Partners | ₹59k | 350 | 175 | 337 | stop / rework |

Paid Social and Creator Partners used **55% of the spend** but brought in **27% of the attendees**. Their weak point is show-up: only 50% of their sign-ups came, against about 80% for the peer-driven channels.

**Assumptions (not evidence):**
- Campaign budgets start equal to actual spend rounded to the nearest ₹1,000, because the data has only a total budget. They can be edited.
- The what-if planner assumes each campaign keeps its past cost per attendee, but every doubling of spend makes it about 30% less efficient (attendees grow with spend^0.62). It ignores venue capacity.
- The data cannot prove cause and effect. For example, it cannot show that a campaign *created* extra attendees.

**Verdict rules** compare each campaign with the average cost per attendee across all campaigns:

| Verdict | Rule |
|---|---|
| Scale | At least 20% cheaper than average, and show-up rate not more than 5 points below average. |
| Stop | At least 50% more expensive than average. |
| Fix | At least 15% more expensive than average, or show-up rate 10 or more points below average. |
| Watch | Anything else. |

## How the AI analyst works

- **Model:** Google Gemini (`gemini-3.1-flash-lite`, free tier) through the `@google/genai` SDK, with a tool-calling loop (`src/app/api/chat/route.ts`). If Gemini is busy it retries and falls back to `gemini-3.5-flash` / `gemini-3.8-flash`. If only `ANTHROPIC_API_KEY` is set, the same tools run on Claude (`claude-opus-5-5`).
- **No made-up numbers:** the system prompt makes Claude call tools before it states any number. The tools read the live saved data on every question, so answers change when the data changes.
- **Tools:**
  - `get_overview`, `get_campaigns`, `get_weekly_trend`, `list_tasks`
  - `query_data`: flexible counts and sums over raw tables, for questions the other tools don't cover
  - `what_if_budget`
  - `calculate`: exact arithmetic
- **Insight to action:** `propose_task` and `propose_campaign_change` only *propose*. The UI shows **Confirm / Dismiss**. On Confirm the change saves, and the AI is told what happened so follow-up questions stay correct.
- **Honesty rules:** the analyst separates evidence from assumptions. It says plainly when the data can't answer, for example age, college, city, revenue or satisfaction.
- **Errors:** unknown fields or campaigns come back as tool errors, so the model can correct itself instead of guessing.

## Tools used

- Next.js 16 (App Router), TypeScript, Tailwind CSS, Recharts
- Google Gen AI SDK (Gemini), Anthropic SDK (optional)
- Python + pandas for cleaning the data

## Known limitations

- Storage is a JSON file. It's fine for a demo and a single server. On serverless hosting such as Vercel the disk is temporary, so use `DB_PATH=/tmp/db.json` (changes last only while that instance runs) or move to Supabase or Postgres for real persistence.
- There are no logins or user roles.
- Chat history lives in the browser tab only.
- Projections are simple models, not forecasts.
- Free Gemini tier can be slow or busy at peak times; answers usually take 3–6 seconds.

## Chatbot test log (2026-11-27, original data)
| Question | Result |
|---|---|
| Are we on track vs visitor target? | 2,050 vs 2,200, gap 150 (93.2%) ✔ |
| Which to stop / scale? | Stop Paid Social (₹274) & Creators (₹337); scale the 5 peer channels ✔ |
| Create a task for it | Proposed 2 tasks with correct owners; saved only on Confirm ✔ |
| Average age of attendees? | Said data has no age field ✔ |
| Move ₹30k Paid Social → Ambassadors | +45 attendees, assumption stated ✔ |
