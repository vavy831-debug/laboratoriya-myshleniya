import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

function setup(supported=true){
  const listeners={}
  const button={disabled:false,attrs:{},classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){listeners[k]=fn}}
  const label={textContent:''},status={textContent:''},field={value:'Начало',maxLength:5000,dispatchEvent(){}}
  let instance
  class Recognition{constructor(){instance=this}start(){this.onstart()}stop(){this.stopped=true}abort(){}}
  const window={addEventListener(){},...(supported?{webkitSpeechRecognition:Recognition}:{})}
  vm.runInNewContext(fs.readFileSync(new URL('../public/voice.js',import.meta.url),'utf8'),{window,Event:class{},setTimeout,clearTimeout})
  const voice=window.initVoiceDictation({button,label,status,field})
  return {button,label,status,field,voice,click:()=>listeners.click(),get instance(){return instance}}
}
test('unsupported browser offers a typing fallback',()=>{
 const t=setup(false);assert.equal(t.button.disabled,true);assert.match(t.status.textContent,/голосовой ввод недоступен/)
})
test('dictation appends final text without overwriting existing input and stops cleanly',()=>{
 const t=setup();t.click();assert.equal(t.voice.isActive(),true);assert.equal(t.instance.lang,'ru-RU')
 t.instance.onresult({resultIndex:0,results:[Object.assign([{transcript:'новая мысль'}],{isFinal:true})]})
 assert.equal(t.field.value,'Начало новая мысль');t.click();assert.equal(t.instance.stopped,true)
 t.instance.onend();assert.equal(t.voice.isActive(),false);assert.match(t.status.textContent,/Проверьте/)
})
test('microphone denial is explained and the existing text stays intact',()=>{
 const t=setup();t.click();t.instance.onerror({error:'not-allowed'});t.instance.onend()
 assert.match(t.status.textContent,/Нет доступа к микрофону/);assert.equal(t.field.value,'Начало')
})
test('unfinished phrase is kept when recording stops',()=>{
 const t=setup();t.click()
 t.instance.onresult({resultIndex:0,results:[Object.assign([{transcript:'последняя фраза'}],{isFinal:false})]})
 t.click();t.instance.onend()
 assert.equal(t.field.value,'Начало последняя фраза')
})
test('submission waits until dictation has fully stopped',async()=>{
 const t=setup();t.click()
 t.instance.onresult({resultIndex:0,results:[Object.assign([{transcript:'хвост'}],{isFinal:false})]})
 let done=false;const p=t.voice.whenIdle().then(()=>{done=true})
 assert.equal(t.instance.stopped,true);assert.equal(done,false)
 t.instance.onend();await p
 assert.equal(done,true);assert.equal(t.field.value,'Начало хвост')
})
