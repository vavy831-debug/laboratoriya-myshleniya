const $=id=>document.getElementById(id)
const form=$('analysis-form'), results=$('results'), loading=$('loading')
const voice=window.initVoiceDictation({button:$('voice-button'), label:$('voice-label'), status:$('voice-status'), field:$('situation')})
let intensity=null
function setIntensity(v){
  intensity=v
  const label=v===null?'Не указана':v+' / 100'
  $('intensity-value').textContent=label
  $('intensity').setAttribute('aria-valuetext',label)
}
for(const evt of ['input','click']) $('intensity').addEventListener(evt,e=>setIntensity(+e.target.value))

async function request(route,payload){
  const res=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(65000)})
  const data=await res.json().catch(()=>null)
  if(!res.ok||!data)throw Error(data?.error||'Сервис недоступен. Проверьте подключение к Vercel.')
  return data
}
function add(parent,tag,text,cls){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  parent.append(el)
  return el
}
function button(parent,title,action){
  const b=add(parent,'button',title)
  b.type='button'
  b.onclick=action
  return b
}
function render(d){
  results.replaceChildren()
  const report=add(results,'article')
  const titles={circumstances:'Что можно изменить в ситуации',natural:'Понятная реакция на событие',uncertain:'Что стоит уточнить',mixed:'Обстоятельства и выводы',thought:'Как проверить свою мысль',safety:'Сначала — безопасность'}
  add(report,'div','РАЗБОР  /  '+titles[d.focus].toUpperCase(),'section-kicker')
  if(d.safety_note)add(report,'p',d.safety_note,'dialogue-message')
  add(report,'p',d.summary,'lead')
  function part(title,body,parent=report){
    if(!body?.length)return
    add(parent,parent===report?'h3':'h4',title)
    if(Array.isArray(body)){
      const ul=add(parent,'ul')
      body.forEach(x=>add(ul,'li',x))
    }else add(parent,'p',body)
  }
  part('Что известно с ваших слов',d.facts)
  part('Что пока остаётся версией',d.interpretations)
  part('Какой информации не хватает',d.unknowns)
  part('Что для вас поставлено на карту',d.impact)
  part('Почему такая реакция понятна',d.emotions)
  part('На что вы можете повлиять',d.control)
  const plan=add(report,'div','','plan')
  add(plan,'h3','Ближайший шаг')
  add(plan,'p',d.next_step)
  part('Как можно сказать',d.phrase,plan)
  part('Как оценить результат',d.check,plan)
  part('Если это не поможет',d.backup,plan)
  if(d.focus!=='safety'){
    add(report,'h3','Есть ли основания предполагать когнитивные искажения?')
    if(!d.distortions.length)add(report,'p','По этому описанию нет достаточных оснований выделять искажение. Чувства заслуживают внимания и без такой оценки.')
    for(const item of d.distortions){
      const box=add(report,'div','','dialogue-message')
      add(box,'b','Возможная гипотеза · '+item.name)
      add(box,'p',item.definition)
      part('Ваши слова','«'+item.evidence+'»',box)
      part('Как возник вывод',item.explanation,box)
      part('Что подтверждает опасение',item.support,box)
      part('Где границы этого вывода',item.limit,box)
      part('Вопрос для проверки',item.question,box)
    }
    part('Связь мыслей, чувств и действий',d.mechanisms)
    if(d.approaches.length)add(report,'h3','Какие подходы могут пригодиться')
    for(const a of d.approaches){
      const box=add(report,'div','','dialogue-message')
      add(box,'b',a.name)
      add(box,'p',a.why)
      add(box,'p',a.techniques)
    }
    part('Вопросы для себя',d.questions)
    for(const ex of d.exercises){
      const box=add(report,'div','','dialogue-message')
      add(box,'b','Практика · '+ex.name)
      part('Цель',ex.goal,box)
      part('Шаги',ex.steps,box)
      part('Зачем это делать',ex.mechanism,box)
      part('Пример',ex.example,box)
    }
    part('Как можно описать ситуацию точнее',d.reframe)
  }
  const actions=add(results,'div','','result-actions')
  const copy=button(actions,'Копировать отчёт',async()=>{
    try{await navigator.clipboard.writeText(report.innerText);copy.textContent='Скопировано'}
    catch{copy.textContent='Копирование недоступно. Скачайте TXT'}
  })
  button(actions,'Скачать TXT',()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\uFEFF'+report.innerText],{type:'text/plain;charset=utf-8'}))
    a.download='Разбор.txt'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  })
  function back(reset){
    if(reset){form.reset();setIntensity(null)}
    results.replaceChildren()
    results.classList.add('hidden')
    form.classList.remove('hidden')
    $('situation').focus({preventScroll:true})
    form.scrollIntoView()
  }
  button(actions,'Уточнить описание',()=>back(false))
  button(actions,'Новое исследование',()=>back(true))
  if(d.focus!=='safety')dialogue(d,actions)
  results.classList.remove('hidden')
  results.tabIndex=-1
  results.focus({preventScroll:true})
  results.scrollIntoView()
}
function dialogue(analysis,actions){
  const box=add(results,'div','','dialogue'), history=[]
  add(box,'h3','Продолжить разбор')
  add(box,'p','Что изменилось или осталось непонятным? Не указывайте личные данные.')
  const log=add(box,'div')
  const field=add(box,'textarea')
  field.maxLength=2000
  field.rows=3
  field.setAttribute('aria-label','Ваше уточнение')
  const send=button(box,'Ответить',async()=>{
    const content=field.value.trim()
    if(!content||history.length>=10||send.disabled)return
    const msg={role:'user',content}
    field.disabled=send.disabled=true
    actions.querySelectorAll('button').forEach(b=>b.disabled=true)
    error.textContent=''
    send.textContent='Разбираем…'
    try{
      const {reply}=await request('dialogue',{analysis,history:[...history,msg]})
      history.push(msg,{role:'assistant',content:reply})
      for(const [name,text] of [['Вы',content],['Лаборатория',reply]]){
        const row=add(log,'div','','dialogue-message')
        add(row,'b',name)
        add(row,'p',text)
      }
      field.value=''
      count.textContent='Осталось ответов — '+(5-history.length/2)
    }catch(e){error.textContent=e.message}
    finally{
      actions.querySelectorAll('button').forEach(b=>b.disabled=false)
      field.disabled=send.disabled=history.length>=10
      send.textContent=send.disabled?'Диалог завершён':'Ответить'
    }
  })
  const count=add(box,'p','Осталось ответов — 5')
  const error=add(box,'p')
  error.setAttribute('role','alert')
}
let submitting=false
form.onsubmit=async e=>{
  e.preventDefault()
  if(form.classList.contains('hidden')||submitting)return
  submitting=true
  try{
    // If dictation is still running, finish it first so the last phrase lands in the field, then send.
    if(voice.isActive()){$('error').textContent='';await voice.whenIdle()}
    const payload={intensity}
    for(const key of ['situation','thoughts','emotions','behavior','context','goal'])payload[key]=$(key).value.trim()
    if(!payload.situation){$('situation').focus();$('error').textContent='Опишите хотя бы одно событие.';return}
    $('error').textContent=''
    form.classList.add('hidden')
    loading.classList.remove('hidden')
    loading.scrollIntoView({block:'center'})
    try{
      const data=await request('analyze',payload)
      loading.classList.add('hidden')
      render(data)
    }catch(err){
      loading.classList.add('hidden')
      form.classList.remove('hidden')
      $('error').textContent=location.protocol==='file:'?'Для анализа откройте сайт на Vercel.':err.message
      $('error').scrollIntoView({block:'center'})
    }
  }finally{submitting=false}
}
