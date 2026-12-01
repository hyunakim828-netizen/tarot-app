export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { prompt } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: '프롬프트가 비어 있습니다.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Vercel 환경변수에 GEMINI_API_KEY가 설정되지 않았습니다.' });
    }

    const models = [
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-3.8-flash'
    ];

    const errorLogs = [];

    for (const model of models) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }]
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          const message = data?.error?.message || `HTTP ${response.status}`;
          errorLogs.push(`[${model}] ${response.status}: ${message}`);
          continue;
        }

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!text) {
          errorLogs.push(`[${model}] 빈 응답`);
          continue;
        }

        return res.status(200).json({ text, model });
      } catch (err) {
        errorLogs.push(`[${model}] 연결실패: ${err.message}`);
      }
    }

    return res.status(503).json({
      error: `모델별 응답 실패 내역:\n${errorLogs.join('\n')}`
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || '서버 연결 오류' });
  }
}
