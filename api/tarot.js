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

    // 구글 서버가 공식 안내한 최신 3.x 계열 모델들로만 구성
    const models = [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.8-flash',
      'gemini-3.0-flash',
      'gemini-3.0-flash-lite'
    ];

    const errorLogs = [];

    for (const model of models) {
      const controller = new AbortController();
      // 14초 안에 응답 없으면 무한 대기하지 않고 즉시 다음 모델로 전환
      const timer = setTimeout(() => controller.abort(), 14000);

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }]
            })
          }
        );

        clearTimeout(timer);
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
        clearTimeout(timer);
        const reason = err.name === 'AbortError' ? '14초 시간 초과' : err.message;
        errorLogs.push(`[${model}] ${reason}`);
      }
    }

    return res.status(503).json({
      error: `모델별 응답 실패 내역:\n${errorLogs.join('\n')}`
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || '서버 연결 오류' });
  }
}
