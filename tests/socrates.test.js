import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/socrates.js'
const request={method:'POST',headers:{'content-type':'application/json'},body:{messages:[{role:'user',content:'Меня тревожит сложное решение.'}],topic:'choices',pace:'gentle'}}
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(data){this.body=data;return this}}}
test('dialogue uses existing Gemini key and returns only the answer',async()=>{
 const priorKey=process.env.GEMINI_API_KEY,priorFetch=global.fetch;process.env.GEMINI_API_KEY='test-key'
 try{global.fetch=async(url,options)=>{assert.match(url,/generativelanguage/);const body=JSON.parse(options.body);assert.match(body.systemInstruction.parts[0].text,/не психотерапевт/);assert.equal(body.contents[0].parts[0].text,request.body.messages[0].content);return Response.json({candidates:[{content:{parts:[{text:'Что в этом выборе для вас важнее всего?'}]}}]})};const res=response();await handler(request,res);assert.equal(res.code,200);assert.match(res.body.reply,/важнее/);assert.equal(res.headers['Cache-Control'],'private, no-store')}finally{global.fetch=priorFetch;if(priorKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=priorKey}
})
test('rejects invalid history and cross-site requests',async()=>{let res=response();await handler({...request,body:{...request.body,messages:[{role:'assistant',content:'x'}]}},res);assert.equal(res.code,400);res=response();await handler({...request,headers:{...request.headers,'sec-fetch-site':'cross-site'}},res);assert.equal(res.code,403)})
