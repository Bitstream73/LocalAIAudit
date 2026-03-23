/**
 * LocalAIAudit — AI Readiness Audit for local businesses.
 *
 * A lead-gen micro-SaaS: owner enters their business name + type,
 * gets a tailored 1-page "AI Readiness Audit" with 3–5 automation
 * opportunities, plus a CTA to book a consult with Jakob.
 *
 * Stack: Node.js, Express, Gemini (via @google/genai), JSON lead log.
 * Deploy target: Railway.
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Lead log — persisted to DATA_DIR (Railway volume or local ./data)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

// Gemini client — GEMINI_API_KEY must be set in Railway env
const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const CAL_LINK = process.env.CAL_LINK || 'https://cal.com/jakob-consulting';

// ── Helpers ────────────────────────────────────────────────────────────────

function readLeads() {
  try { return JSON.parse(fs.readFileSync(LEADS_FILE, 'utf8')); }
  catch { return []; }
}

function appendLead(lead) {
  const leads = readLeads();
  leads.push(lead);
  try { fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2)); }
  catch (err) { console.error('[leads] write error:', err.message); }
}

/** Generate a URL-safe slug from a string. */
function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}

/** Generate a short unique ID (timestamp-based, no deps). */
function shortId() {
  return Date.now().toString(36).toUpperCase();
}

// ── Audit generation ───────────────────────────────────────────────────────

const BUSINESS_TYPES = [
  'Restaurant / Café',
  'Retail Shop',
  'Law Firm / Legal',
  'Medical / Dental Practice',
  'Real Estate Agency',
  'Accounting / Bookkeeping',
  'Hair Salon / Barbershop',
  'Gym / Fitness Studio',
  'Plumber / Electrician / Contractor',
  'Insurance Agency',
  'Auto Repair Shop',
  'Cleaning / Janitorial Service',
  'Marketing / Creative Agency',
  'Tutoring / Education',
  'Veterinary Practice',
  'Photography / Videography',
  'E-Commerce / Online Store',
  'Property Management',
  'HR / Staffing',
  'Other',
];

/**
 * Call Gemini to generate a tailored AI readiness audit.
 * Returns structured JSON: { score, summary, opportunities[], quickWin, roi }.
 */
async function generateAudit(businessName, businessType) {
  if (!gemini) {
    // Fallback: return a canned demo audit when no API key is configured
    return buildDemoAudit(businessName, businessType);
  }

  const prompt = `You are an expert AI consultant specializing in helping small and medium local businesses adopt AI tools to save time and grow revenue.

A business owner has submitted their business for a free AI readiness audit:
- Business name: "${businessName}"
- Business type: "${businessType}"

Generate a concise, specific, actionable AI Readiness Audit for this business. Return ONLY valid JSON with this exact structure:

{
  "score": <number 1-100, their current AI readiness estimate>,
  "summary": "<2-3 sentence plain-English summary of their biggest opportunity area>",
  "opportunities": [
    {
      "title": "<short title, e.g. 'AI-Powered Appointment Booking'>",
      "description": "<2-3 sentences: what it is, how it applies to this specific business, and why it matters>",
      "effort": "<Low | Medium | High>",
      "roi": "<e.g. 'Save 5 hrs/week' or 'Increase bookings by 20%'>"
    }
  ],
  "quickWin": "<The single easiest thing they can implement this week — be very specific>",
  "topTool": "<One specific AI tool or product they should try first, with a one-line reason why>"
}

Rules:
- Exactly 4 opportunities (no more, no less)
- Be SPECIFIC to the business type — no generic advice
- Mention real tools (ChatGPT, Claude, Zapier, HubSpot AI, Google's Duet AI, etc.) where relevant
- Keep each opportunity description under 60 words
- The quickWin should be achievable in under 2 hours with no coding
- Return ONLY the JSON object, no markdown, no prose`;

  try {
    const result = await gemini.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 1024,
        temperature: 0.7,
      },
    });

    const text = result.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    let parsed = JSON.parse(text);

    // Sanitize: ensure arrays/strings exist
    parsed.opportunities = Array.isArray(parsed.opportunities)
      ? parsed.opportunities.slice(0, 5)
      : [];
    parsed.score = Math.max(1, Math.min(100, parseInt(parsed.score) || 50));
    parsed.summary = parsed.summary || '';
    parsed.quickWin = parsed.quickWin || '';
    parsed.topTool = parsed.topTool || '';

    return parsed;
  } catch (err) {
    console.error('[audit] Gemini error:', err.message);
    return buildDemoAudit(businessName, businessType);
  }
}

