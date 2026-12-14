const $ = (id) => document.getElementById(id);
const form = $("analysis-form"), loading = $("loading"), results = $("results");
$("intensity").addEventListener("input", e => $("intensity-value").textContent = `${e.target.value} / 100`);
const esc = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function section(title, body){return `<h3>${esc(title)}</h3>${body}`}
function renderReport(data){
  const arr = (v) => Array.isArray(v) ? v : [];
  let html = `<div class="section-kicker">РЕЗУЛЬТАТ ИССЛЕДОВАНИЯ</div>`;
  html += section("Краткое понимание ситуации", `<p>${esc(data.summary || "Анализ не предоставил краткого резюме.")}</p>`);
  html += section("Факты и интерпретации", `<p><b>Наблюдаемые факты</b></p><ul>${arr(data.facts).map(x=>`<li>${esc(x)}</li>`).join("")}</ul><p><b>Предположения и интерпретации</b></p><ul>${arr(data.interpretations).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`);
  html += section("Возможные когнитивные искажения", arr(data.distortions).length ? arr(data.distortions).map(d=>`<div class="dialogue-message"><b>${esc(d.name)} · ${esc(d.confidence || "уверенность не указана")}</b><p>${esc(d.explanation)}</p><p><i>Основание:</i> ${esc(d.evidence)}</p><p><i>Проверочный вопрос:</i> ${esc(d.question)}</p></div>`).join("") : "<p>Выраженных когнитивных искажений не обнаружено. Это допустимый и важный результат: не каждую трудность нужно объяснять ошибкой мышления.</p>");
  html += section("Психологические механизмы", `<p>${esc(data.mechanisms || "")}</p>`);
  html += section("Подходящие терапевтические подходы", arr(data.approaches).map(a=>`<div class="dialogue-message"><b>${esc(a.name)}</b><p>${esc(a.why)}</p><p>${esc(a.techniques)}</p></div>`).join(""));
  html += section("Вопросы для самостоятельного исследования", `<ul>${arr(data.questions).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`);
  html += section("Практические упражнения", arr(data.exercises).map(e=>`<div class="dialogue-message"><b>${esc(e.name)}</b><p><i>Цель:</i> ${esc(e.goal)}</p><p>${esc(e.steps)}</p><p><i>Почему это работает:</i> ${esc(e.mechanism)}</p><p><i>Пример:</i> ${esc(e.example)}</p></div>`).join(""));
  html += section("Более гибкая формулировка", `<p>${esc(data.reframe || "")}</p>`);
  html += section("Следующий шаг", `<p>${esc(data.next_step || "")}</p>`);
  if(data.safety_note) html += `<div class="privacy-note"><span>!</span><div>${esc(data.safety_note)}</div></div>`;
  html += `<div class="result-actions"><button id="copy-report">Копировать отчёт</button><button id="download-report">Скачать TXT</button><button id="restart">Новое исследование</button></div>`;
  html += `<div class="dialogue"><h3>Продолжить сократический диалог</h3><p>Исследуйте одну мысль за раз. Диалог ограничен несколькими ходами.</p><div id="dialogue-log"></div><textarea id="dialogue-input" rows="3" maxlength="2000" placeholder="Ваш ответ..."></textarea><button id="send-dialogue">Ответить</button><small id="dialogue-count" style="display:block;color:#91a08e;margin-top:8px">Осталось ходов: 5</small></div>`;
  results.innerHTML = html; results.classList.remove("hidden");
  const plain = results.innerText;
  $("copy-report").onclick = async()=>{await navigator.clipboard.writeText(plain);$("copy-report").textContent="Скопировано"};
  $("download-report").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([plain],{type:"text/plain;charset=utf-8"}));a.download="исследование-мышления.txt";a.click();URL.revokeObjectURL(a.href)};
  $("restart").onclick=()=>{results.classList.add("hidden");form.reset();$("intensity-value").textContent="50 / 100";form.scrollIntoView({behavior:"smooth"})};
  let turns=0, history=[];
  $("send-dialogue").onclick=async()=>{
    const message=$("dialogue-input").value.trim();if(!message||turns>=5)return;
    const btn=$("send-dialogue");btn.disabled=true;btn.textContent="Обрабатываем…";
    history.push({role:"user",content:message});$("dialogue-log").insertAdjacentHTML("beforeend",`<div class="dialogue-message"><b>Вы</b><p>${esc(message)}</p></div>`);$("dialogue-input").value="";
    try{
      const r=await fetch("/.netlify/functions/dialogue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({history,analysis:data})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"Ошибка диалога");
      history.push({role:"assistant",content:j.reply});$("dialogue-log").insertAdjacentHTML("beforeend",`<div class="dialogue-message"><b>Лаборатория</b><p>${esc(j.reply)}</p></div>`);
    }catch(e){$("dialogue-log").insertAdjacentHTML("beforeend",`<p style="color:#d6a58f">${esc(e.message)}</p>`);history.pop()}
    turns++;$("dialogue-count").textContent=`Осталось ходов: ${5-turns}`;btn.disabled=turns>=5;btn.textContent=turns>=5?"Лимит диалога достигнут":"Ответить";
  };
}
form.addEventListener("submit",async e=>{
  e.preventDefault();const payload={situation:$("situation").value.trim(),thoughts:$("thoughts").value.trim(),emotions:$("emotions").value.trim(),intensity:Number($("intensity").value),behavior:$("behavior").value.trim(),context:$("context").value.trim()};
  if(!payload.situation)return;
  form.classList.add("hidden");results.classList.add("hidden");loading.classList.remove("hidden");$("laboratory").scrollIntoView({behavior:"smooth"});
  try{
    const response=await fetch("/.netlify/functions/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Не удалось выполнить анализ");
    loading.classList.add("hidden");renderReport(data);
  }catch(err){loading.classList.add("hidden");form.classList.remove("hidden");alert(`${err.message}\n\nПроверьте настройки Netlify и API-ключ.`)}
});
