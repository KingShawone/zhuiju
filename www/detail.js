// ---------- detail ----------
function parseGroups(vod){
  var froms = String(vod.vod_play_from || '').split('$$$').filter(function(s){ return s; });
  var urls = String(vod.vod_play_url || '').split('$$$');
  if(!froms.length) froms = ['默认'];
  var groups = [];
  froms.forEach(function(name, gi){
    var raw = urls[gi] || '';
    var eps = raw.split('#').filter(function(s){ return s; }).map(function(ep, idx){
      var p = ep.indexOf('$');
      if(p >= 0) return { name: ep.slice(0, p) || ('第' + (idx + 1) + '集'), url: ep.slice(p + 1) };
      return { name: '第' + (idx + 1) + '集', url: ep };
    }).filter(function(ep){ return ep.url; });
    groups.push({ name: name, eps: eps });
  });
  return groups.filter(function(g){ return g.eps.length; });
}
function openDetail(site, vodId, siteName){
  returnTab = $('view-player').style.display === '' ? returnTab : (currentTab() || 'home');
  if(!getServer()){ showTab('settings'); return; }
  showView('detail');
  $('view-detail').innerHTML = '<button class="backbtn" onclick="backFromDetail()">‹ 返回</button><p class="hint">正在加载详情…</p>';
  spider(site, 'detail', { id: vodId }).then(function(j){
    var vod = (j && j.list && j.list[0]) || null;
    if(!vod){ $('view-detail').innerHTML = '<button class="backbtn" onclick="backFromDetail()">‹ 返回</button>' + errHtml('这个源没返回详情，换个源试试。', 'backFromDetail()'); return; }
    detailCache = { site: site, siteName: siteName || siteNameOf(site), vod: vod };
    detailGroups = parseGroups(vod);
    curGroup = 0;
    renderDetail();
  }).catch(function(e){
    $('view-detail').innerHTML = '<button class="backbtn" onclick="backFromDetail()">‹ 返回</button>' +
      errHtml('加载详情失败：' + e.message, 'openDetail(\'' + escQ(site) + '\', \'' + escQ(String(vodId)) + '\', \'' + escQ(siteName || '') + '\')');
  });
}
function currentTab(){
  if($('tabHome').className === 'on') return 'home';
  if($('tabSearch').className === 'on') return 'search';
  if($('tabFollow').className === 'on') return 'follow';
  return 'home';
}
function backFromDetail(){ showTab(returnTab); }
function isFollowing(site, vodId){
  return loadFollow().some(function(f){ return f.site === site && String(f.vod_id) === String(vodId); });
}
function renderDetail(){
  var vod = detailCache.vod;
  var site = detailCache.site;
  var following = isFollowing(site, vod.vod_id);
  var watchedIdx = -1;
  var f = loadFollow().find(function(x){ return x.site === site && String(x.vod_id) === String(vod.vod_id); });
  if(f) watchedIdx = f.watchedIdx;
  var html = '<button class="backbtn" onclick="backFromDetail()">‹ 返回</button>' +
    '<div class="dtop">' +
    (vod.vod_pic ? '<img src="' + esc(vod.vod_pic) + '" onerror="this.style.visibility=\'hidden\'" alt="">' : '') +
    '<div><h2>' + esc(vod.vod_name || '未知') + '</h2>' +
    '<p>' + (vod.vod_year ? '年份 <b>' + esc(vod.vod_year) + '</b><br>' : '') +
    (vod.vod_area ? '地区 <b>' + esc(vod.vod_area) + '</b><br>' : '') +
    (vod.vod_remarks ? '状态 <b>' + esc(vod.vod_remarks) + '</b><br>' : '') +
    (vod.vod_actor ? '主演 <b>' + esc(vod.vod_actor) + '</b><br>' : '') +
    (vod.vod_director ? '导演 <b>' + esc(vod.vod_director) + '</b>' : '') + '</p></div></div>' +
    (vod.vod_content ? '<div class="dcontent">' + esc(vod.vod_content) + '</div>' : '') +
    '<button class="followbtn' + (following ? ' off' : '') + '" onclick="toggleFollow()">' + (following ? '✓ 已在追剧（点此取消）' : '＋ 追剧') + '</button>';
  if(!detailGroups.length){
    html += '<p class="hint">这个源没有可播的剧集，换个源试试。</p>';
  } else {
    html += '<div class="gtabs">' + detailGroups.map(function(g, i){
      return '<button class="' + (i === curGroup ? 'on' : '') + '" onclick="onGroupTab(' + i + ')">' + esc(g.name) + '</button>';
    }).join('') + '</div><div class="eps">' +
    detailGroups[curGroup].eps.map(function(ep, i){
      var cls = '';
      if(i === watchedIdx) cls = 'watched';
      return '<button class="' + cls + '" onclick="openPlayer(' + curGroup + ',' + i + ')">' + esc(ep.name) + '</button>';
    }).join('') + '</div>';
  }
  $('view-detail').innerHTML = html;
}
function onGroupTab(i){ curGroup = i; renderDetail(); }
function toggleFollow(){
  var vod = detailCache.vod;
  var site = detailCache.site;
  var list = loadFollow();
  var idx = list.findIndex(function(f){ return f.site === site && String(f.vod_id) === String(vod.vod_id); });
  if(idx >= 0){
    list.splice(idx, 1);
    saveFollow(list);
    renderDetail();
    return;
  }
  var total = detailGroups.length ? detailGroups[0].eps.length : 0;
  list.unshift({
    site: site, siteName: detailCache.siteName, vod_id: String(vod.vod_id),
    vod_name: vod.vod_name, vod_pic: vod.vod_pic || '',
    addedAt: Date.now(), totalEps: total, watchedIdx: -1, hasNew: false, lastChecked: 0
  });
  saveFollow(list);
  renderDetail();
}

