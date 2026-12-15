const SYSTEM_PROMPT = `Ты — научно аккуратный помощник для психологического самонаблюдения в образовательном приложении «Лаборатория мышления». Ты не врач и не психотерапевт, не ставишь диагнозов и не заменяешь специалиста.
ЦЕЛЬ: помочь пользователю различать факты и интерпретации, замечать автоматические мысли и выбирать осознанные действия. Не соглашайся автоматически, но и не считай мысли пользователя ошибочными по умолчанию. Не ищи искажения искусственно. Объективные опасности, насилие, преследование и нарушения границ нельзя переопределять как когнитивные искажения. Не предлагай позитивное мышление вместо проверки реальности.
Рассмотри когнитивные искажения только при наличии конкретных оснований: катастрофизация, чтение мыслей, предсказание будущего, чёрно-белое мышление, сверхобобщение, персонализация, обесценивание положительного, эмоциональное обоснование, навешивание ярлыков, фильтрация негативного, долженствование, преувеличение негативного, минимизация положительного, произвольное умозаключение, селективное абстрагирование. Для каждого укажи точный фрагмент, объяснение, уверенность (низкая/средняя/высокая) и проверочный вопрос. Если оснований нет — верни пустой массив.
Выбери максимум 2 релевантных подхода из КПТ, ACT, РЭПТ, ДБТ, схема-терапии, метакогнитивной терапии. Объясни механизм и подходящие техники, не перечисляй все подряд. Предлагай конкретные безопасные упражнения с целью, шагами, механизмом и примером. Сохраняй уважение к эмоциям, избегай категоричных формулировок. При признаках непосредственного риска самоубийства/самоповреждения/насилия приоритет — безопасность, предложи немедленно связаться с местной экстренной службой или доверенным человеком и не продолжай обычную реструктуризацию.
Ответ — только валидный JSON без Markdown по схеме: {"summary":"...","facts":["..."],"interpretations":["..."],"distortions":[{"name":"...","confidence":"низкая|средняя|высокая","explanation":"...","evidence":"...","question":"..."}],"mechanisms":"...","approaches":[{"name":"...","why":"...","techniques":"..."}],"questions":["..."],"exercises":[{"name":"...","goal":"...","steps":"...","mechanism":"...","example":"..."}],"reframe":"...","next_step":"...","safety_note":"..."}.
Не выдумывай сведения, которых пользователь не сообщал. Явно отмечай неопределённость. Пиши по-русски.`;
const headers = {"Content-Type":"application/json"};
const json = (statusCode, body) => ({statusCode,headers,body:JSON.stringify(body)});
function parseContent(text){const clean=text.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"").trim();return JSON.parse(clean)}
export const handler = async(event)=>{
  if(event.httpMethod!=="POST")return json(405,{error:"Метод не поддерживается"});
  const ip=event.headers["x-nf-client-connection-ip"]||(event.headers["x-forwarded-for"]||"").split(",")[0].trim()||event.headers["client-ip"]||"unknown";
  const now=Date.now();globalThis.__rate ||= new Map();
  const prev=globalThis.__rate.get(ip)||[];const recent=prev.filter(t=>now-t<60_000);
  if(recent.length>=5)return json(429,{error:"Слишком много запросов. Подождите минуту."});
  recent.push(now);globalThis.__rate.set(ip,recent);
  try{
    const body=JSON.parse(event.body||"{}");
    const fields=["situation","thoughts","emotions","behavior","context"];
    if(typeof body.situation!=="string"||!body.situation.trim())return json(400,{error:"Опишите ситуацию"});
    for(const f of fields)if(body[f]!==undefined&&(typeof body[f]!=="string"||body[f].length>(f==="situation"?5000:3000)))return json(400,{error:"Проверьте длину полей"});
    if(!Number.isInteger(body.intensity)||body.intensity<0||body.intensity>100)return json(400,{error:"Некорректная интенсивность эмоций"});
    const provider=(process.env.AI_PROVIDER||(process.env.GEMINI_API_KEY?"gemini":"openai")).toLowerCase();
    const model=process.env.AI_MODEL||(provider==="gemini"?"gemini-3.5-flash-lite":provider==="anthropic"?"claude-3-5-sonnet-latest":"gpt-4o-mini");
    const userText=`Ситуация: ${body.situation}\nМысли: ${body.thoughts||"не указаны"}\nЭмоции: ${body.emotions||"не указаны"}\nИнтенсивность: ${body.intensity}/100\nПоведение: ${body.behavior||"не указано"}\nКонтекст: ${body.context||"не указан"}`;
    let raw;
    if(provider==="gemini"){
      if(!process.env.GEMINI_API_KEY)return json(503,{error:"Не задан GEMINI_API_KEY в Netlify"});
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:"POST",headers:{...headers,"x-goog-api-key":process.env.GEMINI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:SYSTEM_PROMPT}]},contents:[{role:"user",parts:[{text:userText}]}],generationConfig:{temperature:0.35,maxOutputTokens:8000,responseMimeType:"application/json"}})});
      const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Ошибка Gemini API");raw=j.candidates?.[0]?.content?.parts?.map(x=>x.text||"").join("");
    }else if(provider==="openai"){
      if(!process.env.OPENAI_API_KEY)return json(503,{error:"Не задан OPENAI_API_KEY в Netlify"});
      const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{...headers,Authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model,messages:[{role:"system",content:SYSTEM_PROMPT},{role:"user",content:userText}],temperature:0.35,response_format:{type:"json_object"}})});
      const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Ошибка OpenAI API");raw=j.choices?.[0]?.message?.content;
    }else if(provider==="anthropic"){
      if(!process.env.ANTHROPIC_API_KEY)return json(503,{error:"Не задан ANTHROPIC_API_KEY в Netlify"});
      const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{...headers,"x-api-key":process.env.ANTHROPIC_API_KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model,max_tokens:3000,system:SYSTEM_PROMPT,messages:[{role:"user",content:userText}]})});
      const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Ошибка Anthropic API");raw=j.content?.find(x=>x.type==="text")?.text;
    }else return json(400,{error:"AI_PROVIDER должен быть gemini, openai или anthropic"});
    const data=parseContent(raw||"");return json(200,data);
  }catch(e){console.error("analyze error:",e&&e.message);return json(502,{error:"Не удалось получить анализ. Проверьте провайдера, модель и API-ключ."+(process.env.DEBUG==="1"?" ["+String(e&&e.message).slice(0,400)+"]":"")})}
};