/** Fallback audit when Gemini is unavailable. Keeps the app usable for demos. */
function buildDemoAudit(businessName, businessType) {
  return {
    score: 32,
    summary: `${businessName} is operating with significant AI potential still untapped. Most ${businessType.toLowerCase()} businesses at this stage can save 8–15 hours per week by automating customer communication and administrative tasks — without hiring additional staff.`,
    opportunities: [
      {
        title: 'AI Customer Q&A Chatbot',
        description: `Add a chatbot to your website that answers common questions 24/7 — hours, pricing, FAQs — without any staff involvement. Tools like Tidio or Intercom AI can be live in under an hour and handle 60–80% of routine inquiries.`,
        effort: 'Low',
        roi: 'Save 3–5 hrs/week on phone/email',
      },
      {
        title: 'Automated Review Responses',
        description: `Use ChatGPT or a tool like Birdeye to auto-draft responses to Google and Yelp reviews. Responding to reviews improves your local SEO ranking and shows potential customers you're engaged — without spending 30 min per response.`,
        effort: 'Low',
        roi: 'Improve local search ranking in 30 days',
      },
      {
        title: 'AI-Assisted Social Media Content',
        description: `Tools like Buffer AI or Jasper can generate a week's worth of social posts from a single prompt. Describe a product, service, or promotion and get 5 ready-to-post captions in under 5 minutes.`,
        effort: 'Low',
        roi: 'Cut content creation time by 70%',
      },
      {
        title: 'Smart Follow-Up Automation',
        description: `Connect your booking system or CRM to a tool like Zapier + AI to automatically send personalized follow-up emails after appointments or purchases. Increases repeat business without manual outreach.`,
        effort: 'Medium',
        roi: 'Increase repeat visits by 15–25%',
      },
    ],
    quickWin: 'Sign up for ChatGPT Plus ($20/month), then spend 20 minutes writing a prompt that describes your most common customer question. Test it on 10 real questions. You\'ll have a working AI responder by end of day.',
    topTool: 'ChatGPT Plus — the fastest path from zero to practical AI use, with no technical setup required.',
  };
}

// ── Express app ────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// In-memory cache: auditId → auditData. Survives restarts only via lead log.
// For production persistence, store audits to DATA_DIR.
const auditCache = new Map();

// ── Routes ─────────────────────────────────────────────────────────────────