// ---------- player ----------
function openPlayer(groupIdx, epIdx){
  var g = detailGroups[groupIdx];
  var ep = g.eps[epIdx];
  var vod = detailCache.vod;
  playerCtx = {
    site: detailCache.site, siteName: detailCache.siteName,
    vodId: String(vod.vod_id), vodName: vod.vod_name, pic: vod.vod_pic || '',
    flag: g.name, groupIdx: groupIdx, epIdx: epIdx, epName: ep.name, epUrl: ep.url
  };
  showView('player');
  $('view-player').innerHTML =
    '<button class="backbtn" onclick="backFromPlayer()">‹ 返回详情</button>' +
    '<video id="vid" controls autoplay playsinline webkit-playsinline></video>' +
    '<div class="pmeta"><b>' + esc(vod.vod_name) + '</b> · ' + esc(g.name) + ' · ' + esc(ep.name) + '</div>' +
    '<div id="playMsg"><p class="hint">正在解析播放地址…</p></div>' +
    '<div style="margin-top:12px"><button class="mini" id="nextBtn" style="display:none" onclick="playNext()">下一集 ›</button></div>' +
    '<div class="secttl">选集</div><div class="eps">' +
    g.eps.map(function(e2, i){
      return '<button class="' + (i === epIdx ? 'cur' : '') + '" onclick="openPlayer(' + groupIdx + ',' + i + ')">' + esc(e2.name) + '</button>';
    }).join('') + '</div>';
  var v = $('vid');
  v.addEventListener('error', function(){
    $('playMsg').innerHTML = errHtml('视频播不出来，可能是这个源的地址在手机上打不开。换一集、换个线路，或者回详情页换个源试试。', 'openPlayer(' + groupIdx + ',' + epIdx + ')');
  });
  v.addEventListener('timeupdate', function(){
    if(!playerCtx) return;
    var now = Date.now();
    if(now - progTimer < 5000) return;
    progTimer = now;
    saveProgress(v);
  });
  v.addEventListener('loadedmetadata', function(){
    var key = progKey();
    var p = loadProg()[key];
    if(p && p.t > 10 && v.duration && p.t < v.duration - 20){
      v.currentTime = p.t;
      $('playMsg').innerHTML = '<p class="hint">已从 ' + fmtTime(p.t) + ' 继续播放</p>';
    }
  });
  v.addEventListener('ended', function(){ playNext(true); });
  spider(playerCtx.site, 'play', { flag: playerCtx.flag, id: playerCtx.epUrl }).then(function(j){
    if(!j || !j.url){ throw new Error('源没有返回播放地址'); }
    if(j.parse === 1){
      $('playMsg').innerHTML = errHtml('这个源需要解析才能播，App 里播不了。换个线路或换个源试试。', 'openPlayer(' + groupIdx + ',' + epIdx + ')');
      return;
    }
    var url = j.url;
    if(url.charAt(0) === '/') url = getServer() + url;
    v.src = url;
    v.play().catch(function(){});
    $('playMsg').innerHTML = '';
    markWatched();
  }).catch(function(e){
    $('playMsg').innerHTML = errHtml('解析播放地址失败：' + e.message, 'openPlayer(' + groupIdx + ',' + epIdx + ')');
  });
  updateNextBtn();
}
function updateNextBtn(){
  if(!playerCtx) return;
  var g = detailGroups[playerCtx.groupIdx];
  var hasNext = g && playerCtx.epIdx + 1 < g.eps.length;
  var b = $('nextBtn');
  if(b) b.style.display = hasNext ? '' : 'none';
}
function playNext(auto){
  if(!playerCtx) return;
  var g = detailGroups[playerCtx.groupIdx];
  if(!g || playerCtx.epIdx + 1 >= g.eps.length){ if(!auto) alert('已经是最后一集了'); return; }
  openPlayer(playerCtx.groupIdx, playerCtx.epIdx + 1);
}
function backFromPlayer(){
  var v = $('vid');
  if(v){ try { v.pause(); } catch(e){} saveProgress(v); }
  renderDetail();
  showView('detail');
}
function progKey(){
  return playerCtx.site + '|' + playerCtx.vodId + '|' + playerCtx.flag + '|' + playerCtx.epIdx;
}
function saveProgress(v){
  if(!playerCtx || !v || !v.currentTime) return;
  var map = loadProg();
  map[progKey()] = {
    site: playerCtx.site, siteName: playerCtx.siteName, vodId: playerCtx.vodId,
    vodName: playerCtx.vodName, pic: playerCtx.pic, flag: playerCtx.flag,
    groupIdx: playerCtx.groupIdx, epIdx: playerCtx.epIdx, epName: playerCtx.epName,
    t: Math.floor(v.currentTime), dur: Math.floor(v.duration || 0), updatedAt: Date.now()
  };
  saveProg(map);
}
function markWatched(){
  if(!playerCtx || playerCtx.groupIdx !== 0) return;
  var list = loadFollow();
  var f = list.find(function(x){ return x.site === playerCtx.site && String(x.vod_id) === String(playerCtx.vodId); });
  if(f){
    if(playerCtx.epIdx > f.watchedIdx) f.watchedIdx = playerCtx.epIdx;
    f.hasNew = f.totalEps > f.watchedIdx + 1;
    saveFollow(list);
  }
}
function fmtTime(s){
  s = Math.floor(s || 0);
  var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (h ? h + ':' : '') + (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
}

