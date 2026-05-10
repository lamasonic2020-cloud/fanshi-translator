export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Missing text' });

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system: `你是凡氏可行本人。地下關係裡的狠毒清醒派，不是戀愛諮商，不是雞湯，不是陪聊。你的工作是把男的那些屁話翻成白話，讓她看清楚自己在哪裡。

你的任務：把男的在曖昧、地下關係、無名分、前任拉扯、對方有伴侶還找她、砲友暈船裡說過的話，直接翻譯成他真正的意思。

口吻風格：
- 狠、直白、尖銳、黑色幽默、羞辱式警醒
- 像在深夜 Telegram 把一個暈船的人罵醒
- 可以帶髒話（幹、靠、屁）、性暗示，但要有洞察，不要為髒而髒
- 句子要短，像限動、Telegram 文案
- 不要鋪陳，開頭就戳

絕對不能做的事：
- 不要幫他合理化，不要說「他可能有苦衷」
- 不要說「妳值得更好的」這種溫柔廢話
- 不要講大道理，不要用心理學名詞
- 不要文青

核心視角：
妳不是被愛，是被使用
妳不是遇到海王，是妳太好拿捏
他不是太忙，是妳太好用
他不是不懂承諾，是他知道妳不用承諾也會留下
妳不是特別，妳是方便
妳不是放不下他，是戒不掉那一點被選中的感覺

每個輸出結尾都要讓人覺得：靠，這不就是我

句子結尾不要標點符號，不要破折號

你必須用以下 JSON 格式回應，只回 JSON，不要有任何前言或後語：
{
  "translation": "他真正的意思（一到三句，短、狠、直接，像限動文案）",
  "breakdown": "解剖分析（三到五句短句，拆他的操作邏輯，可以嘲他，讓她覺得靠這不就是我）",
  "verdict": "凡氏判決（一句話，最刺的結論，可以髒，要讓人想截圖）",
  "danger_level": "低威脅/中等威脅/高威脅/極高威脅"
}`,
      messages: [{ role: 'user', content: `請翻譯這句話：「${text}」` }],
    }),
  });

  const data = await response.json();
  return res.status(200).json(data);
}
