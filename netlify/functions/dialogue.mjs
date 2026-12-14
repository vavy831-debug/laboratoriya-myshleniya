const SYSTEM=`Ты ведёшь короткий сократический диалог в образовательном приложении по самонаблюдению. Не ставь диагнозов и не навязывай ответ. Используй контекст анализа, задавай максимум один точный вопрос или дай краткое отражение + вопрос. Помогай отличать факт от интерпретации и находить альтернативы без обесценивания реальных проблем. Не спорь с объективной опасностью, насилием или нарушением границ. При признаках непосредственного риска самоповреждения/суицида/насилия приоритет — безопасность и экстренная поддержка. Ответь по-русски кратко.`;
const json=(statusCode,body)=>({statusCode,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
export const handler=async(event)=>{
 if(event.httpMethod!=="POST")return json(405,{error:"Метод не поддерживается"});
 try{
  const b=JSON.parse(event.body||"{}");if(!Array.isArray(b.history)||b.history.length>10)return json(400,{error:"Некорректная история диалога"});
  const provider=(process.env.AI_PROVIDER||"openai").toLowerCase(),model=process.env.AI_MODEL||(provider==="anthropic"?"claude-3-5-sonnet-latest":"gpt-4o-mini");
  const context=JSON.stringify(b.analysis||{}).slice(0,12000);let reply;
  if(provider==="openai"){
   if(!process.env.OPENAI_API_KEY)return json(503,{error:"Не задан OPENAI_API_KEY"});
   const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model,messages:[{role:"system",content:SYSTEM+"\nКраткий контекст анализа: "+context},...b.history.map(x=>({role:x.role==="assistant"?"assistant":"user",content:String(x.content).slice(0,2000)}))],temperature:.4,max_tokens:500})});
   const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Ошибка OpenAI");reply=j.choices?.[0]?.message?.content;
  }else if(provider==="anthropic"){
   if(!process.env.ANTHROPIC_API_KEY)return json(503,{error:"Не задан ANTHROPIC_API_KEY"});
   const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json","x-api-key":process.env.ANTHROPIC_API_KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model,system:SYSTEM+"\nКраткий контекст анализа: "+context,max_tokens:500,messages:b.history.map(x=>({role:x.role==="assistant"?"assistant":"user",content:String(x.content).slice(0,2000)}))})});
   const j=await r.json();if(!r.ok)throw new Error(j.error?.message||"Ошибка Anthropic");reply=j.content?.find(x=>x.type==="text")?.text;
  }else return json(400,{error:"Неизвестный AI_PROVIDER"});
  return json(200,{reply:reply||"Не удалось сформировать ответ."});
 }catch(e){return json(502,{error:"Ошибка диалога. Проверьте настройки API."})}
};