/* academy-journey 17/12/2026: one clear path Learn -> Practice -> Official -> Certificate.
   Progress is local to this browser only; exam/certificate rules unchanged. */
(function(){
"use strict";
var q=new URLSearchParams(location.search);
if(location.pathname.indexOf("/learn/exam/")>-1){
  var mode=q.get("mode");
  var btn=document.getElementById(mode==="official"?"lfg-start-official":"lfg-start-mock");
  if(mode&&btn){var sec=btn.closest("section,div")||btn;sec.style.outline="3px solid #b8860b";sec.style.borderRadius="12px";setTimeout(function(){btn.scrollIntoView({behavior:"smooth",block:"center"});btn.focus({preventScroll:true});},300);}
  return;
}
var box=document.querySelector(".lfg-journey");if(!box)return;
var key="lfg-journey:"+location.pathname;
var state={done:[],practice:false,official:false,portfolio:false};
try{state=Object.assign(state,JSON.parse(localStorage.getItem(key)||"{}"));}catch(e){}
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch(e){}syncSoon();}
var syncTimer=null;
function syncSoon(){clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,800);}
function syncNow(){
  var prog={};prog[location.pathname]=state;
  fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json","X-LFG-Account":"1"},
    body:JSON.stringify({action:"progress_save",progress:prog})}).catch(function(){});
}
fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json","X-LFG-Account":"1"},
  body:JSON.stringify({action:"me"})}).then(function(r){return r.json();}).then(function(j){
  if(!j.logged_in||!j.progress)return;
  var remote=j.progress[location.pathname];
  if(remote){
    var merged={done:state.done.slice(),practice:state.practice||!!remote.practice,
      official:state.official||!!remote.official,portfolio:state.portfolio||!!remote.portfolio};
    (remote.done||[]).forEach(function(i){if(merged.done.indexOf(i)<0)merged.done.push(i);});
    state=merged;
    try{localStorage.setItem(key,JSON.stringify(state));}catch(e){}
    items.forEach(function(li,i){var cb=li.querySelector(".lfg-lesson-check input");if(cb)cb.checked=state.done.indexOf(i)>-1;});
    render();
  }
  syncNow();
}).catch(function(){});
var main=document.getElementById("main")||document.body;
var lists=main.querySelectorAll("ol");
var lessons=null;
for(var i=0;i<lists.length;i++){if(lists[i].compareDocumentPosition(box)&Node.DOCUMENT_POSITION_PRECEDING){lessons=lists[i];break;}}
var items=lessons?lessons.querySelectorAll(":scope > li"):[];
if(lessons&&!lessons.id)lessons.id="lfg-lessons";
var cta=box.querySelector(".lfg-journey-cta");
var prog=box.querySelector(".lfg-journey-progress");
var steps=box.querySelectorAll(".lfg-journey-steps li");
var labels={start:cta.getAttribute("data-start"),cont:cta.getAttribute("data-continue"),
  practice:cta.getAttribute("data-practice"),official:cta.getAttribute("data-official"),
  cert:cta.getAttribute("data-cert"),done:prog.getAttribute("data-done"),
  portfolio:cta.getAttribute("data-portfolio"),
  portfolioStatus:cta.getAttribute("data-portfolio-status")};
function render(){
  var n=items.length,d=state.done.filter(function(x){return x<n;}).length;
  prog.textContent=n?(d+"/"+n+" "+labels.done):"";
  var stage=0,href="#lfg-lessons",text=labels.start;
  if(state.portfolio&&box.getAttribute("data-portfolio")){stage=4;href="#lfg-portfolio";text=labels.portfolioStatus;}
  else if(state.official&&box.getAttribute("data-portfolio")){stage=3;href=box.getAttribute("data-portfolio");text=labels.portfolio;}
  else if(state.official){stage=3;href=box.getAttribute("data-verify");text=labels.cert;}
  else if(state.practice){stage=2;href=box.getAttribute("data-official");text=labels.official;}
  else if(n&&d>=n){stage=1;href=box.getAttribute("data-practice");text=labels.practice;}
  else if(d>0){text=labels.cont;}
  cta.textContent=text;cta.setAttribute("href",href);
  steps.forEach(function(li,i){li.classList.toggle("is-current",i===stage);li.classList.toggle("is-done",i<stage);});
}
items.forEach(function(li,i){
  var lab=document.createElement("label");lab.className="lfg-lesson-check";
  var cb=document.createElement("input");cb.type="checkbox";cb.checked=state.done.indexOf(i)>-1;
  cb.setAttribute("aria-label",labels.done+" "+(i+1));
  cb.addEventListener("change",function(){
    state.done=state.done.filter(function(x){return x!==i;});
    if(cb.checked)state.done.push(i);save();render();});
  lab.appendChild(cb);li.insertBefore(lab,li.firstChild);
});
cta.addEventListener("click",function(){
  var href=cta.getAttribute("href")||"";
  if(href.indexOf("mode=mock")>-1){state.practice=true;save();}
  if(href.indexOf("mode=official")>-1){state.official=true;save();}
});
var pform=document.querySelector('form[data-academy-form="portfolio"]');
if(pform){var pres=pform.querySelector('[data-form-result]');
  if(pres&&window.MutationObserver){new MutationObserver(function(){
    if(/APP-[A-Z2-9]{8}/.test(pres.textContent||'')){state.portfolio=true;save();render();}
  }).observe(pres,{childList:true,characterData:true,subtree:true});}}
render();
})();
