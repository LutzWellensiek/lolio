/* global Folio, FolioModes, LolioNotation, math */
"use strict";
const byId=id=>document.getElementById(id);
const entry=byId("entry"), entryLine=byId("entry-line"), result=byId("result");
const panel=byId("panel"), panels=byId("panel-body");
const settings={angle:"DEG",format:"Norm",digits:4};
let history=[];
let answer=0, exactAnswer=null, last=null, lastExact=null;
let previousEntry="", modifier="", storeTarget=false, mode="1", evaluated=false, historyIndex=-1;
const variables=Object.fromEntries("ABCDEFxyM".split("").map(key=>[key,0]));
let formValues={};
let powered=true;
try {
  const saved=JSON.parse(localStorage.getItem("folio-v1")||"{}");
  if(["DEG","RAD","GRA"].includes(saved.settings?.angle)) Object.assign(settings,saved.settings);
  if(Array.isArray(saved.history)) history=saved.history.slice(0,40);
  for(const key of Object.keys(variables)) if(typeof saved.variables?.[key]==="number") variables[key]=saved.variables[key];
  if(typeof saved.answer==="number")answer=saved.answer;
  formValues=saved.forms||{};
} catch { /* Storage is optional. */ }
function save(){
  try{localStorage.setItem("folio-v1",JSON.stringify({settings,history,variables,answer,forms:formValues}));}catch{ /* Storage is optional. */ }
}
const modes=FolioModes;
const square="□";
const navigation=[["◀"],["▶"],["▲"],["▼"]];
const controls=[["OPTN"],["CALC","CALC","SOLVE","="],["integral","∫","d/dx",":","integ(□;□;□)"],["x","x","Σ","Π"]];
const functions=[
  ["frac","▭⁄▭","Gem.","", "(□)/(□)"],["sqrt","√","∛","","sqrt(□)"],["square","x²","x³"],["power","xⁿ","ⁿ√","","^(□)"],["log","log","10ˣ","","log(□;□)"],["ln","ln","eˣ","","ln(□)"],
  ["neg","(−)","log₁₀","A","-"],["dms","° ′ ″","Fakt.","B","dms(□;□;□)"],["inverse","x⁻¹","x!","C","^(-1)"],["sin","sin","sin⁻¹","D","sin(□)"],["cos","cos","cos⁻¹","E","cos(□)"],["tan","tan","tan⁻¹","F","tan(□)"],
  ["STO","STO","RCL"],["ENG","ENG","ENG−","i"],["(","(","Abs"],[")",")",";","x"],["S⇔D","S⇔D","a b/c","y"],["M+","M+","M−","M"]
];
const numbers=[
  ["7","7","CONST"],["8","8","CONV"],["9","9","RESET"],["DEL","DEL","UNDO"],["AC","AC","OFF"],
  ["4"],["5"],["6"],["×","×","nPr","GCD"],["÷","÷","nCr","LCM"],
  ["1"],["2"],["3"],["+","+","Pol","Int"],["−","−","Rec","⌊x⌋"],
  ["0","0","Rnd","RndFix"],["decimal",",","Ran#","RanInt",","],["sci","×10ˣ","π","e","·10^(□)"],["Ans","Ans","%"],["=","=","≈"]
];
const names={frac:"Bruch",sqrt:"Quadratwurzel",square:"Quadrat",power:"Potenz",integral:"Integral",inverse:"Kehrwert",decimal:"Dezimalkomma",sci:"Zehnerpotenz","◀":"Cursor links","▶":"Cursor rechts","▲":"Nach oben oder vorherige Eingabe","▼":"Nach unten oder nächste Eingabe",equation:"Gleichheitszeichen eingeben",HIST:"Verlauf"};
const keys=new Map();
function makeKeys(id,items){
  for(const [key,label=key,shift="",alpha="",insert=key] of items){
    keys.set(key,{shift,alpha,insert});
    const b=document.createElement("button");
    b.type="button";b.className="key";b.dataset.key=key;
    b.setAttribute("aria-label",names[key]||label);
    const secondary=document.createElement("small");
    secondary.setAttribute("aria-hidden","true");
    for(const [className,text] of [["shift",shift],["alpha",alpha]]){
      if (!text)continue;
      const item=document.createElement("span");
      item.className=className;item.textContent=text;secondary.append(item);
    }
    const primary=document.createElement("strong");
    primary.textContent=label;
    if(key==="frac"){
      primary.className="fraction-icon";
      primary.replaceChildren(document.createElement("i"),document.createElement("i"));
    }
    b.append(secondary,primary);byId(id).append(b);
  }
}
makeKeys("nav-keys",navigation);
makeKeys("controls",controls);
makeKeys("function-keys",functions);
makeKeys("number-keys",numbers);
function options(extra={}){
  return {angle:settings.angle,variables:{...variables,Ans:answer,...extra}};
}
function calculate(value,extra){return Folio.calculate(value,options(extra));}
function label(){
  byId("mode-name").textContent=modes[mode].name;
  byId("angle").textContent=settings.angle;
  byId("flags").textContent=storeTarget?"STO":modifier==="shift"?"SHIFT":modifier==="alpha"?"ALPHA":settings.format==="Norm"?"":settings.format.toUpperCase();
  byId("shift").setAttribute("aria-pressed",modifier==="shift");
  byId("alpha").setAttribute("aria-pressed",modifier==="alpha");
}
function drawEntry(){
  const marker=LolioNotation.render(entryLine,entry.value,[entry.selectionStart,entry.selectionEnd]);
  if(!marker)return;
  const bounds=entryLine.getBoundingClientRect();
  const cursor=marker.getBoundingClientRect();
  if(cursor.right>bounds.right-5)entryLine.scrollLeft+=cursor.right-bounds.right+8;
  if(cursor.left<bounds.left)entryLine.scrollLeft+=cursor.left-bounds.left;
  if(cursor.bottom>bounds.bottom-2)entryLine.scrollTop+=cursor.bottom-bounds.bottom+4;
  if(cursor.top<bounds.top)entryLine.scrollTop+=cursor.top-bounds.top;
}
function update(){drawEntry();label();}
function caret(a,b=a){
  entry.setSelectionRange(a,b);drawEntry();
}
function focusField(field,direction=1,offset=null){
  const pos=entry.value.indexOf(square,field.start);
  if(pos>=0&&pos<field.end)caret(pos,pos+1);
  else if(offset!==null)caret(Math.min(field.end,field.start+offset));
  else caret(direction>0?field.start:field.end);
}
function edit(raw,{continuation=false,wrap=false}={}){
  if(evaluated) {
    entry.value=continuation?"Ans":"";
    entry.setSelectionRange(entry.value.length,entry.value.length);
  }
  evaluated=false;
  historyIndex=-1;
  let start=entry.selectionStart,end=entry.selectionEnd;
  previousEntry=entry.value;
  const selected=entry.value.slice(start,end);
  let template=raw;
  if(raw==="·10^(□)"&&(selected===square||start===0||/[+(×÷·;^=−-]$/.test(entry.value.slice(0,start)))){
    template="1"+raw;
  }
  if(raw==="^(□)"&&(selected===square||start===0||/[+(×÷;^=−-]$/.test(entry.value.slice(0,start)))){
    template="□"+raw;
  }
  if(wrap&&selected&&selected!==square)template=template.replace(square,selected);
  if(wrap&&start===end&&raw==="(□)/(□)"&&start===entry.value.length&&/^[-−]?\d+(?:[,.]\d+)?$/.test(entry.value)){
    template=raw.replace(square,entry.value);
    start=0;
  }
  if(entry.value.length-(end-start)+template.length>entry.maxLength)return;
  entry.setRangeText(template,start,end,"end");
  const priority=LolioNotation.templates(template)[0];
  const hole=template.indexOf(square,template.startsWith(square)?0:priority?.fields[0]?.start??0);
  if(hole>=0)caret(start+hole,start+hole+1);else caret(start+template.length);
  update();
}
function loadEntry(value,focus=true){
  entry.value=value;evaluated=false;
  if(focus)caret(value.length);
  update();
}
function numberText(value){
  if(typeof value==="number"){
    if(settings.format==="Fix") return value.toFixed(settings.digits).replace(".",",");
    if(settings.format==="Sci") return value.toExponential(Math.max(0,settings.digits-1)).replace(".",",").replace(/e\+?(-?\d+)$/," × 10^$1");
  }
  return Folio.toText(value);
}
function exactForm(source,value,exact){
  if(typeof value!=="number")return "";
  if(exact&&exact.d!==1n&&exact.d!==1)return exact.toFraction();
  const normalized=source.trim().replace(/\s/g,"");
  const radical=normalized.match(/^sqrt\((\d+)\)$/);
  if(radical&&!Number.isInteger(value)){
    const n=+radical[1];
    if(n>1e7)return "";
    for(let i=Math.floor(Math.sqrt(n));i>=1;i--)if(n%(i*i)===0)return (i===1?"":i)+"√("+n/(i*i)+")";
  }
  if(normalized==="π"||normalized==="pi")return "π";
  const trig=normalized.match(/^(sin|cos|tan)\((30|45|60)\)$/);
  if(trig&&settings.angle==="DEG") return {sin:{30:"1/2",45:"√(2)/2",60:"√(3)/2"},cos:{30:"√(3)/2",45:"√(2)/2",60:"1/2"},tan:{30:"√(3)/3",45:"1",60:"√(3)"}}[trig[1]][trig[2]];
  return "";
}
function displayResult(target,text){
  if(/× 10\^/.test(text))LolioNotation.render(target,text);
  else target.textContent=text;
}
function displayModeValue(target,value){
  if(Array.isArray(value)||math.isMatrix(value)){
    target.replaceChildren(Folio.arrayMarkup(Array.isArray(value)?value:value.valueOf()));
  }else displayResult(target,typeof value==="string"?value:numberText(value));
}
function displaySavedResult(target,text){
  if(/\d\/\d|√/.test(text)){
    try{target.replaceChildren(Folio.mathMarkup(text.replace(/(\d)√/g,"$1*√")));return;}catch{ /* Use the formatted value. */ }
  }
  displayResult(target,text);
}
function show(exact=true){
  if(last===null)return;
  if(exact&&lastExact){
    try{result.replaceChildren(Folio.mathMarkup(lastExact.replace(/(\d)√/g,"$1*√")));return;}catch{result.textContent=lastExact;return;}
  }
  displayResult(result,numberText(last));
}
function report(error){
  const message=error.message||"Mathematischer Fehler";
  result.textContent=/Undefined symbol/.test(message)?"Unbekannte Variable":/Unexpected|Value expected|Parenthesis|End of expression|parse/i.test(message)?"Syntaxfehler":message;
}
function run(forceDecimal=false,extra={}){
  if(!entry.value.trim())return;
  if(evaluated&&last!==null){if(forceDecimal)show(false);return;}
  const source=entry.value.trim().replace(/(?<![<>=!])=(?!=)/g,"==");
  if(source.includes(square)){report(Error("Vorlage vervollständigen"));return;}
  try {
    let value=calculate(source,extra);
    if(mode!=="2"&&math.isComplex(value)) {
      if(Math.abs(value.im)>1e-13) throw Error("Für komplexe Ergebnisse MENÜ → Komplexe Zahlen wählen.");
      value=value.re;
    }
    const exact=Folio.rational(source,exactAnswer);
    lastExact=exactForm(source,value,exact);
    last=value;answer=value;exactAnswer=exact;
    show(!forceDecimal&&settings.format==="Norm");
    history.unshift({entry:entry.value,result:lastExact||numberText(value)});
    history=history.slice(0,40);historyIndex=-1;evaluated=true;
    save();
  } catch(error){report(error);evaluated=false;last=null;}
}
function templatesAt(templates,position){
  return templates.slice().reverse().flatMap(node=>{
    const index=node.fields.findIndex(field=>position>=field.start&&position<=field.end);
    return index<0?[]:[{node,index}];
  });
}
function vertical(direction){
  const found=templatesAt(LolioNotation.templates(entry.value),entry.selectionStart);
  if(!found.length){recall(-direction);return;}
  for(const {node,index} of found){
    const current=node.fields[index];
    const targets=node.fields.filter(field=>(field.y-current.y)*direction>0);
    targets.sort((a,b)=>Number(b.column===current.column)-Number(a.column===current.column)||(a.y-b.y)*direction);
    if(targets.length){evaluated=false;focusField(targets[0],1,entry.selectionStart-current.start);return;}
  }
}
function recall(direction){
  if(!history.length)return;
  if(historyIndex===-1&&direction<0)return;
  historyIndex=Math.max(-1,Math.min(history.length-1,historyIndex+direction));
  loadEntry(historyIndex===-1?"":history[historyIndex].entry);
}
function move(direction){
  evaluated=false;
  const a=entry.selectionStart,b=entry.selectionEnd;
  const templates=LolioNotation.templates(entry.value);
  for(const {node,index} of templatesAt(templates,a)){
    const field=node.fields[index];
    if(direction>0?b>=field.end:a<=field.start){
      const sibling=node.fields[index+direction];
      if(sibling){focusField(sibling,direction);return;}
      const exit=direction>0?node.end:node.start;
      if(exit!==a||a!==b){caret(exit);return;}
    }
  }
  const neighboring=templates.find(node=>direction>0?node.start===b:node.end===a);
  if(neighboring?.fields.length){
    focusField(direction>0?neighboring.fields[0]:neighboring.fields.at(-1),direction);
    return;
  }
  const next=Math.min(entry.value.length,Math.max(0,a!==b?(direction>0?b:a):a+direction));
  if(entry.value[next]===square)caret(next,next+1);else caret(next);
}
function del(){
  if(evaluated)evaluated=false;
  const a=entry.selectionStart,b=entry.selectionEnd;
  const value=entry.value;
  if(value.slice(a,b)===square)return;
  previousEntry=value;
  const templates=LolioNotation.templates(value);
  const template=a===b?templates.find(node=>node.end===a):null;
  const start=template?.start??(a===b?Math.max(0,a-1):a);
  const field=templatesAt(templates,start)[0]?.node.fields.find(range=>range.start===start&&range.end===b);
  entry.setRangeText(field?square:"",start,b,"end");
  caret(start,field?start+1:start);update();
}
function clear(){
  previousEntry=entry.value;loadEntry("");result.textContent="0";last=null;lastExact=null;historyIndex=-1;storeTarget=false;label();
}
function dialog(title){
  byId("panel-title").textContent=title;
  panels.replaceChildren();
  if(!panel.open)panel.showModal();
}
function option(labelText,action,parent=panels,cls="option"){
  const button=document.createElement("button");
  button.type="button";button.className=cls;button.textContent=labelText;
  button.addEventListener("click",action);parent.append(button);return button;
}
function note(content){
  const p=document.createElement("p");p.textContent=content;panels.append(p);return p;
}
function addField(parent,field,value){
  const label=document.createElement("label");label.className="field";label.append(field.label);
  const el=document.createElement(field.items?"select":field.type==="textarea"?"textarea":"input");
  if(field.items)for(const item of field.items)el.append(new Option(item,item));
  if(el.tagName==="INPUT") {el.type="text";el.maxLength=500;}
  if(el.tagName==="TEXTAREA"){el.rows=3;el.maxLength=6000;}
  if(!field.items){
    el.readOnly=true;
    el.inputMode="none";
    el.addEventListener("click",()=>editField(el,field.label));
    el.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){event.preventDefault();editField(el,field.label);}
    });
  }
  el.value=value??field.value??field.items[0];el.autocomplete="off";el.spellcheck=false;
  if(!field.items&&el.tagName==="INPUT"){
    const wrapper=document.createElement("span");
    wrapper.className="field-math";
    const preview=document.createElement("span");
    preview.className="field-math-text";preview.setAttribute("aria-hidden","true");
    const render=()=>LolioNotation.render(preview,el.value);
    el.addEventListener("input",render);
    render();wrapper.append(el,preview);label.append(wrapper);
  }else label.append(el);
  parent.append(label);return el;
}
function editField(field,title){
  const previous=[...panels.children];
  const previousTitle=byId("panel-title").textContent;
  previous.forEach(child=>child.hidden=true);
  byId("panel-title").textContent=title;
  const editor=document.createElement("section");
  editor.className="field-editor";
  const readout=document.createElement("output");
  readout.className="editor-readout";
  const rows=document.createElement("div");
  rows.className="editor-keys";
  const actions=document.createElement("div");
  actions.className="editor-actions";
  editor.append(readout,rows,actions);
  panels.append(editor);
  panel.scrollTop=0;
  let value=field.value, cursor=value.length, page=0;
  const pages=[
    ["7","8","9","×","÷","4","5","6","+","−","1","2","3","(",")","0",",",";","^","=","x","π","e","i",":"],
    ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","[","]","<",">"],
    ["a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t","u","v","w","x","y","z","√(","sin(","cos(","ln("]
  ];
  function paint(){
    const caretNode=LolioNotation.render(readout,value,[cursor,cursor]);
    if(!caretNode)return;
    if(caretNode.offsetTop-readout.scrollTop>readout.clientHeight-20)readout.scrollTop=caretNode.offsetTop-readout.clientHeight+24;
    if(caretNode.offsetTop<readout.scrollTop)readout.scrollTop=caretNode.offsetTop;
  }
  function insert(text){
    if(value.length+text.length>field.maxLength)return;
    value=value.slice(0,cursor)+text+value.slice(cursor);
    cursor+=text.length;
    paint();
  }
  const paging=option("ABC",()=>{
    page=(page+1)%pages.length;
    paging.textContent=["ABC","abc","123"][page];
    draw();
  },actions);
  function draw(){
    rows.replaceChildren();
    for(const key of pages[page])option(key,()=>insert(key),rows);
    if(field.tagName==="TEXTAREA")option("Zeile",()=>insert("\n"),rows);
    else option("␣",()=>insert(" "),rows).setAttribute("aria-label","Leerzeichen");
    option("◀",()=>{cursor=Math.max(0,cursor-1);paint();},rows).setAttribute("aria-label","Cursor links");
    option("▶",()=>{cursor=Math.min(value.length,cursor+1);paint();},rows).setAttribute("aria-label","Cursor rechts");
    option("DEL",()=>{if(cursor){value=value.slice(0,cursor-1)+value.slice(cursor);cursor--;paint();}},rows);
    option("AC",()=>{value="";cursor=0;paint();},rows);
  }
  function finish(apply){
    if(apply){
      field.value=value;
      field.dispatchEvent(new Event("input",{bubbles:true}));
    }
    editor.remove();
    previous.forEach(child=>child.hidden=false);
    byId("panel-title").textContent=previousTitle;
    field.focus({preventScroll:true});
  }
  option("Abbrechen",()=>finish(false),actions);
  option("Übernehmen",()=>finish(true),actions,"primary").focus();
  draw();paint();
}
function switchMode(code){
  mode=code;label();
  if(modes[code].fields){openMode();return;}
  panel.close();clear();
}
function menu(){
  dialog("Berechnungsmodus");
  const list=document.createElement("div");list.className="mode-list";panels.append(list);
  for(const [code,config] of Object.entries(modes)){
    const b=option("",()=>switchMode(code),list);
    b.dataset.mode=code;b.setAttribute("aria-current",String(mode===code));
    const num=document.createElement("span");num.className="mode-code";num.textContent=code;
    b.append(num,config.name);
  }
}
function openMode(){
  const config=modes[mode];
  if(!config.fields){openOptions();return;}
  dialog(config.name);
  const form=document.createElement("form");form.className="mode-form";
  const fields=config.fields.map((field,i)=>addField(form,field,formValues[mode]?.[i]));
  const action=document.createElement("button");action.type="submit";action.className="primary";action.textContent="Berechnen";
  const readout=document.createElement("output");readout.className="mode-result";readout.hidden=true;readout.setAttribute("aria-live","polite");
  form.append(action,readout);panels.append(form);
  form.addEventListener("input",()=>{formValues[mode]=fields.map(f=>f.value);save();});
  form.addEventListener("submit",event=>{
    event.preventDefault();readout.hidden=false;
    try{
      const value=config.run(fields.map(f=>f.value),calculate,settings.angle);
      displayModeValue(readout,value);
      displayModeValue(result,value);
      if(typeof value==="number"){answer=value;exactAnswer=null;save();}
    }catch(error){readout.textContent=error.message;}
  });
}
function setup(){
  dialog("Einstellungen");
  const angle=addField(panels,{label:"Winkeleinheit",items:["DEG","RAD","GRA"]},settings.angle);
  const format=addField(panels,{label:"Zahlenformat",items:["Norm","Fix","Sci"]},settings.format);
  const digits=addField(panels,{label:"Stellen für Fix / Sci",items:["1","2","3","4","5","6","7","8","9","10"]},String(settings.digits));
  option("Übernehmen",()=>{
    Object.assign(settings,{angle:angle.value,format:format.value,digits:+digits.value});
    save();label();show(settings.format==="Norm");panel.close();
  },panels,"primary");
}
function historyPanel(){
  dialog("Rechenverlauf");
  if(!history.length){note("Sobald du etwas berechnest, erscheint es hier.");return;}
  for(const item of history){
    const button=option("",()=>{panel.close();loadEntry(item.entry);displaySavedResult(result,item.result);});
    button.classList.add("history-item");
    const expression=document.createElement("span");
    LolioNotation.render(expression,item.entry);
    const solution=document.createElement("span");solution.className="history-result";
    displaySavedResult(solution,item.result);
    solution.prepend("= ");
    button.append(expression,solution);
  }
}
function valuePanel(solveMode){
  if(!entry.value.trim()){report(Error("Zuerst einen Ausdruck eingeben."));return;}
  dialog(solveMode?"SOLVE · Gleichung lösen":"CALC · Variablen einsetzen");
  const etc=Object.keys(variables).filter(key=>new RegExp(`\\b${key}\\b`).test(entry.value));
  const fields=(solveMode?["x",...etc.filter(key=>key!=="x")]:etc).map(key=>[key,addField(panels,{label:solveMode&&key==="x"?"Startwert für x":key,value:String(variables[key])})]);
  if(!fields.length)note("Der Ausdruck enthält keine Variablen.");
  const out=document.createElement("output");out.className="mode-result";out.hidden=true;
  option(solveMode?"Lösen":"Berechnen",()=>{
    out.hidden=false;
    try {
      const values=Object.fromEntries(fields.map(([key,field])=>[key,calculate(field.value)]));
      if(solveMode){
        if(typeof values.x!=="number")throw Error("Der Startwert muss reell sein.");
        const x=Folio.solve(entry.value,values.x,options(values));
        variables.x=x;save();out.textContent=result.textContent="x = "+numberText(x);
      } else {evaluated=false;run(false,values);out.textContent=result.textContent;}
    }catch(error){out.textContent=error.message;}
  },panels,"primary");
  panels.append(out);
}
function picks(title,items){
  dialog(title);
  for(const [text,template] of items)option(text,()=>{panel.close();edit(template);});
}
function openOptions(){
  if(modes[mode].fields){openMode();return;}
  picks("Funktionen",[
    ["Betrag","abs(□)"],["Logarithmus zur Basis 10","log10(□)"],["Logarithmus mit Basis","log(□;□)"],
    ["Bestimmtes Integral","integ(□;□;□)"],["Ableitung an einer Stelle","der(□;□)"],
    ["Summe mit Grenzen","sigma(□;□;□)"],["Produkt mit Grenzen","prod(□;□;□)"],
    ["Zufallszahl als Ganzzahl","randInt(□;□)"],
    ...["sinh","cosh","tanh","asinh","acosh","atanh"].map(name=>[name,name+"(□)"]),
    ...(mode==="2"?[["Imaginäre Einheit","i"],["Realteil","re(□)"],["Imaginärteil","im(□)"],["Konjugiert","conj(□)"],["Argument in Radiant","arg(□)"]]:[])
  ]);
  option("Rechenverlauf",historyPanel);
}
function help(){
  dialog("Bedienhilfe");
  note("SHIFT aktiviert die goldene Zweitfunktion, ALPHA die rosafarbene. Mit ◀ und ▶ wechselst du zwischen Vorlagenfeldern. S⇔D schaltet verfügbare exakte Ergebnisse in Dezimalzahlen um.");
  note("Für Brüche, Wurzeln, Potenzen, Integrale und Summen erscheinen Felder an ihrer mathematischen Position. Mit ▲ und ▼ wechselst du zwischen Zeilen oder Grenzen. Das Komma trennt Dezimalstellen.");
  note("SHIFT + MENÜ öffnet SETUP für DEG, RAD, GRA und das Ausgabeformat. Tippe in Spezialmodi auf ein Feld, um es mit dem Tastenfeld zu bearbeiten.");
  const a=document.createElement("a");a.href="https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-de/f/fx-87_991DEX_DE.pdf";a.target="_blank";a.rel="noopener";a.textContent="Bedienungsanleitung des fx‑991DEX";panels.append(a);
}
function conversions(){
  dialog("Einheiten umrechnen");
  const value=addField(panels,{label:"Wert",value:"1"});
  const units=["mm","cm","m","km","inch","ft","yd","mi","g","kg","lb","oz","s","min","h","L","mL","degC","degF","K","Pa","bar","atm","J","kWh","N","lbf","W","hp","m/s","km/h","mph","rad","deg"];
  const from=addField(panels,{label:"Von",items:units},"m"),to=addField(panels,{label:"Nach",items:units},"cm");
  const out=document.createElement("output");out.className="mode-result";out.hidden=true;
  option("Umrechnen",()=>{
    out.hidden=false;
    try{out.textContent=numberText(math.unit(calculate(value.value),from.value).toNumber(to.value))+" "+to.value;}
    catch{out.textContent="Prüfe den Wert und wähle passende Einheiten.";}
  },panels,"primary");panels.append(out);
}
function reset(){
  dialog("Speicher zurücksetzen");
  note("Damit werden Verlauf, Variablen, Moduseingaben und Einstellungen auf diesem Gerät gelöscht.");
  option("Jetzt zurücksetzen",()=>{
    history=[];formValues={};answer=0;exactAnswer=null;
    for(const key in variables)variables[key]=0;
    Object.assign(settings,{angle:"DEG",format:"Norm",digits:4});
    mode="1";panel.close();clear();save();
  },panels,"primary");
}
const shiftInput={frac:"□+(□)/(□)",sqrt:"cbrt(□)",square:"^3",power:"nthRoot(□;□)",log:"10^(□)",ln:"exp(□)",neg:"log10(□)",dms:"factorial(□)",inverse:"!",sin:"asin(□)",cos:"acos(□)",tan:"atan(□)","(":"abs(□)",")":";",integral:"der(□;□)",x:"sigma(□;□;□)",comma:"%", "×":"permutations(□;□)","÷":"combinations(□;□)","+":"pol(□;□)","−":"rec(□;□)","0":"round(□)",decimal:"rand()",sci:"π",Ans:"%",equation:"!="};
const alphaInput={ENG:"i","equation":"=",x:"prod(□;□;□)",integral:":","×":"gcd(□;□)","÷":"lcm(□;□)","+":"trunc(□)","−":"floor(□)","0":"round(□;□)",decimal:"randInt(□;□)",sci:"e"};
function engineering(direction){
  const n=last;
  if(typeof n!=="number"||!n)return;
  const exponent=Math.floor(Math.log10(Math.abs(n))/3)*3+direction*3;
  displayResult(result,Folio.toText(n/10**exponent)+" × 10^("+exponent+")");
}
function action(key){
  if(key==="ON"){
    powered=true;document.querySelector(".calculator").classList.remove("standby");
    modifier="";clear();return;
  }
  if(!powered)return;
  if(key==="SHIFT"||key==="ALPHA"){
    const next=key.toLowerCase();modifier=modifier===next?"":next;label();return;
  }
  const pressed=modifier;modifier="";label();
  const info=keys.get(key);
  if(storeTarget){
    const target=key==="M+"?"M":info?.alpha;
    storeTarget=false;label();
    if(target&&Object.hasOwn(variables,target)){variables[target]=answer;save();result.textContent=target+" = "+numberText(answer);return;}
  }
  if(key==="MENU"){if(pressed==="shift")setup();else menu();return;}
  if(key==="OPTN"){openOptions();return;}
  if(key==="AC"){
    clear();
    if(pressed==="shift"){powered=false;document.querySelector(".calculator").classList.add("standby");}
    return;
  }
  if(key==="HIST"){historyPanel();return;}
  if(key==="CALC"){if(pressed==="alpha")edit("=");else valuePanel(pressed==="shift");return;}
  if(key==="="){run(pressed==="shift");return;}
  if(key==="◀"||key==="▶"){move(key==="◀"?-1:1);return;}
  if(key==="▲"||key==="▼"){vertical(key==="▲"?-1:1);return;}
  if(key==="DEL"){if(pressed==="shift"){const recent=entry.value;loadEntry(previousEntry);previousEntry=recent;}else del();return;}
  if(key==="S⇔D"&&pressed!=="alpha"){
    if(pressed==="shift"&&lastExact&&/^[-]?\d+\/\d+$/.test(lastExact)){
      const [a,b]=lastExact.split("/").map(BigInt),whole=a/b,remainder=a%b;
      if(whole&&remainder){result.replaceChildren(String(whole)+" ",Folio.mathMarkup(`${remainder<0n?-remainder:remainder}/${b}`));return;}
    }
    show(!result.querySelector("math"));return;
  }
  if(key==="STO"){
    if(pressed==="shift"){picks("Variable abrufen",Object.keys(variables).map(k=>[k,k]));return;}
    if(!evaluated&&entry.value.trim()){run();if(!evaluated)return;}
    storeTarget=true;label();return;
  }
  if(key==="M+"&&pressed!=="alpha"){
    if(!evaluated&&entry.value.trim()){run();if(!evaluated)return;}
    if(typeof answer==="number"){variables.M+=(pressed==="shift"?-1:1)*answer;save();result.textContent="M = "+numberText(variables.M);}
    return;
  }
  if(key==="ENG"&&pressed!=="alpha"){engineering(pressed==="shift"?1:0);return;}
  if(key==="hyp"){picks("Hyperbelfunktionen",["sinh","cosh","tanh","asinh","acosh","atanh"].map(n=>[n,n+"(□)"]));return;}
  if(pressed==="shift"){
    if(key==="7"){
      picks("Naturkonstanten",[["Lichtgeschwindigkeit c","299792458"],["Elementarladung e","1.602176634e-19"],["Planck-Konstante h","6.62607015e-34"],["Avogadro-Konstante Nₐ","6.02214076e23"],["Boltzmann-Konstante k","1.380649e-23"],["Gravitationskonstante G","6.67430e-11"],["Elektronenmasse mₑ","9.1093837139e-31"],["Protonenmasse mₚ","1.67262192595e-27"]]);return;
    }
    if(key==="8"){conversions();return;}
    if(key==="9"){reset();return;}
    if(shiftInput[key]){const token=shiftInput[key];edit(token,{continuation:/^[!^%]/.test(token)});return;}
  }
  if(pressed==="alpha"&&(alphaInput[key]||info?.alpha)){edit(alphaInput[key]||info.alpha);return;}
  if(key==="square"){edit("^2",{continuation:true});return;}
  // The dedicated scientific-notation key takes a signed integer exponent.
  // Continue outside its field on the next binary operator, not on a digit.
  if(info&&["+","−","×","÷",")"].includes(key)&&!evaluated){
    const a=entry.selectionStart,b=entry.selectionEnd;
    const sci=templatesAt(LolioNotation.templates(entry.value),a)
      .find(({node})=>node.kind==="power"&&entry.value.slice(node.start-3,node.start)==="·10");
    if(sci){
      const {node,index}=sci;
      const field=node.fields[index];
      const exponent=entry.value.slice(field.start,field.end);
      if(a===b&&a===field.end&&/^[+−-]?\d+$/.test(exponent))caret(node.end);
    }
  }
  if(info)edit(info.insert,{continuation:["×","÷","+","−","power","inverse","sci"].includes(key),wrap:key==="frac"});
}
document.querySelectorAll("[data-key]").forEach(button=>{
  button.addEventListener("pointerdown",event=>event.preventDefault());
  button.addEventListener("click",()=>action(button.dataset.key));
});
byId("help").addEventListener("click",help);
update();
if("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("./sw.js").catch(()=>{});

async function ensureDisplayFonts(){
  if(!("fonts" in document)||!("FontFace" in window))return;
  await document.fonts.ready;
  const sources={
    FolioSans:"inter.woff2",
    FolioMono:"plex-mono.woff2",
    FolioSymbols:"symbols.woff"
  };
  await Promise.allSettled([...document.fonts].filter(face=>face.status==="error").map(async face=>{
    const file=sources[face.family];
    if(!file)return;
    const response=await fetch("./"+file);
    if(!response.ok)return;
    const fallback=new FontFace(face.family,await response.arrayBuffer(),{weight:face.weight});
    document.fonts.add(await fallback.load());
  }));
}
ensureDisplayFonts();
