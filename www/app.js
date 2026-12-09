
'use strict';
var TIMEOUT = 15000;
var LS_SERVER = 'zhuiju:server', LS_SITE = 'zhuiju:site', LS_FOLLOW = 'zhuiju:follow', LS_PROG = 'zhuiju:progress';
var PREF_SITES = ['zhuijudaren','guazi','hanxiaoquan','rebo','bobo','juzhi','pingguo','gulu'];
var sites = [];            // [{key,name,searchable,...}] from /website/api/sites
var curSite = null;        // metaKey, e.g. 'guazi'
var curSiteName = '';
var classes = [];          // [{type_id,type_name}]
var curTid = '', curPg = 1, curPageCount = 1, catLoading = false;
var returnTab = 'home';    // where Back from detail/player goes
var detailCache = null;    // current detail vod object
var detailGroups = [];     // parsed play groups
var curGroup = 0;
var playerCtx = null;      // {site,siteName,vodId,vodName,pic,flag,groupIdx,epIdx,epName}
var progTimer = 0;

function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function escQ(s){ return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
function metaKey(k){ return String(k).replace(/^nodejs_/, ''); }
function getServer(){ try { return (localStorage.getItem(LS_SERVER) || '').trim().replace(/\/+$/, ''); } catch(e){ return ''; } }
function setServer(v){ try { localStorage.setItem(LS_SERVER, v); } catch(e){} }
function getSite(){ try { return localStorage.getItem(LS_SITE) || ''; } catch(e){ return ''; } }
function setSite(v){ try { localStorage.setItem(LS_SITE, v); } catch(e){} }
function loadFollow(){ try { return JSON.parse(localStorage.getItem(LS_FOLLOW)) || []; } catch(e){ return []; } }
function saveFollow(list){ try { localStorage.setItem(LS_FOLLOW, JSON.stringify(list)); } catch(e){} updateBadge(); }
function loadProg(){ try { return JSON.parse(localStorage.getItem(LS_PROG)) || {}; } catch(e){ return {}; } }
function saveProg(map){ try { localStorage.setItem(LS_PROG, JSON.stringify(map)); } catch(e){} }

function updateBadge(){
  var n = loadFollow().filter(function(f){ return f.hasNew; }).length;
  var b = $('followBadge');
  b.style.display = n ? '' : 'none';
  b.textContent = n;
}

function errHtml(msg, retryFn){
  return '<div class="err">' + esc(msg) + '<br><button class="mini" onclick="' + retryFn + '">重试</button></div>';
}
function fetchJSON(url, body, timeoutMs){
  var ctrl = new AbortController();
  var t = setTimeout(function(){ ctrl.abort(); }, timeoutMs || TIMEOUT);
  var opts = { signal: ctrl.signal, headers: { 'Content-Type': 'application/json' } };
  if(body != null){ opts.method = 'POST'; opts.body = JSON.stringify(body); }
  return fetch(url, opts).then(function(r){
    clearTimeout(t);
    if(r.status === 404) { var e = new Error('404'); e.is404 = true; throw e; }
    if(!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).catch(function(e){
    clearTimeout(t);
    if(e.name === 'AbortError') throw new Error('连接超时（15秒），请检查服务是否在跑、手机和电脑是否同一 Wi-Fi');
    throw e;
  });
}
function spider(site, ep, body){
  return fetchJSON(getServer() + '/spider/' + site + '/' + ep, body == null ? {} : body);
}

// ---------- tabs / views ----------
var VIEWS = ['home','search','follow','settings','detail','player'];
function showTab(t){
  VIEWS.forEach(function(v){
    var el = $('view-' + v);
    if(el) el.style.display = (v === t) ? '' : 'none';
  });
  ['home','search','follow','settings'].forEach(function(v){
    var b = $('tab' + v.charAt(0).toUpperCase() + v.slice(1));
    if(b) b.className = (v === t) ? 'on' : '';
  });
  if(t === 'follow') renderFollow();
  window.scrollTo(0, 0);
}
function showView(v){
  VIEWS.forEach(function(x){
    var el = $('view-' + x);
    if(el) el.style.display = (x === v) ? '' : 'none';
  });
  window.scrollTo(0, 0);
}

// ---------- server / sites ----------
function setPill(ok, text){
  var p = $('srvPill');
  p.className = 'pill' + (ok === true ? ' ok' : ok === false ? ' bad' : '');
  p.textContent = text;
}
function loadSites(cb){
  var base = getServer();
  if(!base){ setPill(null, '未设置服务'); $('srvLine').textContent = '先在「设置」里填入电脑上的服务地址'; return; }
  setPill(null, '连接中…');
  fetchJSON(base + '/website/api/sites').then(function(j){
    var list = (j && j.data) || [];
    sites = list.filter(function(s){ return s.enable !== false; });
    if(!sites.length) throw new Error('服务返回的源列表为空');
    setPill(true, '已连接 · ' + sites.length + ' 个源');
    $('srvLine').textContent = base + ' · 共 ' + sites.length + ' 个源';
    fillSiteSel();
    if(cb) cb();
  }).catch(function(e){
    sites = [];
    setPill(false, '连接失败');
    $('srvLine').textContent = '服务连不上：' + e.message;
    $('catMsg').innerHTML = errHtml('连不上服务：' + e.message + '。请确认电脑上的服务在跑、手机和电脑同一 Wi-Fi、地址填对了。', 'loadSites()');
  });
}
function pickDefaultSite(){
  for(var i = 0; i < PREF_SITES.length; i++){
    var hit = sites.find(function(s){ return metaKey(s.key) === PREF_SITES[i] && s.searchable; });
    if(hit) return metaKey(hit.key);
  }
  var any = sites.find(function(s){ return s.searchable; }) || sites[0];
  return any ? metaKey(any.key) : '';
}
function fillSiteSel(){
  var sel = $('siteSel');
  sel.innerHTML = sites.map(function(s){
    return '<option value="' + esc(metaKey(s.key)) + '">' + esc(s.name) + '</option>';
  }).join('');
  var stored = getSite();
  var ok = stored && sites.some(function(s){ return metaKey(s.key) === stored; });
  curSite = ok ? stored : pickDefaultSite();
  curSiteName = siteNameOf(curSite);
  sel.value = curSite;
}
function siteNameOf(mk){
  var s = sites.find(function(x){ return metaKey(x.key) === mk; });
  return s ? s.name : mk;
}
function onSiteChange(){
  curSite = $('siteSel').value;
  curSiteName = siteNameOf(curSite);
  setSite(curSite);
  reloadHome();
}
function saveServer(){
  var v = $('srvInput').value.trim().replace(/\/+$/, '');
  if(!v){ $('srvStatus').innerHTML = '<p class="hint">先填服务地址，例如 http://192.168.1.5:9988</p>'; return; }
  if(!/^https?:\/\//i.test(v)) v = 'http://' + v;
  setServer(v);
  $('srvInput').value = v;
  $('srvStatus').innerHTML = '<p class="hint">正在测试连接…</p>';
  fetchJSON(v + '/website/api/sites').then(function(j){
    var n = (j && j.data) ? j.data.length : 0;
    $('srvStatus').innerHTML = '<p class="hint"><b>已连接，共 ' + n + ' 个源。</b>可以去首页看剧了。</p>';
    loadSites(function(){ reloadHome(); });
  }).catch(function(e){
    $('srvStatus').innerHTML = errHtml('连接失败：' + e.message, 'saveServer()');
    setPill(false, '连接失败');
  });
}
function clearAll(){
  if(!confirm('确定要清除追剧列表和全部播放记录吗？')) return;
  try { localStorage.removeItem(LS_FOLLOW); localStorage.removeItem(LS_PROG); } catch(e){}
  renderFollow();
  alert('已清除');
}

// ---------- home ----------
function reloadHome(){
  if(!getServer()){ showTab('settings'); return; }
  if(!sites.length){ loadSites(function(){ reloadHome(); }); return; }
  if(!curSite){ fillSiteSel(); }
  $('classTabs').innerHTML = '';
  $('homeVodWrap').innerHTML = '';
  $('catGrid').innerHTML = '';
  $('catMsg').innerHTML = '<p class="hint">正在加载分类…</p>';
  $('moreBtn').style.display = 'none';
  spider(curSite, 'home').then(function(j){
    classes = (j && j.class) || [];
    curTid = classes.length ? classes[0].type_id : '';
    renderClassTabs();
    if(classes.length){ loadCategory(curTid, 1, false); }
    else { $('catMsg').innerHTML = '<p class="hint">这个源没有分类列表，可以直接用搜索找剧。</p>'; }
    loadHomeVod();
  }).catch(function(e){
    if(e.is404){ $('catMsg').innerHTML = '<p class="hint">这个源没有分类接口，可以直接用搜索找剧。</p>'; }
    else { $('catMsg').innerHTML = errHtml('加载分类失败：' + e.message, 'reloadHome()'); }
  });
}
function renderClassTabs(){
  $('classTabs').innerHTML = classes.map(function(c, i){
    return '<button class="' + (c.type_id === curTid ? 'on' : '') + '" onclick="onClassTab(\'' + escQ(c.type_id) + '\')">' + esc(c.type_name) + '</button>';
  }).join('');
}
function onClassTab(tid){
  curTid = tid;
  renderClassTabs();
  loadCategory(tid, 1, false);
}
function loadHomeVod(){
  spider(curSite, 'homeVod').then(function(j){
    var list = (j && j.list) || [];
    if(!list.length) return;
    $('homeVodWrap').innerHTML = '<div class="secttl">推荐</div><div class="hscroll">' +
      list.map(function(v){ return gridCell(v); }).join('') + '</div>';
  }).catch(function(){ /* 源不支持推荐，静默跳过 */ });
}
function gridCell(v){
  var id = escQ(String(v.vod_id));
  var pic = v.vod_pic ? esc(v.vod_pic) : '';
  return '<div class="cell" onclick="openDetail(\'' + escQ(curSite) + '\', \'' + id + '\', \'' + escQ(curSiteName) + '\')">' +
    (pic ? '<img class="pic" loading="lazy" src="' + pic + '" onerror="this.style.visibility=\'hidden\'" alt="">' : '<div class="pic"></div>') +
    '<div class="nm">' + esc(v.vod_name || '未知') + '</div>' +
    (v.vod_remarks ? '<div class="rm">' + esc(v.vod_remarks) + '</div>' : '') + '</div>';
}
function loadCategory(tid, pg, append){
  if(catLoading) return;
  catLoading = true;
  if(!append){ $('catGrid').innerHTML = ''; $('catMsg').innerHTML = '<p class="hint">正在加载…</p>'; $('moreBtn').style.display = 'none'; }
  spider(curSite, 'category', { tid: tid, pg: pg, extend: {} }).then(function(j){
    catLoading = false;
    var list = (j && j.list) || [];
    curPg = j.page || pg;
    curPageCount = j.pagecount || 1;
    if(!append && !list.length){ $('catMsg').innerHTML = '<p class="hint">这个分类下没有内容，换个分类或换个源试试。</p>'; return; }
    $('catMsg').innerHTML = '';
    $('catGrid').innerHTML += list.map(function(v){ return gridCell(v); }).join('');
    $('moreBtn').style.display = (curPg < curPageCount) ? '' : 'none';
  }).catch(function(e){
    catLoading = false;
    if(e.is404){ $('catMsg').innerHTML = '<p class="hint">这个源没有分类接口，可以直接用搜索找剧。</p>'; }
    else { $('catMsg').innerHTML = errHtml('加载列表失败：' + e.message, 'loadCategory(\'' + escQ(tid) + '\',' + pg + ',' + !!append + ')'); }
  });
}
function loadMore(){ loadCategory(curTid, curPg + 1, true); }

// ---------- search ----------
function doSearch(){
  var q = $('q').value.trim();
  if(!q) return;
  if(!getServer()){ showTab('settings'); return; }
  if(!curSite){ $('searchMeta').innerHTML = '源还没加载好，稍等一下再搜。'; return; }
  $('searchGrid').innerHTML = '';
  $('searchMeta').innerHTML = '正在「' + esc(curSiteName) + '」里搜「' + esc(q) + '」…';
  spider(curSite, 'search', { wd: q }).then(function(j){
    var list = (j && j.list) || [];
    if(!list.length){ $('searchMeta').innerHTML = '在「' + esc(curSiteName) + '」没搜到「' + esc(q) + '」，换个关键词或换个源试试。'; return; }
    $('searchMeta').innerHTML = '在「' + esc(curSiteName) + '」搜到 ' + list.length + ' 条';
    $('searchGrid').innerHTML = list.map(function(v){ return gridCell(v); }).join('');
  }).catch(function(e){
    if(e.is404){ $('searchMeta').innerHTML = '这个源不支持搜索，换个源试试。'; }
    else { $('searchGrid').innerHTML = errHtml('搜索失败：' + e.message, 'doSearch()'); $('searchMeta').innerHTML = ''; }
  });
}

