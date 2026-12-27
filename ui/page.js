document.querySelectorAll(".switch[data-key]").forEach((el)=>{
  const key=el.dataset.key, invert=el.dataset.invert==="1";
  const read=()=>{const v=localStorage.getItem(key)==="true";return invert?!v:v;};
  const paint=()=>el.setAttribute("aria-checked",String(read()));
  el.addEventListener("click",()=>{const next=!read();localStorage.setItem(key,String(invert?!next:next));paint();});
  paint();
});