// GET / — Main landing page with the form
app.get('/', (req, res) => {
  const businessTypeOptions = BUSINESS_TYPES
    .map(t => `<option value="${esc(t)}">${esc(t)}</option>`)
    .join('\n              ');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Free AI Readiness Audit — Is Your Business AI-Ready?</title>
  <meta name="description" content="Get a free, personalized AI readiness audit for your local business. Find out exactly which AI tools can save you time and grow your revenue — in under 60 seconds.">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg: #0f0f13;
      --card: #18181f;
      --border: rgba(255,255,255,0.08);
      --accent: #6c63ff;
      --accent2: #00d4ff;
      --text: #e8e8f0;
      --muted: #888899;
      --green: #00e096;
      --radius: 12px;
      --font: 'Inter', system-ui, -apple-system, sans-serif;
    }

    body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--font);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }

    /* ── Hero ── */
    .hero {
      background: linear-gradient(135deg, #0f0f13 0%, #1a1030 50%, #0f0f13 100%);
      padding: 80px 20px 60px;
      text-align: center;
      border-bottom: 1px solid var(--border);
    }

    .hero-badge {
      display: inline-block;
      background: rgba(108,99,255,0.15);
      color: var(--accent);
      border: 1px solid rgba(108,99,255,0.3);
      padding: 6px 16px;
      border-radius: 100px;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 24px;
    }

    h1 {
      font-size: clamp(2rem, 5vw, 3.5rem);
      font-weight: 800;
      line-height: 1.15;
      margin-bottom: 20px;
      background: linear-gradient(135deg, #fff 0%, var(--accent2) 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    .hero-sub {
      font-size: 1.2rem;
      color: var(--muted);
      max-width: 560px;
      margin: 0 auto 16px;
      line-height: 1.6;
    }

    .hero-proof {
      font-size: 13px;
      color: var(--muted);
      opacity: 0.7;
    }

    /* ── Form card ── */
    .form-wrap {
      max-width: 520px;
      margin: -30px auto 60px;
      padding: 0 20px;
      position: relative;
      z-index: 10;
    }

    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 36px 32px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.4), 0 0 0 1px rgba(108,99,255,0.1);
    }

    .form-label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 8px;
      margin-top: 20px;
    }

    .form-label:first-child { margin-top: 0; }

    input, select {
      width: 100%;
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: 16px;
      font-family: var(--font);
      padding: 12px 16px;
      outline: none;
      transition: border-color 0.2s;
    }

    input::placeholder { color: var(--muted); opacity: 0.6; }

    input:focus, select:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px rgba(108,99,255,0.15);
    }

    select { cursor: pointer; }
    select option { background: #222; }

    .btn {
      display: block;
      width: 100%;
      margin-top: 28px;
      padding: 16px;
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      color: #fff;
      font-size: 16px;
      font-weight: 700;
      font-family: var(--font);
      border: none;
      border-radius: 8px;
      cursor: pointer;
      transition: opacity 0.2s, transform 0.1s;
      letter-spacing: 0.02em;
    }

    .btn:hover { opacity: 0.9; }
    .btn:active { transform: scale(0.99); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }

    .form-note {
      text-align: center;
      font-size: 12px;
      color: var(--muted);
      margin-top: 12px;
      opacity: 0.7;
    }

    /* ── Social proof ── */
    .proof-strip {
      display: flex;
      justify-content: center;
      gap: 32px;
      flex-wrap: wrap;
      padding: 20px;
      max-width: 600px;
      margin: 0 auto 60px;
    }

    .proof-item {
      text-align: center;
    }

    .proof-num {
      font-size: 2rem;
      font-weight: 800;
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    .proof-label {
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
    }

    /* ── How it works ── */
    .how {
      max-width: 720px;
      margin: 0 auto 80px;
      padding: 0 20px;
    }

    .section-title {
      text-align: center;
      font-size: 1.6rem;
      font-weight: 700;
      margin-bottom: 36px;
    }

    .steps {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 20px;
    }

    .step {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 24px 20px;
      text-align: center;
    }

    .step-icon {
      font-size: 2rem;
      margin-bottom: 12px;
    }

    .step-title {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 8px;
    }

    .step-desc {
      font-size: 13px;
      color: var(--muted);
      line-height: 1.5;
    }

    /* ── Footer ── */
    footer {
      margin-top: auto;
      padding: 24px 20px;
      text-align: center;
      font-size: 13px;
      color: var(--muted);
      border-top: 1px solid var(--border);
    }

    footer a { color: var(--accent); text-decoration: none; }

    /* ── Loading state ── */
    #loadingOverlay {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(15,15,19,0.92);
      z-index: 100;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 20px;
    }

    #loadingOverlay.active { display: flex; }

    .spinner {
      width: 48px; height: 48px;
      border: 3px solid rgba(108,99,255,0.2);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin { to { transform: rotate(360deg); } }

    .loading-text {
      font-size: 16px;
      color: var(--muted);
      text-align: center;
      max-width: 280px;
      line-height: 1.5;
    }
  </style>
</head>
<body>

<div id="loadingOverlay">
  <div class="spinner"></div>
  <div class="loading-text">Generating your personalized audit...<br><span style="font-size:13px;opacity:0.6;">This takes about 10 seconds</span></div>
</div>

<section class="hero">
  <div class="hero-badge">Free · No signup · Instant results</div>
  <h1>Is Your Business<br>AI-Ready?</h1>
  <p class="hero-sub">Get a free, personalized AI Readiness Audit — find out exactly where AI can save you time and grow your revenue.</p>
  <p class="hero-proof">Takes 30 seconds. No email required.</p>
</section>

<div class="form-wrap">
  <div class="card">
    <form id="auditForm" action="/audit" method="POST">
      <label class="form-label" for="businessName">Your Business Name</label>
      <input
        type="text"
        id="businessName"
        name="businessName"
        placeholder="e.g. Main Street Dental"
        required
        maxlength="100"
        autocomplete="organization"
      >

      <label class="form-label" for="businessType">Type of Business</label>
      <select id="businessType" name="businessType" required>
        <option value="" disabled selected>Select your industry…</option>
        ${businessTypeOptions}
      </select>

      <button type="submit" class="btn" id="submitBtn">
        Get My Free AI Audit →
      </button>
      <p class="form-note">100% free. No spam. No credit card.</p>
    </form>
  </div>
</div>

<div class="proof-strip">
  <div class="proof-item">
    <div class="proof-num">4</div>
    <div class="proof-label">Automation<br>opportunities found</div>
  </div>
  <div class="proof-item">
    <div class="proof-num">&lt;60s</div>
    <div class="proof-label">Time to get<br>your audit</div>
  </div>
  <div class="proof-item">
    <div class="proof-num">$0</div>
    <div class="proof-label">Cost to<br>you</div>
  </div>
</div>

<section class="how">
  <h2 class="section-title">How it works</h2>
  <div class="steps">
    <div class="step">
      <div class="step-icon">📝</div>
      <div class="step-title">Tell us about your business</div>
      <div class="step-desc">Enter your name and industry. That's it — no account needed.</div>
    </div>
    <div class="step">
      <div class="step-icon">🤖</div>
      <div class="step-title">AI analyzes your industry</div>
      <div class="step-desc">Our AI identifies the highest-leverage automation opportunities for your specific business type.</div>
    </div>
    <div class="step">
      <div class="step-icon">📊</div>
      <div class="step-title">Get your personalized report</div>
      <div class="step-desc">Receive 4 specific automation ideas, a quick win, and an AI readiness score — shareable and printable.</div>
    </div>
    <div class="step">
      <div class="step-icon">🚀</div>
      <div class="step-title">Take action</div>
      <div class="step-desc">Implement on your own, or book a free 30-min call to get expert guidance.</div>
    </div>
  </div>
</section>

<footer>
  Built by <a href="${CAL_LINK}" target="_blank">Jakob</a> · AI Strategy Consulting for Local Businesses
</footer>

<script>
  document.getElementById('auditForm').addEventListener('submit', (e) => {
    document.getElementById('loadingOverlay').classList.add('active');
    document.getElementById('submitBtn').disabled = true;
  });
</script>

</body>
</html>`);
});

// POST /audit — Generate and redirect to audit result
app.post('/audit', async (req, res) => {
  const businessName = (req.body.businessName || '').trim().slice(0, 100);
  const businessType = (req.body.businessType || '').trim().slice(0, 100);

  if (!businessName || !businessType) {
    return res.redirect('/?error=missing');
  }

  const id = shortId();
  const slug = `${slugify(businessName)}-${id}`.slice(0, 80);
  const createdAt = new Date().toISOString();
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';

  try {
    const audit = await generateAudit(businessName, businessType);

    const leadRecord = {
      id,
      slug,
      businessName,
      businessType,
      audit,
      createdAt,
      ip,
    };

    appendLead(leadRecord);
    auditCache.set(slug, leadRecord);

    res.redirect(`/audit/${slug}`);
  } catch (err) {
    console.error('[/audit POST]', err.message);
    res.redirect('/?error=generation-failed');
  }
});

// GET /audit/:slug — Show the audit result
app.get('/audit/:slug', (req, res) => {
  const { slug } = req.params;

  // Check memory cache first, then load from leads file
  let record = auditCache.get(slug);
  if (!record) {
    const leads = readLeads();
    record = leads.find(l => l.slug === slug);
    if (record) auditCache.set(slug, record);
  }

  if (!record) {
    return res.status(404).send(notFoundPage());
  }

  const { businessName, businessType, audit, createdAt } = record;
  const shareUrl = `${req.protocol}://${req.get('host')}/audit/${slug}`;
  const dateStr = new Date(createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const scoreColor = audit.score >= 70 ? '#00e096' : audit.score >= 40 ? '#ffcc44' : '#ff6666';
  const scoreLabel = audit.score >= 70 ? 'AI-Ready' : audit.score >= 40 ? 'Getting There' : 'Early Stage';

  const opportunityCards = audit.opportunities.map((op, i) => {
    const effortColor = op.effort === 'Low' ? '#00e096' : op.effort === 'Medium' ? '#ffcc44' : '#ff9966';
    return `
      <div class="opp-card">
        <div class="opp-header">
          <div class="opp-num">${i + 1}</div>
          <div class="opp-title">${esc(op.title)}</div>
          <div class="opp-badges">
            <span class="badge" style="background:${effortColor}22;color:${effortColor};border-color:${effortColor}44;">${esc(op.effort)} effort</span>
          </div>
        </div>
        <div class="opp-desc">${esc(op.description)}</div>
        <div class="opp-roi">💰 ${esc(op.roi)}</div>
      </div>
    `;
  }).join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Readiness Audit — ${esc(businessName)}</title>
  <meta name="description" content="AI Readiness Audit for ${esc(businessName)}: ${esc(audit.summary?.slice(0, 140) || '')}">
  <meta property="og:title" content="AI Readiness Audit — ${esc(businessName)}">
  <meta property="og:description" content="${esc(audit.summary?.slice(0, 200) || '')}">
  <meta property="og:url" content="${esc(shareUrl)}">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg: #0f0f13;
      --card: #18181f;
      --border: rgba(255,255,255,0.08);
      --accent: #6c63ff;
      --accent2: #00d4ff;
      --text: #e8e8f0;
      --muted: #888899;
      --green: #00e096;
      --radius: 12px;
      --font: 'Inter', system-ui, -apple-system, sans-serif;
    }

    @media print {
      body { background: white; color: #111; }
      .no-print { display: none !important; }
      .card, .opp-card { border: 1px solid #ccc; }
    }

    body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--font);
      padding: 0 20px 60px;
      max-width: 800px;
      margin: 0 auto;
    }

    /* ── Header ── */
    .audit-header {
      padding: 40px 0 32px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 32px;
    }

    .audit-breadcrumb {
      font-size: 13px;
      color: var(--muted);
      margin-bottom: 16px;
    }

    .audit-breadcrumb a { color: var(--accent); text-decoration: none; }

    .audit-title {
      font-size: clamp(1.5rem, 4vw, 2.4rem);
      font-weight: 800;
      line-height: 1.2;
      margin-bottom: 8px;
    }

    .audit-meta {
      font-size: 14px;
      color: var(--muted);
    }

    /* ── Score ── */
    .score-row {
      display: flex;
      align-items: center;
      gap: 24px;
      flex-wrap: wrap;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 24px 28px;
      margin-bottom: 28px;
    }

    .score-circle {
      width: 84px; height: 84px;
      border-radius: 50%;
      border: 4px solid ${scoreColor};
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .score-num {
      font-size: 1.8rem;
      font-weight: 800;
      color: ${scoreColor};
      line-height: 1;
    }

    .score-of {
      font-size: 11px;
      color: var(--muted);
    }

    .score-text h2 {
      font-size: 1.1rem;
      font-weight: 700;
      color: ${scoreColor};
      margin-bottom: 6px;
    }

    .score-text p {
      font-size: 14px;
      color: var(--muted);
      line-height: 1.6;
      max-width: 500px;
    }

    /* ── Section headings ── */
    .section-head {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 16px;
      margin-top: 36px;
    }

    /* ── Opportunity cards ── */
    .opp-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px 24px;
      margin-bottom: 14px;
      transition: border-color 0.2s;
    }

    .opp-card:hover { border-color: rgba(108,99,255,0.3); }

    .opp-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }

    .opp-num {
      width: 28px; height: 28px;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      display: flex; align-items: center; justify-content: center;
      font-size: 13px; font-weight: 700;
      flex-shrink: 0;
    }

    .opp-title {
      font-size: 16px;
      font-weight: 700;
      flex: 1;
    }

    .badge {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 100px;
      border: 1px solid;
      white-space: nowrap;
    }

    .opp-desc {
      font-size: 14px;
      color: var(--muted);
      line-height: 1.6;
      margin-bottom: 10px;
    }

    .opp-roi {
      font-size: 13px;
      font-weight: 600;
      color: var(--green);
    }

    /* ── Quick win ── */
    .quickwin-card {
      background: linear-gradient(135deg, rgba(108,99,255,0.1), rgba(0,212,255,0.08));
      border: 1px solid rgba(108,99,255,0.25);
      border-radius: var(--radius);
      padding: 22px 24px;
      margin-bottom: 14px;
    }

    .quickwin-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--accent2);
      margin-bottom: 10px;
    }

    .quickwin-text {
      font-size: 15px;
      line-height: 1.6;
    }

    .toptool-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 18px 24px;
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }

    .toptool-icon { font-size: 1.5rem; flex-shrink: 0; margin-top: 2px; }

    .toptool-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 4px;
    }

    .toptool-text { font-size: 15px; line-height: 1.5; }

    /* ── CTA ── */
    .cta-card {
      background: linear-gradient(135deg, #1a1030, #0f1a30);
      border: 1px solid rgba(108,99,255,0.3);
      border-radius: var(--radius);
      padding: 36px 32px;
      text-align: center;
      margin-top: 40px;
    }

    .cta-tag {
      display: inline-block;
      background: rgba(0,212,255,0.1);
      color: var(--accent2);
      border: 1px solid rgba(0,212,255,0.2);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 5px 14px;
      border-radius: 100px;
      margin-bottom: 18px;
    }

    .cta-heading {
      font-size: clamp(1.3rem, 3vw, 1.8rem);
      font-weight: 800;
      margin-bottom: 14px;
    }

    .cta-sub {
      font-size: 15px;
      color: var(--muted);
      line-height: 1.6;
      max-width: 440px;
      margin: 0 auto 28px;
    }

    .cta-btn {
      display: inline-block;
      padding: 16px 36px;
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      color: #fff;
      font-size: 16px;
      font-weight: 700;
      font-family: var(--font);
      text-decoration: none;
      border-radius: 8px;
      transition: opacity 0.2s;
      margin-bottom: 14px;
    }

    .cta-btn:hover { opacity: 0.9; }

    .cta-note {
      font-size: 13px;
      color: var(--muted);
      opacity: 0.7;
    }

    /* ── Share row ── */
    .share-row {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 24px;
      padding-top: 24px;
      border-top: 1px solid var(--border);
    }

    .share-label {
      font-size: 13px;
      color: var(--muted);
      flex-shrink: 0;
    }

    .share-url {
      flex: 1;
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 12px;
      font-size: 13px;
      color: var(--muted);
      font-family: monospace;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .share-copy {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--text);
      font-family: var(--font);
      font-size: 13px;
      font-weight: 600;
      padding: 8px 16px;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s;
    }

    .share-copy:hover { background: rgba(255,255,255,0.06); }

    .print-btn {
      background: none;
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--muted);
      font-family: var(--font);
      font-size: 13px;
      padding: 8px 14px;
      cursor: pointer;
      flex-shrink: 0;
    }

    .print-btn:hover { color: var(--text); }
  </style>
