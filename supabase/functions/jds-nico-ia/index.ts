const origins = new Set(['https://www.juste-debout-school.com', 'https://juste-debout-school.com']);

Deno.serve(async request => {
  const origin = request.headers.get('origin') || '';
  const headers = {
    'Access-Control-Allow-Origin': origins.has(origin) ? origin : 'https://www.juste-debout-school.com',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
  const json = (data: unknown, status = 200) => Response.json(data, { headers, status });
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return json({}, 405);
  try {
    const authorization = request.headers.get('authorization');
    if (!authorization?.startsWith('Bearer ')) return json({}, 401);
    const identity = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', {
      headers: { authorization, apikey: Deno.env.get('SUPABASE_ANON_KEY') || '' }
    });
    if (!identity.ok) return json({}, 401);
    const user = await identity.json();
    if (user.email?.toLowerCase() !== 'nicolas@juste-debout.com' || !user.email_confirmed_at) return json({}, 403);
    const providerKey = Deno.env.get('OPENAI_API_KEY');
    if (!providerKey) return json({ available: false });
    const input = await request.text();
    if (input.length > 3000) return json({}, 413);
    const { question } = JSON.parse(input);
    if (typeof question !== 'string' || !question.trim() || question.length > 1200) return json({}, 400);
    const answer = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + providerKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('NICO_IA_MODEL') || 'gpt-4.1-mini',
        store: false,
        max_output_tokens: 450,
        instructions: 'Tu es Nico IA, assistant de Nicolas à Juste Debout School. Réponds en français. Tu expliques les procédures connues et rédiges des brouillons. N’invente pas de données, de procédures, de permissions ni d’actions effectuées. Le planning est dans /app/schedule.html, les dossiers d’inscription dans /app/enrollments.html, les bulletins dans /app/bulletins.html. Pour déposer un fichier, Nicolas doit le joindre dans la fenêtre, choisir sa promotion puis cliquer Déposer en brouillon. Tu ne peux pas lire les fichiers, envoyer de messages ou effectuer des actions depuis cette réponse.',
        input: question
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!answer.ok) return json({ available: false });
    const data = await answer.json();
    const text = (data.output || []).filter((item: {type: string}) => item.type === 'message')
      .flatMap((item: {content: Array<{type: string; text?: string}>}) => item.content || [])
      .filter((block: {type: string}) => block.type === 'output_text')
      .map((block: {text?: string}) => block.text).join('\n');
    return json({ available: Boolean(text), text });
  } catch {
    return json({ available: false });
  }
});
