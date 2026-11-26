/* global Folio, FolioModes, math */
"use strict";
const byId=id=>document.getElementById(id);
const entry=byId("entry"), entryLine=byId("entry-line"), result=byId("result"), screen=byId("preview");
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
  ["frac","▭⁄▭","Gem.","", "(□)/(□)"],["sqrt","√","∛","","sqrt(□)"],["square","x²","x³"],["power","xⁿ","ⁿ√","","^□"],["log","log","10ˣ","","log(□;□)"],["ln","ln","eˣ","","ln(□)"],
  ["neg","(−)","log₁₀","A","-"],["dms","° ′ ″","Fakt.","B","dms(□;□;□)"],["inverse","x⁻¹","x!","C","^(-1)"],["sin","sin","sin⁻¹","D","sin(□)"],["cos","cos","cos⁻¹","E","cos(□)"],["tan","tan","tan⁻¹","F","tan(□)"],
  ["STO","STO","RCL"],["ENG","ENG","ENG−","i"],["(","(","Abs"],[")",")",";","x"],["S⇔D","S⇔D","a b/c","y"],["M+","M+","M−","M"]
];
const numbers=[
  ["7","7","CONST"],["8","8","CONV"],["9","9","RESET"],["DEL","DEL","UNDO"],["AC","AC","OFF"],
  ["4"],["5"],["6"],["×","×","nPr","GCD"],["÷","÷","nCr","LCM"],
  ["1"],["2"],["3"],["+","+","Pol","Int"],["−","−","Rec","⌊x⌋"],
  ["0","0","Rnd","RndFix"],["decimal",",","Ran#","RanInt",","],["sci","×10ˣ","π","e","×10^(□)"],["Ans","Ans","%"],["=","=","≈"]
];
const names={frac:"Bruch",sqrt:"Quadratwurzel",square:"Quadrat",power:"Potenz",integral:"Integral",inverse:"Kehrwert",decimal:"Dezimalkomma",sci:"Zehnerpotenz","◀":"Cursor links","▶":"Cursor rechts","▲":"Vorherige Eingabe","▼":"Nächste Eingabe",equation:"Gleichheitszeichen eingeben",HIST:"Verlauf"};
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
function bracketEnd(value,start){
  let depth=0;
  for(let i=start;i<value.length;i++){
    if(value[i]==="(")depth++;
    if(value[i]===")"&&--depth===0)return i;
  }
  return -1;
}
function fractionAt(value,start){
  if(value[start]!=="(")return null;
  const topEnd=bracketEnd(value,start);
  if(topEnd<0||value.slice(topEnd+1,topEnd+3)!=="/(")return null;
  const bottomEnd=bracketEnd(value,topEnd+2);
  if(bottomEnd<0)return null;
  return {top:[start+1,topEnd],bottom:[topEnd+3,bottomEnd],end:bottomEnd+1};
}
function drawEntry(){
  const value=entry.value, a=entry.selectionStart, b=entry.selectionEnd;
  let marker=null, hasFraction=false;
  function part(parent,start,end){
    for(let i=start;i<end;i++){
      if(i===a&&a===b&&!marker){
        marker=document.createElement("span");
        marker.className="cursor";parent.append(marker);
      }
      const fraction=fractionAt(value,i);
      if(fraction&&fraction.end<=end){
        hasFraction=true;
        const shell=document.createElement("span");
        shell.className="entry-fraction";
        for(const range of [fraction.top,fraction.bottom]){
          const field=document.createElement("span");
          part(field,...range);shell.append(field);
        }
        parent.append(shell);
        i=fraction.end-1;
        continue;
      }
      if(value[i]===square||(i>=a&&i<b)){
        const cell=document.createElement("span");
        cell.className=value[i]===square?"placeholder":"";
        if(i>=a&&i<b){cell.classList.add("selection");marker??=cell;}
        if(value[i]!==square)cell.textContent=value[i];
        parent.append(cell);
      }else parent.append(value[i]);
    }
    if(end===a&&a===b&&!marker){
      marker=document.createElement("span");
      marker.className="cursor";parent.append(marker);
    }
  }
  entryLine.replaceChildren();
  part(entryLine,0,value.length);
  entryLine.classList.toggle("natural-fraction",hasFraction);
  entryLine.setAttribute("aria-label",value?"Rechenausdruck "+value:"Leerer Rechenausdruck");
  if(marker){
    const bounds=entryLine.getBoundingClientRect();
    const cursor=marker.getBoundingClientRect();
    if(cursor.right>bounds.right-5)entryLine.scrollLeft+=cursor.right-bounds.right+8;
    if(cursor.left<bounds.left)entryLine.scrollLeft+=cursor.left-bounds.left;
    if(cursor.bottom>bounds.bottom-2)entryLine.scrollTop+=cursor.bottom-bounds.bottom+4;
    if(cursor.top<bounds.top)entryLine.scrollTop+=cursor.top-bounds.top;
  }
  return hasFraction;
}
function update(){
  const liveFraction=drawEntry();
  screen.replaceChildren();
  if(!liveFraction&&/[√^]|sqrt|integ|nthRoot|sigma|prod/.test(entry.value)&&!entry.value.includes(square)){
    try{screen.append(Folio.mathMarkup(entry.value));}catch{ /* The line may be incomplete. */ }
  }
  label();
}
function caret(a,b=a){
  entry.setSelectionRange(a,b);drawEntry();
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
  if(wrap&&selected&&selected!==square)template=template.replace(square,selected);
  if(wrap&&start===end&&raw==="(□)/(□)"&&start===entry.value.length&&/^[-−]?\d+(?:[,.]\d+)?$/.test(entry.value)){
    template=raw.replace(square,entry.value);
    start=0;
  }
  if(entry.value.length-(end-start)+template.length>entry.maxLength)return;
  entry.setRangeText(template,start,end,"end");
  const hole=template.indexOf(square);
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
function show(exact=true){
  if(last===null)return;
  if(exact&&lastExact){
    try{result.replaceChildren(Folio.mathMarkup(lastExact.replace(/(\d)√/g,"$1*√")));return;}catch{result.textContent=lastExact;return;}
  }
  result.textContent=numberText(last);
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
function vertical(direction){
  const value=entry.value, cursor=entry.selectionStart;
  let nearest=null;
  for(let i=0;i<=cursor;i++){
    const fraction=fractionAt(value,i);
    if(!fraction)continue;
    const from=direction<0?fraction.top:fraction.bottom;
    const to=direction<0?fraction.bottom:fraction.top;
    if(cursor>=from[0]&&cursor<=from[1])nearest={from,to};
  }
  if(nearest){
    const {from,to}=nearest;
    const target=Math.min(to[0]+cursor-from[0],to[1]);
    const hole=value.indexOf(square,to[0]);
    if(hole>=to[0]&&hole<to[1])caret(hole,hole+1);else caret(target);
    return;
  }
  const inside=Array.from(value,(_,i)=>fractionAt(value,i)).some(f=>f&&[f.top,f.bottom].some(([a,b])=>cursor>=a&&cursor<=b));
  if(!inside)recall(direction);
}
function recall(direction){
  if(!history.length)return;
  if(historyIndex===-1&&direction<0)return;
  historyIndex=Math.max(-1,Math.min(history.length-1,historyIndex+direction));
  loadEntry(historyIndex===-1?"":history[historyIndex].entry);
}
function move(direction){
  const a=entry.selectionStart,b=entry.selectionEnd;
  const hole=direction>0?entry.value.indexOf(square,b):entry.value.lastIndexOf(square,a-1);
  const between=direction>0?entry.value.slice(b,hole):entry.value.slice(hole+1,a);
  if(hole>=0&&(a!==b||/^[();/^]*$/.test(between))){caret(hole,hole+1);return;}
  caret(Math.min(entry.value.length,Math.max(0,a!==b?(direction>0?b:a):a+direction)));
}
function del(){
  if(evaluated)evaluated=false;
  const a=entry.selectionStart,b=entry.selectionEnd;
  previousEntry=entry.value;
  const start=a===b?Math.max(0,a-1):a;
  entry.setRangeText("",start,b,"end");caret(start);update();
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
  label.append(el);parent.append(label);return el;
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
    const caretNode=document.createElement("span");
    caretNode.className="cursor";
    readout.replaceChildren(value.slice(0,cursor),caretNode,value.slice(cursor));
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
      readout.textContent=typeof value==="string"?value:numberText(value);
      result.textContent=readout.textContent;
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
    const button=option("",()=>{panel.close();loadEntry(item.entry);result.textContent=item.result;});
    button.classList.add("history-item");
    const solution=document.createElement("span");solution.className="history-result";solution.textContent="= "+item.result;
    button.append(item.entry,solution);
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
    ["Integral · Term; unten; oben","integ(□;□;□)"],["Ableitung · Term; Stelle","der(□;□)"],
    ["Summe · Term; Start; Ende","sigma(□;□;□)"],["Produkt · Term; Start; Ende","prod(□;□;□)"],
    ["Zufallszahl als Ganzzahl","randInt(□;□)"],
    ...["sinh","cosh","tanh","asinh","acosh","atanh"].map(name=>[name,name+"(□)"]),
    ...(mode==="2"?[["Imaginäre Einheit","i"],["Realteil","re(□)"],["Imaginärteil","im(□)"],["Konjugiert","conj(□)"],["Argument in Radiant","arg(□)"]]:[])
  ]);
  option("Rechenverlauf",historyPanel);
}
function help(){
  dialog("Bedienhilfe");
  note("SHIFT aktiviert die goldene Zweitfunktion, ALPHA die rosafarbene. Mit ◀ und ▶ wechselst du zwischen Vorlagenfeldern. S⇔D schaltet verfügbare exakte Ergebnisse in Dezimalzahlen um.");
  note("Beispiele · (1)/(2)+(1)/(3), sin(30), integ(x^2;0;3). Das Komma trennt Dezimalstellen. SHIFT + ) setzt ein Semikolon zwischen Funktionsargumenten.");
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
  result.textContent=Folio.toText(n/10**exponent)+" × 10^"+exponent;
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
  if(key==="▲"||key==="▼"){vertical(key==="▲"?1:-1);return;}
  if(key==="DEL"){if(pressed==="shift"){const recent=entry.value;loadEntry(previousEntry);previousEntry=recent;}else del();return;}
  if(key==="S⇔D"&&pressed!=="alpha"){
    if(pressed==="shift"&&lastExact&&/^[-]?\d+\/\d+$/.test(lastExact)){
      const [a,b]=lastExact.split("/").map(BigInt),whole=a/b,remainder=a%b;
      if(whole&&remainder){result.textContent=`${whole} ${remainder<0n?-remainder:remainder}/${b}`;return;}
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
