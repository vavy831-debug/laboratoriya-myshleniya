/* Dictation is provided by the browser; text stays editable before submission. */
window.initVoiceDictation=function({button,label,status,field}){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
  let recognition=null, active=false, stopping=false, lastError='', interimText='', idleWaiters=[], fallback=null
  const DONE='Запись завершена. Проверьте и при необходимости исправьте текст перед отправкой.'
  const LIMIT='Достигнут предел поля. Проверьте текст.'
  const show=text=>{status.textContent=text}
  const setActive=value=>{active=value;button.setAttribute('aria-pressed',String(value));label.textContent=value?'Остановить запись':'Описать голосом';button.classList.toggle('is-listening',value)}
  const notifyIdle=()=>{const waiters=idleWaiters;idleWaiters=[];waiters.forEach(fn=>fn())}
  if(!Recognition){button.disabled=true;show('В этом браузере голосовой ввод недоступен. Можно ввести текст или использовать диктовку клавиатуры.');return {isActive:()=>false,stop:()=>{},whenIdle:()=>Promise.resolve()}}
  // Appends recognised text to the field. Returns 'ok', 'cut' (partly added) or 'full' (nothing added).
  const append=transcript=>{
    const prefix=field.value && !/\s$/.test(field.value)?' ':''
    const remaining=field.maxLength-field.value.length
    if(remaining<=prefix.length)return 'full'
    const addition=(prefix+transcript).slice(0,remaining)
    field.value+=addition;field.dispatchEvent(new Event('input',{bubbles:true}))
    return addition.length<prefix.length+transcript.length?'cut':'ok'
  }
  // Browsers may stop without turning the last phrase into a final result, so keep the pending text.
  const commitInterim=()=>{
    const text=interimText.trim();interimText=''
    if(!text)return 'ok'
    return append(text)
  }
  const stop=()=>{if(recognition&&active&&!stopping){stopping=true;show('Завершаем распознавание…');try{recognition.stop()}catch{finish()}}}
  // Called once the recognition session is fully over (or could not be stopped cleanly).
  const finish=()=>{
    const state=commitInterim()
    clearTimeout(fallback);fallback=null
    setActive(false);stopping=false;recognition=null
    show(lastError||(state==='ok'?DONE:LIMIT))
    notifyIdle()
  }
  button.addEventListener('click',()=>{
    if(active){stop();return}
    lastError='';stopping=false;interimText=''
    try{
      recognition=new Recognition(); recognition.lang='ru-RU';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1
      recognition.onstart=()=>{setActive(true);show('Слушаем. Говорите в удобном темпе, затем нажмите «Остановить запись».')}
      recognition.onresult=event=>{
        let interim=''
        for(let i=event.resultIndex;i<event.results.length;i++){
          const result=event.results[i], transcript=result[0].transcript.trim()
          if(!transcript)continue
          if(result.isFinal){
            const state=append(transcript)
            if(state!=='ok'){interimText='';show(LIMIT);stop();return}
          }else interim+=transcript+' '
        }
        interimText=interim.trim()
        if(!stopping)show(interimText?'Распознаём: '+interimText:'Слушаем. Нажмите «Остановить запись», когда закончите.')
      }
      recognition.onerror=event=>{lastError=({ 'not-allowed':'Нет доступа к микрофону. Проверьте разрешения браузера.', 'service-not-allowed':'Сервис распознавания недоступен в этом браузере.', 'audio-capture':'Микрофон не найден. Проверьте подключение.', 'network':'Нет связи с сервисом распознавания. Проверьте интернет.', 'no-speech':'Речь не распознана. Попробуйте ещё раз.' })[event.error]||'Не удалось распознать речь. Попробуйте ещё раз или введите текст.';show(lastError)}
      recognition.onend=finish
      setActive(true);show('Подключаем микрофон…');recognition.start()
    }catch{setActive(false);stopping=false;recognition=null;show('Не удалось запустить микрофон. Попробуйте ещё раз или введите текст.')}
  })
  // Resolves when recording has fully stopped and the field holds all recognised text.
  const whenIdle=()=>new Promise(resolve=>{
    if(!active){resolve();return}
    idleWaiters.push(resolve);stop()
    fallback=setTimeout(()=>{if(active)finish()},3000)
  })
  window.addEventListener('pagehide',()=>{if(recognition)recognition.abort()})
  return {isActive:()=>active,stop,whenIdle}
}
