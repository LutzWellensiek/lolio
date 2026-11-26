/* global Folio, math */
"use strict";
globalThis.FolioModes = (() => {
  const {toText,polynomial,inequality}=Folio;
  const input=(label,value,type="text")=>({label,value,type});
  const select=(label,items)=>({label,items});
  const integer=(text,min,max)=>{
    if (!text.trim()) throw Error("Bitte eine ganze Zahl eingeben.");
    const value=Number(text.trim());
    if(!Number.isSafeInteger(value)||value<min||value>max) throw Error(`Erwartet wird eine ganze Zahl zwischen ${min} und ${max}.`);
    return value;
  };
  const list=(text,calc)=>text.trim().split(/[;\n]+/).filter(s=>s.trim()).map(s=>real(calc(s)));
  function real(value){
    if(typeof value!=="number"||!Number.isFinite(value)) throw Error("Reelle Zahlen erforderlich.");
    return value;
  }
  function rows(text,calc){
    const out=text.trim().split("\n").filter(s=>s.trim()).map(line=>list(line,calc));
    if (!out.length||!out[0].length||out.some(r=>r.length!==out[0].length)) throw Error("Alle Zeilen brauchen gleich viele Werte.");
    return out;
  }
  const lines=(labels,values)=>labels.map((label,i)=>label+" = "+toText(values[i])).join("\n");
  function base([from,to,expression]){
    const radix=Number(from);
    const source=expression.trim().toUpperCase();
    let match=source.match(/^(NOT)\s+([0-9A-F]+)$/);
    const unary=Boolean(match);
    if (!match) match=source.match(/^(-?[0-9A-F]+)(?:\s*(AND|OR|XOR|XNOR|[+*\/\-])\s*(-?[0-9A-F]+))?$/);
    if(!match) throw Error("Beispiel: FF XOR 0F");
    const parse=value=>{
      const digits=value.replace(/^-/,"");
      if(![...digits].every(char=>parseInt(char,16)<radix)) throw Error("Ziffer passt nicht zur Basis.");
      const n=parseInt(digits,radix)*(value.startsWith("-")?-1:1);
      if(n<-(2**31)||n>2**32-1) throw Error("32-Bit-Bereich überschritten.");
      return n|0;
    };
    const ops={AND:(a,b)=>a&b,OR:(a,b)=>a|b,XOR:(a,b)=>a^b,XNOR:(a,b)=>~(a^b),"+":(a,b)=>a+b,"-":(a,b)=>a-b,"*":(a,b)=>a*b,"/":(a,b)=>Math.trunc(a/b)};
    const answer=unary?~parse(match[2]):match[2]?ops[match[2]](parse(match[1]),parse(match[3])):parse(match[1]);
    if(!Number.isSafeInteger(answer)||answer<-(2**31)||answer>2**31-1) throw Error("Mathematischer Fehler oder 32-Bit-Überlauf.");
    return (to==="10"?answer:answer>>>0).toString(+to).toUpperCase();
  }

  function statistics([kind,xs,ys],calc){
    const x=list(xs,calc), y=list(ys,calc), n=x.length;
    if(!n) throw Error("Gib mindestens einen x-Wert ein.");
    const mean=math.mean(x);
    const population=Math.sqrt(math.mean(x.map(v=>(v-mean)**2)));
    const labels=["n","x̄","Σx","σx","Min","Max"];
    const values=[n,mean,math.sum(x),population,Math.min(...x),Math.max(...x)];
    if(n>1){labels.push("sx");values.push(population*Math.sqrt(n/(n-1)));}
    if(kind==="Linear"){
      if(y.length!==n||n<2||!population) throw Error("Für die Regression brauchst du mindestens zwei Paare mit verschiedenen x-Werten.");
      const meanY=math.mean(y);
      const covariance=math.mean(x.map((v,i)=>(v-mean)*(y[i]-meanY)));
      const stdevY=Math.sqrt(math.mean(y.map(v=>(v-meanY)**2)));
      const b=covariance/population**2;
      labels.push("a","b");values.push(meanY-b*mean,b);
      if(stdevY){labels.push("r");values.push(covariance/(population*stdevY));}
    }
    return lines(labels,values);
  }

  const normalCdf=x=>.5*(1+math.erf(x/Math.SQRT2));
  function distributions([kind,a,b,p1,p2],calc){
    const number=s=>real(calc(s));
    const x=number(a), param=number(p1);
    if(kind.startsWith("Normal")){
      const sigma=number(p2);
      if(!(sigma>0)) throw Error("σ muss größer als null sein.");
      const z=(x-param)/sigma;
      if(kind==="Normal PD")return Math.exp(-z*z/2)/(sigma*Math.sqrt(2*Math.PI));
      if(kind==="Normal Invers"){
        if(x<=0||x>=1)throw Error("Die Wahrscheinlichkeit muss zwischen 0 und 1 liegen.");
        let low=-10,high=10;
        for(let i=0;i<60;i++){const mid=(low+high)/2;if(normalCdf(mid)<x)low=mid;else high=mid;}
        return param+sigma*(low+high)/2;
      }
      const upper=number(b);
      if(upper<x) throw Error("Die Obergrenze muss mindestens so groß sein wie die Untergrenze.");
      return normalCdf((upper-param)/sigma)-normalCdf(z);
    }
    if (!Number.isSafeInteger(x)||x<0||x>10000)throw Error("x muss eine ganze Zahl zwischen 0 und 10 000 sein.");
    const binomial=kind.startsWith("Binomial");
    const n=binomial?param:Infinity;
    const probability=binomial?number(p2):null;
    if(binomial&&(!Number.isSafeInteger(n)||n<0||n>10000||probability<0||probability>1))throw Error("Ungültige Binomialparameter.");
    if(!binomial&&param<0)throw Error("λ muss mindestens null sein.");
    if(binomial&&x>n)return kind.endsWith("CD")?1:0;
    const density=k=>{
      if(binomial&&probability===0)return +(k===0);
      if(binomial&&probability===1)return +(k===n);
      if(!binomial&&param===0)return +(k===0);
      return Math.exp(binomial
        ? math.lgamma(n+1)-math.lgamma(k+1)-math.lgamma(n-k+1)+k*Math.log(probability)+(n-k)*Math.log1p(-probability)
        : -param+k*Math.log(param)-math.lgamma(k+1));
    };
    if(kind.endsWith("PD"))return density(x);
    let sum=0;
    for(let k=0;k<=x;k++)sum+=density(k);
    return Math.min(1,sum);
  }

  function spreadsheet([text],calc){
    const grid=text.split("\n").slice(0,45).map(line=>line.split(";").slice(0,5));
    const cache=new Map();
    const visiting=new Set();
    function get(col,row){
      const id=String.fromCharCode(65+col)+(row+1);
      if(cache.has(id))return cache.get(id);
      if(visiting.has(id))throw Error("Zirkelbezug bei "+id);
      const cell=(grid[row]?.[col]??"").trim();
      if(!cell)return 0;
      visiting.add(id);
      const expression=cell.replace(/^=/,"").replace(/\b([A-E])([1-9][0-9]?)\b/gi,(_,column,index)=>"("+get(column.toUpperCase().charCodeAt(0)-65,+index-1)+")");
      const result=real(calc(expression));
      visiting.delete(id);cache.set(id,result);
      return result;
    }
    return grid.map((row,i)=>row.map((value,j)=>value.trim()?String.fromCharCode(65+j)+(i+1)+" = "+toText(get(j,i)):"").filter(Boolean).join("   ")).filter(Boolean).join("\n")||"Keine Zellen befüllt.";
  }

  return {
    1:{name:"Berechnungen"},
    2:{name:"Komplexe Zahlen"},
    3:{name:"Basis-N",fields:[select("Eingabebasis",["10","2","8","16"]),select("Ausgabebasis",["2","8","10","16"]),input("Ausdruck","42")],run:base},
    4:{name:"Matrizen",fields:[select("Operation",["A × B","A + B","A − B","det(A)","A⁻¹","Aᵀ"]),input("Matrix A · ; trennt Spalten","1;2\n3;4","textarea"),input("Matrix B · eine Zeile pro Zeile","2;0\n0;2","textarea")],run:([op,a,b],calc)=>{
      const A=rows(a,calc);
      if(op==="det(A)")return math.det(A);
      if(op==="A⁻¹")return math.inv(A);
      if(op==="Aᵀ")return math.transpose(A);
      const B=rows(b,calc);
      return {"A × B":math.multiply,"A + B":math.add,"A − B":math.subtract}[op](A,B);
    }},
    5:{name:"Vektoren",fields:[select("Operation",["Skalarprodukt","Kreuzprodukt","Betrag A","Winkel A/B","A + B","A − B"]),input("Vektor A","3;0;0"),input("Vektor B","2;2;0")],run:([op,a,b],calc,angle)=>{
      const A=list(a,calc),B=list(b,calc);
      if(![2,3].includes(A.length))throw Error("A braucht 2 oder 3 Koordinaten.");
      if(op==="Betrag A")return math.norm(A);
      if(A.length!==B.length)throw Error("Beide Vektoren brauchen gleich viele Koordinaten.");
      if(op==="Kreuzprodukt")return math.cross(A.length===2?[...A,0]:A,B.length===2?[...B,0]:B);
      if(op==="Skalarprodukt")return math.dot(A,B);
      if(op==="A + B")return math.add(A,B);
      if(op==="A − B")return math.subtract(A,B);
      const denominator=math.norm(A)*math.norm(B);
      if(!denominator)throw Error("Der Nullvektor hat keine Richtung.");
      const alpha=Math.acos(Math.max(-1,Math.min(1,math.dot(A,B)/denominator)));
      return alpha*({DEG:180/Math.PI,GRA:200/Math.PI,RAD:1}[angle]);
    }},
    6:{name:"Statistik",fields:[select("Modell",["1 Variable","Linear"]),input("x-Werte · mit ; trennen","1;2;3;4"),input("y-Werte · bei Regression","2;4;6;8")],run:statistics},
    7:{name:"Verteilungen",fields:[select("Verteilung",["Normal CD","Normal PD","Normal Invers","Binomial PD","Binomial CD","Poisson PD","Poisson CD"]),input("x / Untergrenze / Wahrscheinlichkeit","-1"),input("Obergrenze · nur Normal CD","1"),input("μ / n / λ","0"),input("σ / p","1")],run:distributions},
    8:{name:"Tabellenkalkulation",fields:[input("Zellen A–E · ; trennt Spalten, jede Zeile ist eine Tabellenzeile","2;3;=A1+B1\n4;5;=A2*B2","textarea")],run:spreadsheet},
    9:{name:"Wertetabelle",fields:[input("f(x)","x^2"),input("g(x) · optional",""),input("Start","-2"),input("Ende","2"),input("Schritt","1")],run:([f,g,start,end,step],calc)=>{
      const [a,b,h]=[start,end,step].map(s=>real(calc(s)));
      if(h<=0||b<a||(b-a)/h>100)throw Error("Bitte einen positiven Schritt und höchstens 101 Werte wählen.");
      const result=[g.trim()?"x  |  f(x)  |  g(x)":"x  |  f(x)"];
      const value=(expr,x)=>{try{return toText(calc(expr,{x}));}catch{return "Fehler";}};
      for(let i=0;i<=Math.floor((b-a)/h+1e-10);i++){
        const x=a+i*h;
        result.push([toText(x),value(f,x),...(g.trim()?[value(g,x)]:[])].join("  |  "));
      }
      return result.join("\n");
    }},
    A:{name:"Gleichungen",fields:[select("Typ",["Polynom","Lineares System"]),input("Koeffizienten · von höchster Potenz absteigend oder je Zeile inkl. rechter Seite","1;-5;6","textarea")],run:([kind,text],calc)=>{
      if(kind==="Polynom"){const r=polynomial(list(text,calc));return lines(r.map((_,i)=>"x"+(i+1)),r);}
      const data=rows(text,calc);
      if(data.length<2||data.length>4||data[0].length!==data.length+1)throw Error("Erwartet werden 2 bis 4 Zeilen mit je n Koeffizienten und rechter Seite.");
      const values=math.lusolve(data.map(row=>row.slice(0,-1)),data.map(row=>row.at(-1))).flat();
      return lines(["x","y","z","w"].slice(0,values.length),values);
    }},
    B:{name:"Ungleichungen",fields:[input("Polynomkoeffizienten","1;0;-4"),select("Vergleich mit null",[">",">=","<","<="])],run:([text,op],calc)=>inequality(list(text,calc),op)},
    C:{name:"Berechnung prüfen",fields:[input("Linke Seite","2^3"),select("Vergleich",["=","≠","<","≤",">","≥"]),input("Rechte Seite","8")],run:([a,op,b],calc)=>{
      const x=real(calc(a)),y=real(calc(b)),equal=Math.abs(x-y)<=8*Number.EPSILON*Math.max(1,Math.abs(x),Math.abs(y));
      return {"=":equal,"≠":!equal,"<":!equal&&x<y,"≤":equal||x<y,">":!equal&&x>y,"≥":equal||x>y}[op];
    }},
    D:{name:"Verhältnisse",fields:[input("Verhältnis · genau ein x einsetzen","2:3 = x:12")],run:([text],calc)=>{
      const pieces=text.split(/[:=]/).map(s=>s.trim());
      if(pieces.length!==4||pieces.filter(s=>s==="x").length!==1||!/^.+:.+=.+:.+$/.test(text))throw Error("Verwende a:b = c:d mit genau einem x.");
      const index=pieces.indexOf("x");
      const [a,b,c,d]=pieces.map(s=>s==="x"?null:real(calc(s)));
      const div=([d,c,b,a])[index];
      if(!div)throw Error("Das Verhältnis hat keine eindeutige Lösung.");
      const answer=([b*c,a*d,a*d,b*c])[index]/div;
      if((index===1||index===3)&&!answer||b===0||d===0)throw Error("Nenner dürfen nicht null sein.");
      return "x = "+toText(answer);
    }}
  };
})();