</head>
<body>

<div class="audit-header">
  <div class="audit-breadcrumb no-print">
    <a href="/">← Run another audit</a>
  </div>
  <h1 class="audit-title">AI Readiness Audit<br>${esc(businessName)}</h1>
  <div class="audit-meta">${esc(businessType)} · Generated ${dateStr}</div>
</div>

<!-- Score -->
<div class="score-row">
  <div class="score-circle">
    <div class="score-num">${audit.score}</div>
    <div class="score-of">/ 100</div>
  </div>
  <div class="score-text">
    <h2>${scoreLabel}</h2>
    <p>${esc(audit.summary)}</p>
  </div>
</div>

<!-- Opportunities -->
<div class="section-head">4 Automation Opportunities</div>
${opportunityCards}

<!-- Quick Win -->
<div class="section-head">⚡ Your Quick Win — Start This Week</div>
<div class="quickwin-card">
  <div class="quickwin-label">Zero-code, under 2 hours</div>
  <div class="quickwin-text">${esc(audit.quickWin)}</div>
</div>

<!-- Top Tool -->
<div class="section-head">🛠️ Top Tool to Try First</div>
<div class="toptool-card">
  <div class="toptool-icon">🤖</div>
  <div>
    <div class="toptool-label">Recommended</div>
    <div class="toptool-text">${esc(audit.topTool)}</div>
  </div>
