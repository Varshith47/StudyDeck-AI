async function usagePanel(){
  try{
    const r=await api('metrics');
    const rows=o=>Object.entries(o).map(([name,n])=>'<div class="line metric"><span>'+esc(name.replace('_',' '))+'</span><strong>'+n+'</strong></div>').join('');
    show('<small>Administrator</small><h2>Studio activity</h2>'+rows(r.totals)+'<p>Video fallback and tutor attempts count today’s requests in UTC, including failures. Other counts represent saved records.</p><h3>Lecture status</h3>'+rows(r.states)+'<h3>Study engines</h3>'+rows(r.engines))
  }catch(e){fail(e)}
}

const conversations=new Map();
function askLecture(j){
  const view=$('#view'), path=jobPath(j.id)+'/tutor',key=path+'/'+j.version;
  if(!cfg.engines.includes('Groq')){
    view.innerHTML='<p>This server needs a Groq key for lecture questions. Review cards and quizzes work without it.</p>';
    return
  }
  const history=conversations.get(key)||[];
  conversations.set(key,history);
  view.innerHTML='<small>Lecture tutor</small><p>Groq receives your question, up to two earlier questions and selected passages from '+(j.opts.video_notes?'AI video notes':'your transcript')+'. Check references before using an answer.</p><div id="thread"></div><form id="askForm"><label>Answer format<select id="marks"><option value="ask">Conversation</option><option value="2">2 marks · Definition</option><option value="5">5 marks · Short answer</option><option value="10">10 marks · Long answer</option></select></label><label>Question<textarea required maxlength="600" id="question" placeholder="Explain the main concept with an example from this lecture."></textarea></label><div class="line"><button class="primary">Ask Groq →</button><button type="button" class="link" id="clearThread">Clear conversation</button></div></form>';
  const thread=$('#thread');
  function draw(){
    thread.innerHTML=history.map(x=>'<article><h3>'+esc(x.question)+'</h3><p class="reply">'+esc(x.answer)+'</p>'+x.refs.map(r=>'<details><summary>Passage '+r.number+' '+stamp(r.sec)+'</summary><p>'+esc(r.text)+'</p>'+sourceLink(j,r.sec)+'</details>').join('')+'</article>').join('');
  }
  draw();
  $('#clearThread').onclick=()=>{history.length=0;draw()};
  $('#askForm').onsubmit=e=>{
    e.preventDefault();
    const input=$('#question'),question=input.value.trim(),mode=val('marks');
    if(!question)return;
    busy(e.submitter,'Reading passages…',async()=>{
      const result=await api(path,{question,mode,previous:history.slice(-2).map(x=>x.question)});
      history.push({...result,question});
      input.value='';draw();thread.lastElementChild?.scrollIntoView({block:'center'})
    })
  }
}

