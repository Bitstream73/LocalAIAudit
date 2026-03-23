# LocalAIAudit — AI Readiness Audit for Local Businesses

Lead-gen micro-SaaS: business owner enters their name + type, gets a personalized "AI Readiness Audit" with 4 automation opportunities, a quick win, and a CTA to book a consulting call.

## Stack
- Node.js + Express (ESM)
- Gemini 2.0 Flash for audit generation
- JSON file lead log (Railway volume for persistence)
- Single-file server, no build step

## Environment variables (Railway)

| Var | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Google AI key for audit generation |
| `PORT` | Auto | Set by Railway |
| `CAL_LINK` | Optional | Booking URL (default: `https://cal.com/jakob-consulting`) |
| `ADMIN_KEY` | Optional | Key to access `/admin/leads` lead list |
| `DATA_DIR` | Optional | Path to persist leads.json (Railway volume mount) |

## Local dev

```bash
npm install
GEMINI_API_KEY=your_key node server.js
```

Open http://localhost:3000

## Deploy to Railway

1. Push to GitHub
2. New Railway project → Deploy from GitHub
3. Set `GEMINI_API_KEY` env var
4. Optionally add a volume at `/data` and set `DATA_DIR=/data`
5. Done

## Routes

- `GET /` — Landing page with audit form
- `POST /audit` — Submit form, generate audit, redirect to result
- `GET /audit/:slug` — Shareable audit result page (printable)
- `GET /admin/leads?key=<ADMIN_KEY>` — View all lead submissions
- `GET /health` — Health check