</div>

<!-- CTA -->
<div class="cta-card no-print">
  <div class="cta-tag">Free 30-min session</div>
  <h2 class="cta-heading">Ready to actually implement this?</h2>
  <p class="cta-sub">Jakob is an AI consultant who works with local businesses to turn audits like this into real, running automations — in days, not months.</p>
  <a href="${CAL_LINK}" target="_blank" class="cta-btn">Book a Free AI Consult →</a>
  <p class="cta-note">No pitch. Just a conversation about what's possible for ${esc(businessName)}.</p>
</div>

<!-- Share row -->
<div class="share-row no-print">
  <span class="share-label">Share this audit:</span>
  <span class="share-url" id="shareUrl">${esc(shareUrl)}</span>
  <button class="share-copy" onclick="copyUrl()">Copy link</button>
  <button class="print-btn" onclick="window.print()">🖨️ Print</button>
</div>

<script>
function copyUrl() {
  navigator.clipboard.writeText(document.getElementById('shareUrl').textContent).then(() => {
    const btn = document.querySelector('.share-copy');
    btn.textContent = '✓ Copied!';
    setTimeout(() => { btn.textContent = 'Copy link'; }, 2000);
  });
}
</script>

</body>
</html>`);
});

// GET /admin/leads — Simple lead viewer (basic auth via ADMIN_KEY env)
app.get('/admin/leads', (req, res) => {
  const adminKey = process.env.ADMIN_KEY;
  const provided = req.query.key || req.headers['x-admin-key'] || '';
  if (adminKey && provided !== adminKey) {
    return res.status(401).json({ error: 'Unauthorized. Pass ?key=<ADMIN_KEY>' });
  }
  const leads = readLeads();
  const summary = leads.map(l => ({
    id: l.id,
    businessName: l.businessName,
    businessType: l.businessType,
    score: l.audit?.score,
    createdAt: l.createdAt,
    slug: l.slug,
  }));
  res.json({ total: leads.length, leads: summary });
});

// GET /health
app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// ── Helpers ────────────────────────────────────────────────────────────────

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function notFoundPage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Not Found</title>
<style>body{background:#0f0f13;color:#e8e8f0;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;gap:16px;}
a{color:#6c63ff;}</style></head><body>
<h1 style="font-size:2rem;">Audit not found</h1>
<p style="color:#888;">This link may have expired or the audit ID is incorrect.</p>
<a href="/">← Run a new audit</a></body></html>`;
}

// ── Start ──────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`LocalAIAudit running on port ${PORT}`);
  if (!gemini) console.warn('⚠️  GEMINI_API_KEY not set — using demo audit fallback');
  console.log(`Lead log: ${LEADS_FILE}`);
});
