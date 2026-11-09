(function(){
  "use strict";

  /* ---------- 主题：跟随宿主主题，不再自己存 localStorage ----------
     模块只负责"我该用浅色还是深色版配色"，判断依据依次为：
     1) <html> 上的 data-theme / data-mode / data-bs-theme / data-color-mode / data-scheme
        （data-scheme 是 Hugo Stack 用的属性名）
     2) <html> 或 <body> class 里的 dark / light
     3) 系统 prefers-color-scheme
     主题切换（如右上角的日/夜按钮）会触发 MutationObserver 自动跟随。 */
  var ROOT = null;

  function themeMode(){
    var h = document.documentElement, b = document.body;
    var attr = (h.getAttribute("data-theme") || h.getAttribute("data-mode") ||
                h.getAttribute("data-bs-theme") || h.getAttribute("data-color-mode") ||
                h.getAttribute("data-scheme") || "").toLowerCase();
    if(attr.indexOf("dark") > -1) return "dark";
    if(attr.indexOf("light") > -1) return "light";
    var cls = " " + (h.className || "") + " " + (b ? b.className : "") + " ";
    if(/(^|\s)(dark|dark-mode|theme-dark|dark-theme|night|night-mode)(\s|$)/i.test(cls)) return "dark";
    if(/(^|\s)(light|light-mode|theme-light|day)(\s|$)/i.test(cls)) return "light";
    if(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
    return "light";
  }

  function applyMode(){
    if(!ROOT) return;
    var m = themeMode();
    if(ROOT.getAttribute("data-mode") === m) return;
    ROOT.setAttribute("data-mode", m);
    if(window.__retroRepaint) window.__retroRepaint();   // 行星配色要跟着换
  }

  function watchTheme(){
    applyMode();
    if(!window.MutationObserver) return;
    var mo = new MutationObserver(applyMode);
    mo.observe(document.documentElement, {
      attributes: true, attributeFilter: ["class", "data-theme", "data-mode", "data-bs-theme", "data-color-mode", "data-scheme"]
    });
    if(document.body){
      mo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
    if(window.matchMedia){
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var fn = function(){ applyMode(); };
      if(mq.addEventListener) mq.addEventListener("change", fn);
      else if(mq.addListener) mq.addListener(fn);
    }
  }

  /* 数据由页面注入的 data-retro-data 指向（Hugo page bundle 暴露的 JSON 地址） */
  function boot(RAW){

  /* ---------- 行星元信息 ---------- */
  var PLANETS = {
    Mercury:{cn:"水星", en:"Mercury", glyph:"☿", hue:"#b8c3ce", hue2:"#6d7a89", order:1},
    Venus:  {cn:"金星", en:"Venus",   glyph:"♀", hue:"#d8bc9c", hue2:"#a07a4f", order:2},
    Mars:   {cn:"火星", en:"Mars",    glyph:"♂", hue:"#c9866c", hue2:"#a55f42", order:3},
    Jupiter:{cn:"木星", en:"Jupiter", glyph:"♃", hue:"#c9a97b", hue2:"#8d6a36", order:4},
    Saturn: {cn:"土星", en:"Saturn",  glyph:"♄", hue:"#b2a68c", hue2:"#7d7150", order:5},
    Uranus: {cn:"天王星",en:"Uranus", glyph:"♅", hue:"#8db2ba", hue2:"#4a7c85", order:6},
    Neptune:{cn:"海王星",en:"Neptune",glyph:"♆", hue:"#8f9fc6", hue2:"#54679b", order:7},
    Pluto:  {cn:"冥王星",en:"Pluto",  glyph:"♇", hue:"#a894b2", hue2:"#6d5b80", order:8}
  };
  var KEYS = Object.keys(PLANETS);
  function isDark(){ return ROOT && ROOT.getAttribute("data-mode") === "dark"; }
  // 浅色主题用同色相的深色版，保证在米白底上的可读性
  function hue(k){ var P = PLANETS[k]; return isDark() ? P.hue : (P.hue2 || P.hue); }
  /* 星历数据的时间字面值就是 UTC（YYYYMMDDHHMMSS），全程不做时区换算。
     显示一律走 getUTC*，因此浏览器在哪个时区看到的都是同一组数字。 */
  var DAY = 86400000;

  /* ---------- 解析 ---------- */
  function parseTs(s){
    var y=+s.slice(0,4), mo=+s.slice(4,6)-1, d=+s.slice(6,8),
        h=+s.slice(8,10), mi=+s.slice(10,12), se=+s.slice(12,14);
    var t = Date.UTC(y,mo,d,h,mi,se);      // 字面值即 UTC 时间戳
    return { wall:t, t:t };                // wall 供格式化，t 供比较
  }
  var SEP = /-/;

  var events = [];
  KEYS.forEach(function(k){
    (RAW[k]||[]).forEach(function(str){
      var parts = str.split("-");
      var s = parseTs(parts[0]), e = parseTs(parts[1]);
      events.push({p:k, s:s, e:e, dur:e.t - s.t});
    });
  });
  events.sort(function(a,b){ return a.s.t - b.s.t; });

  var minYear = 9999, maxYear = 0;
  events.forEach(function(ev){
    minYear = Math.min(minYear, ev.s.wall ? new Date(ev.s.wall).getUTCFullYear() : 9999);
    maxYear = Math.max(maxYear, new Date(ev.e.wall).getUTCFullYear());
  });

  /* ---------- 格式化 ---------- */
  function p2(n){ return (n<10?"0":"") + n; }
  var MON = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  function fmtDate(wall, withTime){
    var d = new Date(wall);
    var s = d.getUTCFullYear() + "." + p2(d.getUTCMonth()+1) + "." + p2(d.getUTCDate());
    if(withTime) s += " " + p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes());
    return s;
  }
  function fmtDateCN(wall){
    var d = new Date(wall);
    return (d.getUTCMonth()+1) + "月" + d.getUTCDate() + "日";
  }
  // 倒计时 DOM 片段
  function cdHTML(ms){
    if(ms < 0) ms = 0;
    var total = Math.floor(ms/1000);
    var d = Math.floor(total/86400),
        h = Math.floor(total%86400/3600),
        m = Math.floor(total%3600/60),
        sec = total%60;
    var dd = d >= 100 ? String(d) : p2(d);
    return "<b>"+dd+"</b><i class=\"u\">天</i><b>"+p2(h)+"</b><i class=\"c\">:</i>" +
           "<b>"+p2(m)+"</b><i class=\"c\">:</i><b>"+p2(sec)+"</b>";
  }

  /* ---------- 状态 ---------- */
  var nowWall = function(){ return new Date(); };
  var state = {
    year: nowWall().getUTCFullYear(),
    timerNodes: []   // {el, type, ref}
  };

  /* ---------- 星盘 ---------- */
  function buildDial(){
    var cx=160, cy=160, R=150;
    var svg = '<svg viewBox="0 0 320 320" aria-hidden="true">';

    // 外圈 + 内虚圈
    svg += '<circle cx="160" cy="160" r="150" fill="none" stroke="var(--line)" stroke-width="1"/>';
    svg += '<circle cx="160" cy="160" r="106" fill="none" stroke="var(--line-2)" stroke-width="1" stroke-dasharray="1 5"/>';
    svg += '<circle cx="160" cy="160" r="62" fill="none" stroke="var(--line-2)" stroke-width="1"/>';

    // 刻度
    svg += '<g class="ticks">';
    for(var i=0;i<72;i++){
      var a = (i/72)*Math.PI*2, big = (i%6===0);
      var r1 = big ? 138 : 143.5, r2 = 149;
      var x1 = cx + Math.cos(a)*r1, y1 = cy + Math.sin(a)*r1;
      var x2 = cx + Math.cos(a)*r2, y2 = cy + Math.sin(a)*r2;
      svg += '<line x1="'+x1.toFixed(2)+'" y1="'+y1.toFixed(2)+'" x2="'+x2.toFixed(2)+'" y2="'+y2.toFixed(2)+
             '" stroke="var(--ink)" stroke-width="1" opacity="'+(big?.22:.10)+'"/>';
    }
    svg += '</g>';

    // 行星标记
    var n = KEYS.length;
    KEYS.forEach(function(k, idx){
      var P = PLANETS[k];
      var ang = -Math.PI/2 + (idx/n)*Math.PI*2;
      var r = 126;
      var x = cx + Math.cos(ang)*r, y = cy + Math.sin(ang)*r;
      svg += '<g data-planet="'+k+'">';
      svg += '<circle class="pn-halo" cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="15" fill="none" stroke="'+hue(k)+'" stroke-width="1" opacity="0"/>';
      svg += '<circle class="pn-dot" cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="2.2" fill="'+hue(k)+'" opacity=".28"/>';
      svg += '<text class="pn-glyph" x="'+x.toFixed(2)+'" y="'+y.toFixed(2)+'" text-anchor="middle" dominant-baseline="central" '+
             'font-size="20" fill="'+hue(k)+'" opacity=".35" font-family="serif">'+P.glyph+'</text>';
      svg += '</g>';
    });
    svg += '</svg>';
    document.getElementById("dial").insertAdjacentHTML("afterbegin", svg);
  }

  function paintDial(retro){
    KEYS.forEach(function(k){
      var g = document.querySelector('[data-planet="'+k+'"]');
      if(!g) return;
      var on = retro.indexOf(k) > -1;
      var c = hue(k);
      g.querySelector(".pn-glyph").setAttribute("fill", c);
      g.querySelector(".pn-glyph").setAttribute("opacity", on ? "1" : ".34");
      g.querySelector(".pn-dot").setAttribute("fill", c);
      g.querySelector(".pn-halo").setAttribute("stroke", c);
      g.querySelector(".pn-dot").setAttribute("opacity", on ? "1" : ".16");
      g.querySelector(".pn-halo").setAttribute("opacity", on ? ".32" : "0");
      g.querySelector(".pn-halo").setAttribute("stroke-dasharray", "2 3");
    });
  }

  function buildLegend(retro){
    var html = "";
    KEYS.forEach(function(k){
      var P = PLANETS[k];
      var on = retro.indexOf(k) > -1;
      html += '<span class="chip'+(on?" on":"")+'" style="--h:'+hue(k)+'" title="'+P.cn+' '+(on?"逆行中":"顺行")+'">'+
              '<span class="d"></span>'+P.cn + '</span>';
    });
    document.getElementById("legend").innerHTML = html;
  }

  /* ---------- 计算当前状态 ---------- */
  function snapshot(){
    var t = Date.now();
    var retro = [], next = [];
    // retro 按"结束时间"排序（先恢复顺行者在前）
    events.forEach(function(ev){
      if(ev.s.t <= t && t < ev.e.t) retro.push(ev);
      else if(ev.s.t > t) next.push(ev);
    });
    retro.sort(function(a,b){ return a.e.t - b.e.t; });
    next.sort(function(a,b){ return a.s.t - b.s.t; });
    return {retro:retro, next:next, t:t};
  }

  /* ---------- Hero ---------- */
  function renderHero(snap){
    var retroKeys = snap.retro.map(function(e){ return e.p; });
    var w = nowWall();
    document.getElementById("today").textContent =
      "此刻天象 · " + w.getUTCFullYear() + " 年 " + (w.getUTCMonth()+1) + " 月 " + w.getUTCDate() + " 日 · UTC";

    var h1 = document.getElementById("headline");
    if(snap.retro.length){
      h1.innerHTML = "<em>" + snap.retro.length + "</em> 颗行星正在逆行";
    }else{
      h1.innerHTML = "八颗行星，<em>皆</em>在顺行";
    }

    // 文案
    var lede = document.getElementById("lede");
    if(snap.retro.length){
      var names = snap.retro.map(function(e){ return PLANETS[e.p].cn; }).join("、");
      var soonest = snap.retro[0];
      var dayLeft = Math.max(0, Math.ceil((soonest.e.t - snap.t)/DAY));
      lede.innerHTML = "<b>" + names + "</b>在既定的轨道上减速、停滞、回望。" +
        "最先恢复顺行的是<b>" + PLANETS[soonest.p].cn + "</b>，还有 <b>" + dayLeft + "</b> 天。" +
        (snap.next.length ? "此后" + fmtDateCN(snap.next[0].s.wall) + "，" + PLANETS[snap.next[0].p].cn + "将加入这场回溯。" : "");
    }else{
      lede.innerHTML = "此刻八颗行星皆顺行，一切向前。下一场回溯将在 <b>" +
        fmtDateCN(snap.next[0].s.wall) + "</b>由<b>" + PLANETS[snap.next[0].p].cn + "</b>开启。";
    }

    // 数据概览
    document.getElementById("metas").innerHTML =
      '<span><i>8</i>行星</span>' +
      '<span><i>' + events.length.toLocaleString("en-US") + '</i>次逆行区间</span>' +
      '<span><i>' + minYear + "–" + maxYear + '</i>数据跨度</span>';

    document.getElementById("dialNum").textContent = snap.retro.length;
    document.getElementById("dialLabel").textContent = snap.retro.length ? "逆行中" : "皆顺行";
    buildLegend(retroKeys);
    paintDial(retroKeys);
  }

  /* ---------- 正在逆行卡片 ---------- */
  var NOTE = {
    em:"note",
    p:"行星并未真的后退。当地球与它的相对速度改变，黄道上便画出一个小小的环。"
  };

  function renderCards(snap){
    var box = document.getElementById("cards");
    state.timerNodes = state.timerNodes.filter(function(n){ return n.scope !== "now"; });

    if(!snap.retro.length){
      box.setAttribute("data-cols","1");
      box.innerHTML = '<div class="pcard" style="--h:var(--gold)"><div class="pcard__label">status</div>' +
        '<div class="timer sm" style="color:var(--ink-2)">此刻无行星逆行</div>' +
        '<div class="pbar"></div><div class="pcard__foot"><span>all direct</span><span>全部顺行</span></div></div>';
      return;
    }

    // 列数：让每个卡片足够舒展，同时避免末行只落一张
    var n = snap.retro.length;
    var cols = n <= 2 ? n : (n <= 6 ? 3 : 4);
    if(n === 4) cols = 4;
    box.setAttribute("data-cols", String(cols));

    var html = snap.retro.map(function(ev){
      var P = PLANETS[ev.p];
      var pct = Math.min(100, Math.max(0, (snap.t - ev.s.t)/(ev.e.t - ev.s.t)*100));
      var totalD = Math.round(ev.dur/DAY);
      return '<article class="pcard" style="--h:'+hue(ev.p)+'">' +
        '<div class="pcard__head">' +
          '<div class="pcard__id">' +
            '<span class="glyph">'+P.glyph+'</span>' +
            '<span class="pcard__name"><b>'+P.cn+'</b><span>'+P.en+'</span></span>' +
          '</div>' +
          '<span class="pill">逆行中</span>' +
        '</div>' +
        '<div class="pcard__label">距恢复顺行</div>' +
        '<div class="timer" data-cd="'+ev.e.t+'">'+cdHTML(ev.e.t - snap.t)+'</div>' +
        '<div class="pbar"><i style="width:'+pct.toFixed(2)+'%"></i><u style="left:'+pct.toFixed(2)+'%"></u></div>' +
        '<div class="pcard__foot">' +
          '<span>'+fmtDate(ev.s.wall)+' → '+fmtDate(ev.e.wall)+'</span>' +
          '<span>'+totalD+' 天</span>' +
        '</div>' +
      '</article>';
    }).join("");

    // 末行留白时，补一格说明文字
    if((n + 1) % cols === 0){
      html += '<div class="pnote"><em>'+NOTE.em+'</em><p>'+NOTE.p+'</p></div>';
    }
    box.innerHTML = html;

    box.querySelectorAll("[data-cd]").forEach(function(el){
      state.timerNodes.push({el:el, type:"to-end", ref:+el.dataset.cd, scope:"now"});
    });
  }

  /* ---------- 即将逆行 ---------- */
  function renderRows(snap){
    var box = document.getElementById("rows");
    state.timerNodes = state.timerNodes.filter(function(n){ return n.scope !== "next"; });
    var list = snap.next.slice(0, 8);

    if(!list.length){
      box.innerHTML = '<div class="row"><span class="row__glyph">·</span><span class="row__name"><b>数据范围内暂无后续逆行</b></span><span></span><span></span></div>';
      return;
    }
    box.innerHTML = list.map(function(ev){
      var P = PLANETS[ev.p];
      var totalD = Math.round(ev.dur/DAY);
      return '<div class="row" style="--h:'+hue(ev.p)+'" title="'+P.cn+' 逆行 '+fmtDate(ev.s.wall,true)+' → '+fmtDate(ev.e.wall,true)+'">' +
        '<span class="row__glyph">'+P.glyph+'</span>' +
        '<span class="row__name"><b>'+P.cn+'</b><span class="en">'+P.en+'</span><span class="dur">'+totalD+'d</span></span>' +
        '<span class="row__date">'+fmtDate(ev.s.wall,true)+'</span>' +
        '<span class="row__cd"><em>距开始</em><span class="timer sm" data-cd="'+ev.s.t+'">'+cdHTML(ev.s.t - snap.t)+'</span></span>' +
      '</div>';
    }).join("");

    box.querySelectorAll("[data-cd]").forEach(function(el){
      state.timerNodes.push({el:el, type:"to-start", ref:+el.dataset.cd, scope:"next"});
    });
  }

  /* ---------- 时间轴 ---------- */
  function renderTimeline(){
    var y = state.year;
    var yStart = Date.UTC(y,0,1), yEnd = Date.UTC(y+1,0,1);
    var span = yEnd - yStart;
    var pctOf = function(wall){ return (wall - yStart)/span*100; };

    // 月份刻度
    var months = document.getElementById("months");
    var mHTML = "";
    for(var m=0;m<12;m++){
      var p = pctOf(Date.UTC(y,m,1));
      mHTML += '<span style="left:'+p.toFixed(3)+'%">'+(m+1)+'月</span>';
    }
    months.innerHTML = mHTML;

    // 网格线
    var gridHTML = "";
    for(var m2=0;m2<12;m2++){
      var p2v = pctOf(Date.UTC(y,m2,1));
      gridHTML += '<i class="'+(m2%3===0?"q":"")+'" style="left:'+p2v.toFixed(3)+'%"></i>';
    }
    gridHTML += '<i class="q" style="left:calc(100% - 1px)"></i>';
    var nw = Date.now();
    if(nw >= yStart && nw < yEnd){
      gridHTML += '<div class="tl-now" style="left:'+pctOf(nw).toFixed(3)+'%"></div>';
    }
    document.getElementById("grid").innerHTML = gridHTML;

    // 车道
    var lanesHTML = "";
    var yearCount = 0;
    KEYS.forEach(function(k){
      var P = PLANETS[k];
      var bars = "";
      events.forEach(function(ev){
        if(ev.p !== k) return;
        if(ev.e.wall <= yStart || ev.s.wall >= yEnd) return;
        yearCount++;
        var a = Math.max(ev.s.wall, yStart), b = Math.min(ev.e.wall, yEnd);
        var l = pctOf(a), w = pctOf(b) - l;
        var live = (Date.now() >= ev.s.t && Date.now() < ev.e.t);
        var cls = "bar" + (live ? " live" : "") +
                  (ev.s.wall < yStart ? " clip-l" : "") +
                  (ev.e.wall > yEnd ? " clip-r" : "");
        bars += '<div class="'+cls+'" style="left:'+l.toFixed(3)+'%;width:'+Math.max(w,.28).toFixed(3)+'%" '+
                'title="'+P.cn+'  '+fmtDate(ev.s.wall,true)+'  →  '+fmtDate(ev.e.wall,true)+' UTC  （'+Math.round(ev.dur/DAY)+' 天）"></div>';
      });
      lanesHTML += '<div class="lane" style="--h:'+hue(k)+'">' +
        '<span class="lane__label"><i>'+P.glyph+'</i>'+P.cn+'</span>' +
        '<span class="track">'+bars+'</span></div>';
    });
    document.getElementById("lanes").innerHTML = lanesHTML;

    document.getElementById("yearLabel").textContent = y;
    document.getElementById("yearStat").textContent = "本年 " + yearCount + " 段逆行";
    document.getElementById("prevY").disabled = (y <= minYear);
    document.getElementById("nextY").disabled = (y >= maxYear);
    document.getElementById("rangeInfo").textContent = "数据范围 " + minYear + " – " + maxYear;
  }

  /* ---------- 时钟与倒计时 ---------- */
  function tick(){
    var t = Date.now();
    var w = new Date(t);
    var clockEl = document.getElementById("clock");
    if(clockEl) clockEl.textContent =
      w.getUTCFullYear() + "." + p2(w.getUTCMonth()+1) + "." + p2(w.getUTCDate()) + " " +
      p2(w.getUTCHours()) + ":" + p2(w.getUTCMinutes()) + ":" + p2(w.getUTCSeconds()) + " UTC";

    state.timerNodes.forEach(function(n){
      n.el.innerHTML = cdHTML(n.ref - t);
    });
  }

  /* ---------- 结构变化检测 ---------- */
  var lastSig = "";
  function signature(snap){
    return snap.retro.map(function(e){ return e.p + e.e.t; }).join("|") + "#" +
           snap.next.slice(0,8).map(function(e){ return e.p + e.s.t; }).join("|");
  }

  function refresh(force){
    var snap = snapshot();
    var sig = signature(snap);
    if(force || sig !== lastSig){
      lastSig = sig;
      renderHero(snap);
      renderCards(snap);
      renderRows(snap);
    }
    tick();
  }

  /* ---------- 事件绑定 ---------- */
  function bind(){
    document.getElementById("prevY").addEventListener("click", function(){
      if(state.year > minYear){ state.year--; renderTimeline(); }
    });
    document.getElementById("nextY").addEventListener("click", function(){
      if(state.year < maxYear){ state.year++; renderTimeline(); }
    });
    document.getElementById("toNow").addEventListener("click", function(){
      state.year = nowWall().getUTCFullYear();
      renderTimeline();
    });
    document.addEventListener("keydown", function(e){
      if(e.key === "ArrowLeft" && state.year > minYear){ state.year--; renderTimeline(); }
      if(e.key === "ArrowRight" && state.year < maxYear){ state.year++; renderTimeline(); }
    });

    // 主题切换由宿主主题负责；这里只暴露重绘入口给 applyMode 调用
    window.__retroRepaint = function(){ refresh(true); renderTimeline(); };

    document.addEventListener("visibilitychange", function(){
      if(!document.hidden) refresh(true);
    });
  }

  /* ---------- 启动 ---------- */
  buildDial();
  bind();
  refresh(true);
  renderTimeline();
  setInterval(tick, 1000);
  setInterval(function(){ refresh(false); }, 5000);     // 状态兜底刷新
  setInterval(function(){ renderTimeline(); }, 60000);  // 时间线缓慢更新

  // 入场
  window.requestAnimationFrame(function(){
    var hero = document.querySelector(".hero");
    if(hero) hero.classList.add("rise");
  });
  }

  /* ---------- 失败提示 ---------- */
  function fail(msg){
    var h1 = document.getElementById("headline");
    if(h1) h1.textContent = "星历暂时无法载入";
    var lede = document.getElementById("lede");
    if(lede) lede.textContent = msg || "请检查页面数据文件是否可访问，或稍后刷新。";
    if(ROOT) ROOT.setAttribute("data-state","error");
    document.documentElement.setAttribute("data-state","error");
  }

  /* ---------- 加载数据 ---------- */
  function load(){
    ROOT = document.getElementById("retro");
    watchTheme();
    var url = (ROOT && ROOT.getAttribute("data-retro-data")) ||
              (document.body && document.body.getAttribute("data-retro-data"));
    if(!url){ fail("页面缺少 data-retro-data 属性，请检查模板是否正确输出。"); return; }
    fetch(url, { credentials: "same-origin" })
      .then(function(res){
        if(!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function(json){
        if(ROOT) ROOT.setAttribute("data-state","ready");
        document.documentElement.setAttribute("data-state","ready");
        boot(json);
      })
      .catch(function(err){
        if(window.console) console.error("[retrograde] 数据加载失败:", err);
        fail("无法读取 " + url + "（" + err.message + "）。");
      });
  }

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", load);
  }else{
    load();
  }
})();