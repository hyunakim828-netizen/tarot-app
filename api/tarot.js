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
      'gemini-2.0-flash',
      'gemini-1.5-flash'
    ];

    let lastError = null;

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
          const message = data?.error?.message || `AI 응답 오류 (${response.status})`;
          lastError = { status: response.status, message };

          // 과부하(503/high demand), 쿼터/속도제한(429), 모델 미지원(404) 시 다음 모델로 자동 전환
          const isRetryable =
            response.status === 429 ||
            response.status === 503 ||
            response.status === 404 ||
            /high demand|overloaded|unavailable|quota|rate/i.test(message);

          if (isRetryable) {
            continue;
          }

          return res.status(response.status).json({ error: message });
        }

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!text) {
          lastError = { status: 502, message: '빈 응답이 반환되었습니다.' };
          continue;
        }

        return res.status(200).json({ text, model });
      } catch (err) {
        lastError = { status: 500, message: err.message || '서버 연결 오류' };
      }
    }

    return res.status(lastError?.status || 503).json({
      error: lastError?.message || '현재 모든 AI 모델이 혼잡합니다. 잠시 후 다시 시도해 주세요.'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || '서버 연결 오류' });
  }
}
