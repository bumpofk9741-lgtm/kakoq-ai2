let questions = [];
let current = null;
let selected = null;
let deferredPrompt = null;
const $ = (id)=>document.getElementById(id);
const state = JSON.parse(localStorage.getItem('kakoq_state') || '{"history":[],"review":[]}');

function saveState(){ localStorage.setItem('kakoq_state', JSON.stringify(state)); }
function cleanText(t){ return String(t||'').replace(/\s+/g,' ').trim(); }
function keyOf(q){ return `${q.year_code}-${q.q_no}`; }

async function init(){
  const res = await fetch('data/questions.json');
  questions = await res.json();
  setupFilters();
  updateStats();
  renderHistory();
  $('newQuestion').onclick = drawQuestion;
  $('nextQuestion').onclick = drawQuestion;
  $('resetFilters').onclick = resetFilters;
  $('checkAnswer').onclick = checkAnswer;
  $('saveReview').onclick = saveReview;
  $('clearHistory').onclick = clearHistory;
  $('copyPrompt').onclick = copyPrompt;
  drawQuestion();
}

function setupFilters(){
  const years = [...new Set(questions.map(q=>q.year_label))].sort((a,b)=>yearRank(b)-yearRank(a));
  const cats = [...new Set(questions.map(q=>q.category))].sort();
  $('year').innerHTML = '<option value="all">すべての年度</option>' + years.map(y=>`<option>${y}</option>`).join('');
  $('category').innerHTML = '<option value="all">すべての分野</option>' + cats.map(c=>`<option>${c}</option>`).join('');
}
function yearRank(y){
  const m = String(y).match(/(平成|令和)(\d+)/); if(!m) return 0;
  return (m[1]==='令和'?2018:1988)+Number(m[2]);
}
function filtered(){
  let arr = questions.slice();
  const year = $('year').value, cat = $('category').value, mode = $('mode').value;
  if(year !== 'all') arr = arr.filter(q=>q.year_label===year);
  if(cat !== 'all') arr = arr.filter(q=>q.category===cat);
  if(mode === 'wrong') {
    const wrong = new Set(state.history.filter(h=>!h.correct).map(h=>h.key));
    const review = new Set(state.review);
    arr = arr.filter(q=>wrong.has(keyOf(q)) || review.has(keyOf(q)));
  }
  if(mode === 'recent') arr = arr.filter(q=>['令和7年度','令和6年度','令和5年度'].includes(q.year_label));
  return arr;
}
function drawQuestion(){
  const arr = filtered();
  if(!arr.length){
    current = null; selected = null;
    $('yearBadge').textContent = '-'; $('metaText').textContent = '対象問題がありません';
    $('questionArea').innerHTML = '<p class="placeholder">条件を変えてください。間違えた問題モードは、回答履歴が増えると使えます。</p>';
    $('choices').innerHTML = ''; $('checkAnswer').disabled = true; $('saveReview').disabled = true; $('copyPrompt').disabled = true; return;
  }
  current = arr[Math.floor(Math.random()*arr.length)]; selected = null;
  $('yearBadge').textContent = current.year_label;
  $('metaText').textContent = `No.${current.q_no}｜${current.category}`;
  $('questionArea').innerHTML = `<h2>${escapeHtml(cleanText(current.question))}</h2>`;
  $('choices').innerHTML = current.choices.map((c,i)=>`
    <label class="choice" data-num="${i+1}">
      <input type="radio" name="choice" value="${i+1}">
      <span class="choice-text">${i+1}. ${escapeHtml(cleanText(c))}</span>
    </label>`).join('');
  document.querySelectorAll('.choice').forEach(el=>{
    el.onclick = () => {
      document.querySelectorAll('.choice').forEach(x=>x.classList.remove('selected'));
      el.classList.add('selected'); selected = Number(el.dataset.num); $('checkAnswer').disabled=false;
    };
  });
  $('result').className='result hidden'; $('result').innerHTML='';
  $('saveReview').disabled=false; $('copyPrompt').disabled=false;
  updateStats();
}
function checkAnswer(){
  if(!current || !selected) return;
  const ans = Number(current.answer);
  const ok = selected === ans;
  const item = {key:keyOf(current), year:current.year_label, no:current.q_no, cat:current.category, selected, answer:ans, correct:ok, at:new Date().toISOString()};
  state.history.unshift(item); state.history = state.history.slice(0,300); saveState();
  const r = $('result'); r.className = 'result ' + (ok?'correct':'wrong');
  r.innerHTML = ok ? `正解！ 答えは ${ans} です。` : `不正解。あなたの回答：${selected} / 正解：${ans}`;
  updateStats(); renderHistory();
}
function saveReview(){
  if(!current) return; const k=keyOf(current);
  if(!state.review.includes(k)) state.review.unshift(k);
  saveState(); $('saveReview').textContent='保存済み'; setTimeout(()=>$('saveReview').textContent='後で復習',1000);
}
function updateStats(){
  const h=state.history; const c=h.filter(x=>x.correct).length; const w=h.length-c;
  $('totalCount').textContent=h.length; $('correctCount').textContent=c; $('wrongCount').textContent=w;
  $('counter').textContent = h.length ? `正答率 ${Math.round(c/h.length*100)}%` : '正答率 -';
}
function renderHistory(){
  const h=state.history.slice(0,20);
  $('historyList').innerHTML = h.length ? h.map(x=>`<li><span class="${x.correct?'ok':'ng'}">${x.correct?'OK':'NG'}</span> ${x.year} No.${x.no}<br><small>${escapeHtml(x.cat)} / 回答${x.selected} → 正解${x.answer}</small></li>`).join('') : '<li>まだ回答履歴はありません。</li>';
}
function resetFilters(){ $('mode').value='random'; $('year').value='all'; $('category').value='all'; drawQuestion(); }
function clearHistory(){ if(confirm('履歴をリセットしますか？')){ state.history=[]; state.review=[]; saveState(); updateStats(); renderHistory(); }}
function copyPrompt(){
  if(!current) return;
  const text = `1級建築施工管理技士の過去問を解説してください。\n年度: ${current.year_label}\n問題番号: ${current.q_no}\n分野: ${current.category}\n問題: ${cleanText(current.question)}\n選択肢:\n${current.choices.map((c,i)=>`${i+1}. ${cleanText(c)}`).join('\n')}\n正解: ${current.answer}\nなぜその答えになるか、他の選択肢がなぜ不適当/適当かも含めて、初心者向けに説明してください。`;
  navigator.clipboard.writeText(text).then(()=>alert('AI解説用プロンプトをコピーしました'));
}
function escapeHtml(s){ return String(s).replace(/[&<>'"]/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])); }

window.addEventListener('beforeinstallprompt', (e)=>{ e.preventDefault(); deferredPrompt=e; $('installBtn').classList.remove('hidden'); });
$('installBtn').onclick = async()=>{ if(deferredPrompt){ deferredPrompt.prompt(); deferredPrompt=null; $('installBtn').classList.add('hidden'); }};
if('serviceWorker' in navigator){ window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js')); }
init();