async function reviewDesk(){
  if(dirty)return toast('Save edits before starting a review.');
  const ids=ready().filter(j=>selected.has(j.id)).map(j=>j.id), title=project.title;
  if(!ids.length)return toast('Select a completed lecture first.');
  await busy($('#review'),'Opening…',async()=>{
    const chapters=await api(base()+'/review',{ids});
    const cards=chapters.flatMap(ch=>ch.items.map(r=>({...r,lecture:ch.title,vid:ch.vid})));
    if(!cards.length)throw Error('Select a completed lecture.');
    show('<div class="reviewPane"><small>Revision room</small><h2>'+esc(title)+'</h2><p>'+count(chapters.length,'lecture')+' · '+count(cards.length,'concept')+' after removing repeated slide text</p><div class="tabs"><button id="flash">Flashcards</button><button id="mcq">Quiz</button><button id="pdf">Printable notes</button></div><section id="session"></section></div>');
    const pane=$('#session');
    const activate=id=>all('.reviewPane .tabs button').forEach(b=>b.classList.toggle('on',b.id===id));
    function study(test,deck){
      activate(test?'mcq':'flash');
      let i=0,score=0,misses=[];
      const key=r=>r.q&&r.a?r.a:r.title;
      const labels=Array.from(new Set(cards.map(key)));
      function next(){
        if(i>=deck.length){
          pane.innerHTML='<h2>'+score+' / '+deck.length+' correct</h2><button class="primary" id="repeat">'+(misses.length?'Review missed cards':'Study again')+'</button>';
          $('#repeat').onclick=()=>study(test,misses.length?misses:cards);return
        }
        const r=deck[i], answer=key(r);
        const question=r.q&&r.a?r.q:(test?'Which heading belongs to this passage? '+r.bullets[0]:'Explain '+r.title);
        pane.innerHTML='<div class="studyCard"><small>'+count(i+1,'card').replace(/cards?$/,'')+' / '+deck.length+' · '+esc(r.lecture)+'</small><h3>'+esc(question)+'</h3><div id="choices"></div></div><div id="feedback"></div>';
        const controls=$('#choices'), feedback=$('#feedback');
        const button=(node,label,cb)=>{const b=el('button','outline',label);b.onclick=cb;node.append(b);return b};
        function grade(right){
          if(right)score++;else misses.push(r);
          i++;next()
        }
        function reveal(right){
          all('#choices button').forEach(b=>b.disabled=true);
          feedback.innerHTML='<p><strong>'+(test?(right?'Correct. ':'Review this answer. '):'')+esc(answer)+'</strong></p><ul>'+r.bullets.map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul>'+sourceLink(r,r.sec)+'<div class="actions"></div>';
          const nav=feedback.querySelector('.actions');
          if(test)button(nav,'Continue →',()=>grade(right));
          else{button(nav,'Review again',()=>grade(false));button(nav,'I knew it',()=>grade(true))}
        }
        if(!test)button(controls,'Reveal answer',()=>reveal(null));
        else if(labels.length<2)pane.textContent='Select more concepts to build multiple-choice questions.';
        else{
          const choices=labels.filter(x=>x!==answer).sort(()=>Math.random()-.5).slice(0,3);
          choices.splice(Math.floor(Math.random()*(choices.length+1)),0,answer);
          choices.forEach(x=>button(controls,x,()=>reveal(x===answer)))
        }
      }
      next()
    }
    $('#flash').onclick=()=>study(false,cards);
    $('#mcq').onclick=()=>study(true,cards);
    $('#pdf').onclick=()=>{
      activate('pdf');
      pane.innerHTML='<button id="print" class="primary">Print / Save as PDF</button><p>Choose Save as PDF in the print dialog.</p>';
      const notes=document.createElement('section');notes.className='handout';
      notes.innerHTML='<h1>'+esc(title)+'</h1>'+chapters.map(ch=>'<h2>'+esc(ch.title)+'</h2>'+(ch.generated?'<small>Based on AI video notes</small>':'')+'<p>'+esc(ch.summary)+'</p>'+ch.items.map(r=>'<article><h3>'+esc(r.title)+' '+sourceLink(ch,r.sec)+'</h3><ul>'+r.bullets.map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul>'+(r.q?'<b>'+esc(r.q)+'</b><p>'+esc(r.a)+'</p>':'')+'</article>').join('')).join('');
      pane.append(notes);
      $('#print').onclick=()=>{const w=window.open('','_blank');if(!w)return toast('Allow the print window and try again.');
        w.document.title=title;const style=w.document.createElement('style');style.textContent='body{max-width:740px;margin:auto;padding:25px;font:16px/1.5 Georgia;color:#153b31}article{break-inside:avoid;border-top:1px solid #bbb}h2,h3{break-after:avoid}a{font:12px Arial;color:#285743}';w.document.head.append(style);w.document.body.append(w.document.importNode(notes,true));w.focus();w.print()}
    };
    $('#flash').click()
  })
}
