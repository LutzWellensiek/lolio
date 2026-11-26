"use strict";
globalThis.LolioNotation=(()=>{
  const hole="□";
  const lo=(start,end,y=0)=>({start,end,y});
  const layouts={
    integ:{order:[0,1,2],heights:[0,1,-1],columns:[1,0,0]},sigma:{order:[0,1,2],heights:[0,1,-1],columns:[1,0,0]},
    prod:{order:[0,1,2],heights:[0,1,-1],columns:[1,0,0]},der:{order:[0,1],heights:[0,1]},
    nthRoot:{order:[1,0],heights:[0,-1]},log:{order:[1,0],heights:[0,1]},
    exp:{order:[0],heights:[-1]}
  };
  const inverseNames={asin:"sin",acos:"cos",atan:"tan",asinh:"sinh",acosh:"cosh",atanh:"tanh"};
  const names={gcd:"ggT",lcm:"kgV",pol:"Pol",rec:"Rec",randInt:"RanInt",trunc:"Int",nInt:"Int",round:"Rnd",rem:"Rest",log10:"log",re:"Re",im:"Im"};
  function matching(source,start,end){
    let level=1;
    for(let pos=start+1;pos<end;pos++){
      if(source[pos]==="(")level++;
      if(source[pos]===")"&&--level===0)return pos;
    }
    return -1;
  }
  function argumentsAt(source,start,end){
    const args=[];
    let left=start, depth=0;
    for(let i=start;i<end;i++){
      if("([".includes(source[i]))depth++;
      if(")]".includes(source[i]))depth--;
      if(source[i]===";"&&depth===0){args.push(lo(left,i));left=i+1;}
    }
    return [...args,lo(left,end)];
  }
  function structureAt(source,start,end){
    const ch=source[start];
    if(ch==="("){
      const middle=matching(source,start,end);
      if(middle>=0&&source.slice(middle+1,middle+3)==="/("){
        const close=matching(source,middle+2,end);
        if(close>=0)return {kind:"fraction",start,end:close+1,fields:[lo(start+1,middle,-1),lo(middle+3,close,1)]};
      }
      return null;
    }
    if(ch==="^"){
      const grouped=source[start+1]==="(";
      const close=grouped?matching(source,start+1,end):-1;
      if(close>=0)return {kind:"power",start,end:close+1,fields:[lo(start+2,close,-1)]};
      const atom=source.slice(start+1,end).match(/^(?:\d+(?:[.,]\d+)?|[a-zπ□])/i);
      if(atom)return {kind:"power",start,end:start+1+atom[0].length,fields:[lo(start+1,start+1+atom[0].length,-1)]};
      return null;
    }
    if(!/[a-z√]/i.test(ch))return null;
    const call=source.slice(start,end).match(/^([a-z][a-z0-9]*|√)\(/i);
    if(!call)return null;
    const open=start+call[0].length-1;
    const close=matching(source,open,end);
    const name=call[1];
    const args=argumentsAt(source,open+1,close>=0?close:end);
    const layout=layouts[name];
    const fields=layout?.order.length===args.length?layout.order.map(i=>({...args[i],y:layout.heights[i],column:layout.columns?.[i]??0})):args;
    return {kind:"call",name,start,end:close>=0?close+1:end,fields,args,closed:close>=0};
  }
  function templates(source){
    const result=[];
    function scan(start,end){
      for(let i=start;i<end;i++){
        const node=structureAt(source,i,end);
        if(!node)continue;
        result.push(node);
        for(const {start:left,end:right} of node.fields)scan(left,right);
        i=node.end-1;
      }
    }
    scan(0,source.length);
    return result;
  }
  function span(name,...children){
    const el=document.createElement("span");
    el.className=name;el.append(...children);return el;
  }
  function render(container,source,selection){
    let marker=null;
    const [a,b]=selection??[-1,-1];
    function cursor(parent,index){
      if(index!==a||a!==b||marker)return;
      marker=span("cursor");marker.setAttribute("aria-hidden","true");
      parent.append(marker);
    }
    function literal(parent,text,index){
      cursor(parent,index);
      const selected=index>=a&&index<b;
      if(text===hole){
        const box=span(selected?"placeholder selection":"placeholder");
        box.setAttribute("aria-label","Leeres Feld");
        if(selected)marker??=box;
        parent.append(box);
      }else if(selected){
        const cell=span("selection",text);
        marker??=cell;parent.append(cell);
      }else parent.append(text);
    }
    function field(range,editable=true){
      const el=span("notation-field");
      if(editable&&range.start===range.end){
        if(range.start===a&&a===b){
          const selected=span("placeholder selection");
          selected.setAttribute("aria-label","Leeres Feld");
          marker??=selected;el.append(selected);
        }else literal(el,hole,range.start);
      }else sequence(el,range.start,range.end);
      return el;
    }
    const fs=(top,bottom)=>span("entry-fraction",top,bottom);
    const script=(base,text,below=false)=>span("notation-script",base,span(below?"notation-sub":"notation-sup",text));
    const parens=(...content)=>span("notation-parens","(",...content,")");
    const limits=(sign,lower,upper)=>span("notation-limits",span("notation-upper",upper),span("notation-large",sign),span("notation-lower",lower));
    function root(content,index){
      const radical=span("notation-radical",span("notation-root-mark","√"),span("notation-radicand",content));
      return index?span("notation-indexed-root",span("notation-root-index",index),radical):radical;
    }
    function nodeMarkup(node){
      if(node.kind==="fraction")return fs(...node.fields.map(r=>field(r)));
      if(node.kind==="power")return span("notation-sup",field(node.fields[0]));
      const {name,closed}=node;
      const args=node.args.map(r=>field(r,name!=="rand"));
      const [one,two,three]=args;
      if((name==="sqrt"||name==="√")&&args.length===1)return root(one);
      if(name==="cbrt"&&args.length===1)return root(one,"3");
      if(name==="nthRoot"&&args.length===2)return root(one,two);
      if(name==="integ"&&args.length===3)return span("notation-term",span("notation-integral",span("notation-large","∫"),span("notation-integral-bounds",three,two)),one," dx");
      if((name==="sigma"||name==="prod")&&args.length===3)return span("notation-term",limits(name==="sigma"?"∑":"∏",span("notation-term","x=",two),three),parens(one));
      if(name==="der"&&args.length===2)return span("notation-term",fs(span("notation-field","d"),span("notation-field","dx")),parens(one),script("│",span("notation-term","x=",two),true));
      if(name==="log"&&args.length===2)return span("notation-term",script("log",two,true),parens(one));
      if(name==="exp"&&args.length===1)return script("e",one);
      if(name==="abs"&&args.length===1)return span("notation-term","│",one,"│");
      if(name==="floor"&&args.length===1)return span("notation-term","⌊",one,"⌋");
      if(name==="ceil"&&args.length===1)return span("notation-term","⌈",one,"⌉");
      if(name==="norm"&&args.length===1)return span("notation-term","‖",one,"‖");
      if(name==="factorial"&&args.length===1)return span("notation-term",parens(one),"!");
      if((name==="combinations"||name==="permutations")&&args.length===2)return span("notation-term",one,name==="combinations"?" C ":" P ",two);
      if(name==="dms"&&args.length===3)return span("notation-term",one,"° ",two,"′ ",three,"″");
      if(name==="rand"&&node.args[0].start===node.args[0].end)return span("notation-term","Ran#");
      if(name==="conj"&&args.length===1)return span("notation-overline",one);
      if(name==="inv"&&args.length===1)return script(parens(one),"−1");
      if(name==="transpose"&&args.length===1)return script(parens(one),"T");
      if(inverseNames[name]&&args.length===1)return span("notation-term",script(inverseNames[name],"−1"),parens(one));
      const label=name==="round"&&args.length===2?"RndFix":names[name]??name;
      const content=args.flatMap((arg,i)=>i?["; ",arg]:[arg]);
      return span("notation-term",label,"(",...content,closed?")":"");
    }
    function sequence(parent,start,end){
      for(let pos=start;pos<end;pos++){
        cursor(parent,pos);
        const node=structureAt(source,pos,end);
        if(node){
          parent.append(nodeMarkup(node));
          pos=node.end-1;
          continue;
        }
        const scientific=/\d/.test(source[pos])&&source.slice(pos,end).match(/^\d+(?:[.,]\d+)?[eE]([+−-]?\d+)/);
        if(scientific){
          const text=scientific[0], split=pos+text.search(/[eE]/);
          const mantissa=span("notation-field");
          for(let i=pos;i<split;i++)literal(mantissa,source[i],i);
          cursor(mantissa,split);
          parent.append(mantissa,"×",script("10",field(lo(split+1,pos+text.length),false)));
          pos+=text.length-1;
          continue;
        }
        const pair=source.slice(pos,pos+2);
        if(["==","!=","<=",">="].includes(pair)){
          literal(parent,{"==":"=","!=":"≠","<=":"≤",">=":"≥"}[pair],pos++);
          continue;
        }
        literal(parent,{"*":"×","·":"×","-":"−"}[source[pos]]??source[pos],pos);
      }
      cursor(parent,end);
    }
    container.replaceChildren();
    sequence(container,0,source.length);
    return marker;
  }
  return {render,templates};
})();
