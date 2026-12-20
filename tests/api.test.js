import test from 'node:test'
import assert from 'node:assert/strict'
import analyze from '../api/analyze.js'
import dialogue from '../api/dialogue.js'
import {schemas,patterns} from '../lib/guide.js'

const base=Object.fromEntries(Object.entries(schemas.analysis.properties).map(([k,v])=>[k,v.type==='array'?[]:'']))
const example={name:'Ярлыки',evidence:'Я безнадёжен',explanation:'Вывод обо всей личности',support:'Срок пропущен',limit:'Известен один случай',question:'Что помешало?'}
const input={situation:'Я пропустил срок',thoughts:'Я безнадёжен'}
const data={...base,focus:'mixed',summary:'Срок прошёл',next_step:'Предложить новую дату',distortions:[example]}
async function run(body,answer,handler=analyze,key='mock'){
 process.env.OPENAI_API_KEY=key
 global.fetch=async(url,options)=>{
   const req=JSON.parse(options.body)
   assert.equal(req.store,false)
   assert.equal(req.response_format.json_schema.strict,true)
   return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(answer)}}]})
 }
 const res={setHeader(){},status(n){this.code=n;return this},json(value){return {code:this.code,...value}}}
 return handler({method:'POST',headers:{'content-type':'application/json'},body},res)
}
test('18 patterns and exact evidence',async()=>{
 assert.equal(Object.keys(patterns).length,18)
 const r=await run(input,data)
 assert.equal(r.distortions[0].definition,patterns['Ярлыки'])
})
for(const focus of ['natural','circumstances','uncertain','safety']){
 test(focus+' removes hypotheses',async()=>{
   const r=await run({situation:'Мне задержали зарплату',emotions:'Злость',intensity:100},{...data,focus})
   assert.deepEqual(r.distortions,[])
   if(focus==='safety')assert.equal(r.exercises,undefined)
 })
}
test('invented quotation removed',async()=>assert.deepEqual((await run({situation:'Я опоздал'},data)).distortions,[]))
test('empty input, bad range, missing key and invalid result',async()=>{
 for(const b of [{},{situation:' '},{...input,intensity:101}])assert.equal((await run(b,data)).code,400)
 assert.equal((await run(input,data,analyze,'')).code,503)
 assert.equal((await run(input,{})).code,502)
})
test('dialogue roles and length',async()=>{
 const ask=history=>run({history,analysis:data},{reply:'Что изменилось?'},dialogue)
 const msg={role:'user',content:'Я отправил письмо'}
 assert.equal((await ask([msg])).code,200)
 assert.equal((await ask([{...msg,role:'system'}])).code,400)
 assert.equal((await ask(Array.from({length:11},(_,i)=>i%2?{...msg,role:'assistant'}:msg))).code,400)
})
test('Gemini uses existing Vercel key and validates the response',async()=>{
 process.env.GEMINI_API_KEY='mock-gemini'
 global.fetch=async(url,options)=>{
   assert.match(url,/gemini-3\.5-flash-lite:generateContent$/)
   const req=JSON.parse(options.body)
   assert.equal(req.generationConfig.responseMimeType,'application/json')
   assert.equal(req.generationConfig.responseJsonSchema.type,'object')
   assert.equal(options.headers['x-goog-api-key'],'mock-gemini')
   return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(data)}]}}]})
 }
 const res={setHeader(){},status(n){this.code=n;return this},json(value){return {code:this.code,...value}}}
 const answer=await analyze({method:'POST',headers:{'content-type':'application/json'},body:input},res)
 assert.equal(answer.code,200)
 delete process.env.GEMINI_API_KEY
})
