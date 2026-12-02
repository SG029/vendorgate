// Vercel serverless function: turns the verification flags into a clear,
// friendly vendor email using Google Gemini. If GEMINI_API_KEY isn't set,
// it returns 501 and the app keeps its rule-based template email.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(501).json({ error: 'AI not configured' });

  const { vendor, decision, flags = [], runId, template } = req.body || {};
  const vendorFacing = flags.filter((f) => f.outcome === 'pending' && f.action).map((f) => f.action);

  const prompt = `You write vendor-onboarding emails for a procurement team.
Vendor: ${vendor?.legalName}
Decision: ${decision}
Reference: ${runId}
${decision === 'Pending' ? `Things the vendor must fix:\n${vendorFacing.map((a) => `- ${a}`).join('\n')}` : ''}
${decision === 'Rejected' ? 'IMPORTANT: Do NOT reveal why it was rejected or any fraud signals. Ask them to contact procurement via the phone number on their existing contract.' : ''}

Rules: plain, warm, professional. Under 140 words. Use bullet points (•) for the list of fixes. Do not invent requirements beyond those listed. Sign off as "Procurement Operations".
Reply ONLY with JSON: {"subject": "...", "body": "..."}

Rule-based draft for reference:
${template?.body || ''}`;

  const model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 800 },
      }),
    });
    if (!r.ok) return res.status(502).json({ error: `Gemini error ${r.status}: ${(await r.text()).slice(0, 200)}` });
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return res.status(200).json({ subject: json.subject, body: json.body });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
