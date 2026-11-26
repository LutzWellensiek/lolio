/* global math */
"use strict";
globalThis.Folio = (() => {
  const m = globalThis.math;
  const factors = { DEG: Math.PI / 180, RAD: 1, GRA: Math.PI / 200 };
  const toText = n => {
    if (m.isFraction(n)) return n.toFraction();
    if (m.isComplex(n)) {
      const re = Math.abs(n.re) < 1e-13 ? 0 : n.re;
      const im = Math.abs(n.im) < 1e-13 ? 0 : n.im;
      if (!im) return toText(re);
      const term = Math.abs(im) === 1 ? "i" : toText(Math.abs(im)) + "i";
      return re ? `${toText(re)} ${im < 0 ? "−" : "+"} ${term}` : (im < 0 ? "−" : "") + term;
    }
    if (m.isMatrix(n)) return toText(n.valueOf());
    if (Array.isArray(n)) return "[" + n.map(toText).join("; ") + "]";
    if (typeof n === "boolean") return n ? "Richtig" : "Falsch";
    if (!Number.isFinite(n)) throw Error("Mathematischer Fehler");
    return m.format(n, {precision: 12, lowerExp: -9, upperExp: 12}).replace(".", ",").replace(/e\+?(-?\d+)$/, " × 10^$1");
  };

  const allowed = new Set("sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh sqrt cbrt nthRoot log10 log ln exp abs floor trunc round ceil sign factorial combinations permutations gcd lcm mod re im conj arg det inv transpose dot cross norm mean median std variance sum min max der integ sigma prod rand randInt dms nInt pol rec rem".split(" "));
  function normalize(source) {
    const expr = source.trim().replace(/π/g,"pi").replace(/[−–]/g,"-").replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/√\s*\(/g,"sqrt(").replace(/²/g,"^2").replace(/³/g,"^3").replace(/(?<=\d),(?=\d)/g,".").replace(/;/g,",").replace(/(\d)\.(?![0-9])/g,"$1.0");
    return groupPercentOperands(expr);
  }
  // Convert a postfix percentage without changing the surrounding arithmetic.
  function groupPercentOperands(expr) {
    let pos = 0;
    while ((pos = expr.indexOf("%", pos)) !== -1) {
      if (/^\s*[.\d]/.test(expr.slice(pos + 1))) throw Error("Nach % fehlt ein Rechenzeichen.");
      const end = expr.slice(0, pos).trimEnd().length;
      const before = expr.slice(0, end);
      let start = end;
      if (before.endsWith(")")) {
        let depth = 1;
        start = end - 1;
        while (start > 0 && depth) {
          const ch = before[--start];
          if (ch === ")") depth++;
          if (ch === "(") depth--;
        }
        if (depth) throw Error("Ungültiger Prozentausdruck.");
        const fn = before.slice(0, start).match(/\b([a-z][a-z0-9_]*)\s*$/i);
        if (fn && allowed.has(fn[1])) start = fn.index;
      } else {
        const atom = before.match(/(?:\b[a-z][a-z0-9_]*|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/i);
        if (!atom) throw Error("Ungültiger Prozentausdruck.");
        start = atom.index;
      }
      const percent = "(" + expr.slice(start, end) + "/100)";
      expr = expr.slice(0, start) + percent + expr.slice(pos + 1);
      pos = start + percent.length;
    }
    return expr;
  }
  function tree(source) {
    if (!source.trim() || source.length > 500) throw Error("Gib einen gültigen Ausdruck ein.");
    const node = m.parse(normalize(source));
    node.traverse(part => {
      if (part.isConstantNode && typeof part.value === "number") return;
      if (part.isArrayNode || part.isParenthesisNode) return;
      if (part.isSymbolNode && /^[a-z][a-z0-9_]*$/i.test(part.name)) return;
      if (part.isFunctionNode && allowed.has(part.name)) return;
      if (part.isOperatorNode && ["+","-","*","/","^","!","==","!=","<","<=",">",">="].includes(part.op)) return;
      throw Error("Ausdruck oder Funktion wird nicht unterstützt.");
    });
    return node;
  }

  function calculate(source, options = {}) {
    const scale = factors[options.angle] ?? factors.DEG;
    const scope = new Map([["pi", Math.PI], ["e", Math.E], ["i", m.complex(0,1)], ...Object.entries(options.variables ?? {})]);
    function real(value) {
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (m.isComplex(value) && Math.abs(value.im) < 1e-12) return value.re;
      throw Error("Hier ist eine reelle Zahl erforderlich.");
    }
    function sample(compiled, x) {
      const local = new Map(scope);
      local.set("x", x);
      return real(compiled.evaluate(local));
    }
    for (const fn of ["sin","cos","tan"]) {
      scope.set(fn, x => {
        if (fn === "tan" && Math.abs(m.abs(m.cos(m.multiply(x, scale)))) < 1e-15) throw Error("Tangens ist hier undefiniert.");
        return m[fn](m.multiply(x,scale));
      });
    }
    for (const fn of ["asin","acos","atan"]) scope.set(fn, x => m.divide(m[fn](x),scale));
    scope.set("ln", m.log);
    scope.set("der", (expr, x) => {
      const h = Math.cbrt(Number.EPSILON)*Math.max(1,Math.abs(x));
      return Number(((sample(expr,x+h)-sample(expr,x-h))/(2*h)).toPrecision(10));
    });
    scope.set("integ", (expr,a,b) => {
      if (a === b) return 0;
      const n = 1024;
      const h = (b-a)/n;
      let sum = sample(expr,a)+sample(expr,b);
      for(let j=1;j<n;j++) sum += (j%2 ? 4 : 2)*sample(expr,a+j*h);
      return sum*h/3;
    });
    for (const [name,combine,start] of [["sigma",(a,b)=>a+b,0],["prod",(a,b)=>a*b,1]]) {
      scope.set(name,(expr,a,b) => {
        if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b<a || b-a>10000) throw Error("Ungültige Summengrenzen.");
        let value=start;
        for (let j=a;j<=b;j++) value=combine(value,sample(expr,j));
        return value;
      });
    }
    scope.set("rand",Math.random);
    scope.set("randInt",(a,b)=>{
      if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b<a || !Number.isSafeInteger(b-a+1)) throw Error("Ungültige Grenzen.");
      return Math.floor(Math.random()*(b-a+1))+a;
    });
    scope.set("dms",(d,min=0,s=0)=>(d<0?-1:1)*(Math.abs(d)+min/60+s/3600));
    scope.set("nInt",Math.trunc);
    scope.set("rem",(a,b)=>[Math.trunc(a/b),a%b]);
    scope.set("pol",(x,y)=>[Math.hypot(x,y),Math.atan2(y,x)/scale]);
    scope.set("rec",(r,a)=>[r*Math.cos(a*scale),r*Math.sin(a*scale)]);

    function compileCalculus(part) {
      if (part.isFunctionNode && ["der","integ","sigma","prod"].includes(part.name)) {
        const count=part.name==="der"?2:3;
        if (part.args.length!==count) throw Error("Fülle alle Felder der Vorlage aus.");
        return new m.FunctionNode(part.fn,[new m.ConstantNode(part.args[0].transform(compileCalculus).compile()),...part.args.slice(1)]);
      }
      return part;
    }
    const result = tree(source).transform(compileCalculus).compile().evaluate(scope);
    toText(result);
    return result;
  }

  function rational(source, previous) {
    function exact(node) {
      if (node.isParenthesisNode) return exact(node.content);
      if (node.isConstantNode && Number.isFinite(node.value)) return m.fraction(String(node.value));
      if (node.isSymbolNode && node.name==="Ans" && previous) return previous;
      if (!node.isOperatorNode) throw Error();
      const [a,b] = node.args.map(exact);
      if (node.fn==="unaryMinus") return a.neg();
      if (node.fn==="unaryPlus") return a;
      const operation = {add:"add",subtract:"sub",multiply:"mul",divide:"div",pow:"pow"}[node.fn];
      if (!operation || (operation==="pow" && (!Number.isInteger(+b) || Math.abs(+b)>50))) throw Error();
      return a[operation](b);
    }
    try { const value=exact(tree(source)); return value.toFraction().length<=30 ? value : null; }
    catch { return null; }
  }

  function solve(source, guess, options) {
    const [lhs,rhs="0",...rest]=source.split("=");
    if (rest.length) throw Error("Gib eine Gleichung mit einem Gleichheitszeichen ein.");
    const value = x=>calculate(`(${lhs})-(${rhs})`,{...options,variables:{...options.variables,x}});
    let x=guess;
    for(let j=0;j<80;j++) {
      const y=value(x);
      if (typeof y!=="number") throw Error("SOLVE benötigt reelle Werte.");
      if (Math.abs(y)<1e-11) return x;
      const h=Math.cbrt(Number.EPSILON)*Math.max(1,Math.abs(x));
      const slope=(value(x+h)-value(x-h))/(2*h);
      if (slope===0 || !Number.isFinite(slope)) break;
      x-=y/slope;
      if (!Number.isFinite(x)) break;
    }
    throw Error("Keine Lösung in der Nähe des Startwerts gefunden.");
  }

  function coefficients(values) {
    const c=values.slice();
    while(c[0]===0)c.shift();
    if(c.length<2||c.length>5)throw Error("Erwartet werden Koeffizienten für Grad 1 bis 4.");
    return c;
  }

  const horner=(c,x)=>c.reduce((y,k)=>y*x+k,0);
  function closeToRoot(c,x) {
    return Math.abs(horner(c,x))<=1e-12*horner(c.map(Math.abs),Math.abs(x));
  }

  function realRoots(c) {
    if(c.length===2)return [-c[1]/c[0]];
    const degree=c.length-1;
    const bound=1+Math.max(...c.slice(1).map(k=>Math.abs(k/c[0])));
    const critical=realRoots(c.slice(0,-1).map((k,i)=>k*(degree-i))).filter(x=>Math.abs(x)<bound);
    const endpoints=[-bound,...critical,bound];
    const roots=critical.filter(x=>closeToRoot(c,x));
    for(let i=0;i<endpoints.length-1;i++){
      let a=endpoints[i],b=endpoints[i+1];
      const sign=Math.sign(horner(c,a));
      if(closeToRoot(c,a)||closeToRoot(c,b)||sign===Math.sign(horner(c,b)))continue;
      for(let j=0;j<160;j++){
        const mid=a+(b-a)/2;
        if(mid===a||mid===b)break;
        const y=horner(c,mid);
        if(y===0){a=mid;b=mid;break;}
        if(Math.sign(y)===sign)a=mid;else b=mid;
      }
      roots.push(a+(b-a)/2);
    }
    return roots.sort((a,b)=>a-b);
  }

  function polynomial(values) {
    const c=coefficients(values);
    if(c.length<5) return m.polynomialRoot(...c.slice().reverse()).sort((a,b)=>m.re(a)-m.re(b));
    const roots=realRoots(c);
    if(roots.length) {
      const [root]=roots;
      const quotient=[c[0]];
      for(let i=1;i<c.length-1;i++)quotient.push(c[i]+root*quotient[i-1]);
      return [root,...polynomial(quotient)].sort((a,b)=>m.re(a)-m.re(b));
    }
    const normalized=c.map(x=>x/c[0]);
    const radius=1+Math.max(...normalized.slice(1).map(Math.abs));
    let guesses=Array.from({length:4},(_,i)=>m.complex({r:radius,phi:(i+.1)*Math.PI/2}));
    const evaluate=z=>normalized.reduce((a,b)=>m.add(m.multiply(a,z),b),0);
    for(let j=0;j<450;j++){
      guesses=guesses.map((z,i)=>m.subtract(z,m.divide(evaluate(z),guesses.reduce((a,w,k)=>k===i?a:m.multiply(a,m.subtract(z,w)),1))));
      if(guesses.every(z=>m.abs(evaluate(z))<=1e-12*Math.max(1,m.abs(z)**4)))break;
    }
    if(guesses.some(z=>!Number.isFinite(z.re)||!Number.isFinite(z.im)||m.abs(evaluate(z))>1e-7*Math.max(1,m.abs(z)**4)))throw Error("Nullstellen konnten nicht zuverlässig berechnet werden.");
    return guesses.sort((a,b)=>m.re(a)-m.re(b));
  }

  function inequality(values,op) {
    const c=coefficients(values);
    const roots=realRoots(c);
    const points=[-Infinity,...roots,Infinity];
    const intervals=[];
    const includesZero=op.includes("=");
    const test=op.startsWith(">") ? y=>y>0 : y=>y<0;
    for(let i=0;i<points.length-1;i++){
      const [a,b]=points.slice(i,i+2);
      const x=Number.isFinite(a)&&Number.isFinite(b)?a+(b-a)/2:Number.isFinite(a)?a+Math.max(1,Math.abs(a)+1):Number.isFinite(b)?b-Math.max(1,Math.abs(b)+1):0;
      if(!test(horner(c,x)))continue;
      const previous=intervals.at(-1);
      if(includesZero&&previous?.[1]===a)previous[1]=b;
      else intervals.push([a,b]);
    }
    if(includesZero)for(const root of roots)if(!intervals.some(([a,b])=>a<=root&&root<=b))intervals.push([root,root]);
    if(intervals.length===1&&intervals[0][0]===-Infinity&&intervals[0][1]===Infinity)return "ℝ";
    return intervals.sort((a,b)=>a[0]-b[0]).map(([a,b])=>{
      if(a===b)return "{"+toText(a)+"}";
      const lower=a===-Infinity?"−∞":toText(a);
      const upper=b===Infinity?"∞":toText(b);
      return (includesZero&&Number.isFinite(a)?"[":"]")+lower+"; "+upper+(includesZero&&Number.isFinite(b)?"]":"[");
    }).join(" ∪ ")||"∅";
  }

  function mathMarkup(source) {
    const make=(name,children)=>{
      const el=document.createElementNS("http://www.w3.org/1998/Math/MathML",name);
      el.append(...children);
      return el;
    };
    const leaf=(name,value)=>make(name,[String(value)]);
    const mo=value=>leaf("mo",value);
    function render(node) {
      if(node.isParenthesisNode) return make("mrow",[mo("("),render(node.content),mo(")")]);
      if(node.isConstantNode) return leaf("mn",String(node.value).replace(".",","));
      if(node.isSymbolNode) return leaf("mi",node.name==="pi"?"π":node.name);
      const args=(node.args??[]).map(render);
      if(node.isOperatorNode) {
        if(node.op==="/") return make("mfrac",args.map((arg,i)=>node.args[i].isParenthesisNode?render(node.args[i].content):arg));
        if(node.op==="^") return make("msup",args);
        if(node.op==="!") return make("mrow",[args[0],mo("!")]);
        if(args.length===1) return make("mrow",[mo(node.op),args[0]]);
        return make("mrow",[args[0],mo(node.implicit?"⁢":node.op==="*"?"×":node.op==="-"?"−":node.op),args[1]]);
      }
      if(node.name==="sqrt"&&args.length===1) return make("msqrt",args);
      if(node.name==="cbrt"&&args.length===1) return make("mroot",[args[0],leaf("mn",3)]);
      if(node.name==="nthRoot"&&args.length===2) return make("mroot",args);
      if(node.name==="integ"&&args.length===3) return make("mrow",[make("msubsup",[mo("∫"),args[1],args[2]]),args[0],leaf("mi","dx")]);
      if(["sigma","prod"].includes(node.name)&&args.length===3) return make("mrow",[make("msubsup",[mo(node.name==="sigma"?"∑":"∏"),make("mrow",[leaf("mi","x"),mo("="),args[1]]),args[2]]),args[0]]);
      const body=args.flatMap((arg,i)=>i?[mo(";"),arg]:[arg]);
      if(node.isArrayNode) return make("mrow",[mo("["),...body,mo("]")]);
      return make("mrow",[leaf("mi",node.name),mo("("),...body,mo(")")]);
    }
    return make("math",[render(tree(source))]);
  }

  function arrayMarkup(value) {
    const make=(name,...children)=>{
      const el=document.createElementNS("http://www.w3.org/1998/Math/MathML",name);
      el.append(...children);
      return el;
    };
    const rows=Array.isArray(value[0])?value:[value];
    const cells=rows.map(row=>make("mtr",...row.map(item=>{
      const output=make("mtd");
      const formatted=toText(item);
      output.append(make("mtext",formatted));
      return output;
    })));
    return make("math",make("mrow",make("mo","("),make("mtable",...cells),make("mo",")")));
  }

  return {calculate,rational,toText,solve,polynomial,inequality,mathMarkup,arrayMarkup};
})();
