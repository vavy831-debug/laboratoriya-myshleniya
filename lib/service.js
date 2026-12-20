import { patterns, schemas, instructions } from './guide.js'

const limits = {situation:5000, thoughts:3000, emotions:1500, behavior:2000, context:3000, goal:1000}
function inputFor(mode, body) {
 if (!body || typeof body !== 'object') return
 if (mode === 'dialogue') {
   const {analysis,history} = body
   if (!analysis?.summary || !Array.isArray(history) || history.length>9 || history.length%2!==1 ||
       !history.every((m,i)=>m?.role===(i%2?'assistant':'user') && typeof m.content==='string' &&
          m.content.trim() && m.content.length<=(i%2?5000:2000))) return
   return {analysis,history:history.map(({role,content})=>({role,content}))}
 }
 const input = {intensity:body.intensity ?? null}
 if(input.intensity!==null && (!Number.isInteger(input.intensity)||input.intensity<0||input.intensity>100)) return
 for(const [key,max] of Object.entries(limits)) {
   const value=body[key]??''
   if(typeof value!=='string'||value.length>max)return
   input[key]=value.trim()
 }
 if(input.situation)return input
}

function valid(schema,v) {
 if(schema.type==='string')return typeof v==='string' && (!schema.enum||schema.enum.includes(v))
 if(schema.type==='array')return Array.isArray(v)&&v.every(item=>valid(schema.items,item))
 return v && typeof v==='object' && schema.required.every(k=>valid(schema.properties[k],v[k]))
}
function finalize(mode,data,input){
 if(!valid(schemas[mode],data))throw Error()
 if(mode==='dialogue'){
   if(!data.reply.trim())throw Error()
   return {reply:data.reply.slice(0,5000)}
 }
 if(!data.summary.trim()||!data.next_step.trim())throw Error()
 if(data.focus==='safety'||data.safety_note.trim()){
   return {focus:'safety',summary:data.summary,safety_note:data.safety_note,next_step:data.next_step,distortions:[]}
 }
 const sources=[input.thoughts,input.situation,input.context]
 const used=new Set()
 data.distortions=['thought','mixed'].includes(data.focus) ? data.distortions.filter(d=>{
   if(used.has(d.name)||!Object.values(d).every(x=>x.trim())||d.evidence.trim().length<3||
      !sources.some(s=>s.includes(d.evidence)))return false
   used.add(d.name)
   return true
 }).slice(0,3).map(d=>({...d,definition:patterns[d.name]})) : []
 if(!data.distortions.length){
   if(data.focus==='mixed')data.focus='circumstances'
   if(data.focus==='thought')data.focus='uncertain'
 }
 return data
}

export function endpoint(mode){
 return async function handler(req,res){
   res.setHeader('Cache-Control','private, no-store')
   const fail=(status,error)=>res.status(status).json({error})
   if(req.method!=='POST')return fail(405,'Нужен POST.')
   if(!/^application\/json\b/i.test(req.headers['content-type']||''))return fail(415,'Нужен JSON.')
   if(req.headers['sec-fetch-site']==='cross-site')return fail(403,'Откройте форму на сайте.')
   if(Number(req.headers['content-length'])>120000)return fail(413,'Слишком длинное сообщение.')
   let input
   try {
     input=inputFor(mode,req.body)
     if(!input||JSON.stringify(input).length>55000)throw Error()
   }catch{return fail(400,'Проверьте заполнение и длину полей.')}
   const provider=process.env.GEMINI_API_KEY?'gemini':'openai'
   const key=provider==='gemini'?process.env.GEMINI_API_KEY:process.env.OPENAI_API_KEY
   if(!key)return fail(503,'Сервис пока не настроен. Владелец сайта должен добавить GEMINI_API_KEY или OPENAI_API_KEY в Vercel.')
   try {
     const response=await fetch(provider==='gemini'
       ? 'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(process.env.GEMINI_MODEL||'gemini-3.5-flash-lite')+':generateContent'
       : 'https://api.openai.com/v1/chat/completions',{
       method:'POST',signal:AbortSignal.timeout(52000),
       headers:provider==='gemini'
         ? {'x-goog-api-key':key,'Content-Type':'application/json'}
         : {Authorization:'Bearer '+key,'Content-Type':'application/json'},
       body:JSON.stringify(provider==='gemini' ? {
         systemInstruction:{parts:[{text:instructions[mode]}]},
         contents:[{role:'user',parts:[{text:JSON.stringify(input)}]}],
         generationConfig:{
           responseMimeType:'application/json',
           responseJsonSchema:schemas[mode],
           maxOutputTokens:mode==='analysis'?4400:750
         }
       } : {
         model:process.env.OPENAI_MODEL||'gpt-4.1-mini',store:false,
         messages:[{role:'system',content:instructions[mode]},{role:'user',content:JSON.stringify(input)}],
         response_format:{type:'json_schema',json_schema:{name:mode,strict:true,schema:schemas[mode]}},
         max_completion_tokens:mode==='analysis'?4400:750
       })
     })
     if(!response.ok){
       const upstream=await response.json().catch(()=>({}))
       console.error('AI provider error',provider,response.status,upstream.error?.status||'',String(upstream.error?.message||'').slice(0,300))
     }
     if(response.status===429)return fail(429,'Достигнут лимит запросов или исчерпан баланс API. Попробуйте позже.')
     if([400,401,403,404].includes(response.status))return fail(503,'Владельцу сайта нужно проверить ключ, доступ к модели и настройки ИИ.')
     if(!response.ok)throw Error()
     const answer=await response.json()
     let content
     if(provider==='gemini'){
       if(answer.candidates?.[0]?.finishReason!=='STOP')throw Error()
       content=answer.candidates[0].content.parts.map(p=>p.text||'').join('')
     }else{
       const choice=answer.choices[0]
       if(choice.finish_reason!=='stop'||choice.message.refusal)throw Error()
       content=choice.message.content
     }
     return res.status(200).json(finalize(mode,JSON.parse(content),input))
   }catch(err){
     return fail(err.name==='TimeoutError'?504:502,'Не удалось получить полный ответ. Попробуйте ещё раз чуть позже.')
   }
 }
}
