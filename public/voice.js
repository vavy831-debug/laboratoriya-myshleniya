/* Dictation is provided by the browser; text stays editable before submission. */
window.initVoiceDictation=function({button,label,status,field}){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
  let recognition=null, active=false, stopping=false, lastError=''
  const show=text=>{status.textContent=text}
  const setActive=value=>{active=value;button.setAttribute('aria-pressed',String(value));label.textContent=value?'Остановить запись':'Описать голосом';button.classList.toggle('is-listening',value)}
  if(!Recognition){button.disabled=true;show('В этом браузере голосовой ввод недоступен. Можно ввести текст или использовать диктовку клавиатуры.');return {isActive:()=>false,stop:()=>{}}}
  const stop=()=>{if(recognition&&active&&!stopping){stopping=true;show('Завершаем распознавание…');try{recognition.stop()}catch{setActive(false);stopping=false}}}
  button.addEventListener('click',()=>{
    if(active){stop();return}
    lastError='';stopping=false
    try{
      recognition=new Recognition(); recognition.lang='ru-RU';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1
      recognition.onstart=()=>{setActive(true);show('Слушаем. Говорите в удобном темпе, затем нажмите «Остановить запись».')}
      recognition.onresult=event=>{
        let interim=''
        for(let i=event.resultIndex;i<event.results.length;i++){
          const result=event.results[i], transcript=result[0].transcript.trim()
          if(!transcript)continue
          if(result.isFinal){
            const prefix=field.value && !/\s$/.test(field.value)?' ':''
            const remaining=field.maxLength-field.value.length
            if(remaining<=prefix.length){show('Достигнут предел поля. Остановите запись и проверьте текст.');stop();return}
            const addition=(prefix+transcript).slice(0,remaining)
            field.value+=addition;field.dispatchEvent(new Event('input',{bubbles:true}))
            if(addition.length<prefix.length+transcript.length){stop();show('Достигнут предел поля. Проверьте текст.');return}
          }else interim+=transcript+' '
        }
        if(!stopping)show(interim?'Распознаём: '+interim.trim():'Слушаем. Нажмите «Остановить запись», когда закончите.')
      }
      recognition.onerror=event=>{lastError=({ 'not-allowed':'Нет доступа к микрофону. Проверьте разрешения браузера.', 'service-not-allowed':'Сервис распознавания недоступен в этом браузере.', 'audio-capture':'Микрофон не найден. Проверьте подключение.', 'network':'Нет связи с сервисом распознавания. Проверьте интернет.', 'no-speech':'Речь не распознана. Попробуйте ещё раз.' })[event.error]||'Не удалось распознать речь. Попробуйте ещё раз или введите текст.';show(lastError)}
      recognition.onend=()=>{setActive(false);stopping=false;recognition=null;show(lastError||'Запись завершена. Проверьте и при необходимости исправьте текст перед отправкой.')}
      setActive(true);show('Подключаем микрофон…');recognition.start()
    }catch{setActive(false);stopping=false;recognition=null;show('Не удалось запустить микрофон. Попробуйте ещё раз или введите текст.')}
  })
  window.addEventListener('pagehide',()=>{if(recognition)recognition.abort()})
  return {isActive:()=>active,stop}
}
