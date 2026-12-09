// ---------- follow ----------
function renderFollow(){
  updateBadge();
  var map = loadProg();
  var cont = Object.keys(map).map(function(k){ return map[k]; })
    .filter(function(p){ return p.t > 30; })
    .sort(function(a, b){ return b.updatedAt - a.updatedAt; })
    .slice(0, 5);
  var html = '';
  if(cont.length){
    html += '<div class="secttl">继续看</div>';
    cont.forEach(function(p){
      var pct = p.dur ? Math.min(100, Math.round(p.t / p.dur * 100)) : 0;
      html += '<div class="card"><div class="frow">' +
        (p.pic ? '<img src="' + esc(p.pic) + '" onerror="this.style.visibility=\'hidden\'" alt="">' : '') +
        '<div class="inf"><h3>' + esc(p.vodName) + '</h3>' +
        '<p>' + esc(p.flag) + ' · ' + esc(p.epName) + '<br>已看到 ' + fmtTime(p.t) + (p.dur ? ' / ' + fmtTime(p.dur) : '') + '</p>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="acts"><button class="mini blue" onclick="resumeProg(\'' + escQ(p.site + '|' + p.vodId + '|' + p.flag + '|' + p.epIdx) + '\')">继续播放</button></div>' +
        '</div></div></div>';
    });
  }
  $('continueWrap').innerHTML = html;
  var list = loadFollow();
  if(!list.length){
    $('followList').innerHTML = '<p class="hint">还没追任何剧。去首页或搜索找到想看的剧，点进详情页按「＋ 追剧」就能加进来，这里会帮你盯更新。</p>';
    return;
  }
  $('followList').innerHTML = '<div class="secttl">在追的剧（' + list.length + '）</div>' + list.map(function(f, i){
    var watched = f.watchedIdx >= 0 ? '已看到第 ' + (f.watchedIdx + 1) + ' 集' : '还没开始看';
    var upd = f.totalEps ? '更新至 ' + f.totalEps + ' 集' : '集数未知';
    return '<div class="card"><div class="frow">' +
      (f.vod_pic ? '<img src="' + esc(f.vod_pic) + '" onerror="this.style.visibility=\'hidden\'" alt="">' : '') +
      '<div class="inf"><h3>' + esc(f.vod_name) + (f.hasNew ? '<span class="newtag">有更新</span>' : '') + '</h3>' +
      '<p>' + esc(f.siteName || f.site) + '<br><b>' + upd + '</b> · ' + watched + '<br>' +
      (f.lastChecked ? '上次检查：' + new Date(f.lastChecked).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '还没检查过更新') + '</p>' +
      '<div class="acts">' +
      '<button class="mini blue" onclick="openDetail(\'' + escQ(f.site) + '\', \'' + escQ(String(f.vod_id)) + '\', \'' + escQ(f.siteName || '') + '\')">去看</button>' +
      '<button class="mini" onclick="checkOneUpdate(' + i + ', this)">检查更新</button>' +
      '<button class="mini red" onclick="unfollow(' + i + ')">取消追剧</button>' +
      '</div></div></div></div>';
  }).join('');
}
function resumeProg(key){
  var p = loadProg()[key];
  if(!p) return;
  openDetail(p.site, p.vodId, p.siteName);
  var tries = 0;
  var iv = setInterval(function(){
    tries++;
    if(detailCache && detailCache.vod && String(detailCache.vod.vod_id) === String(p.vodId)){
      clearInterval(iv);
      var gi = p.groupIdx;
      if(detailGroups[gi] && detailGroups[gi].eps[p.epIdx]) openPlayer(gi, p.epIdx);
      else if(detailGroups.length && detailGroups[0].eps.length) openPlayer(0, Math.min(p.epIdx, detailGroups[0].eps.length - 1));
    } else if(tries > 10){ clearInterval(iv); }
  }, 500);
}
function unfollow(i){
  var list = loadFollow();
  list.splice(i, 1);
  saveFollow(list);
  renderFollow();
}
function checkOneUpdate(i, btn){
  var list = loadFollow();
  var f = list[i];
  if(!f) return;
  if(btn){ btn.disabled = true; btn.textContent = '检查中…'; }
  spider(f.site, 'detail', { id: f.vod_id }).then(function(j){
    var vod = (j && j.list && j.list[0]) || null;
    if(!vod) throw new Error('源没返回详情');
    var groups = parseGroups(vod);
    var total = groups.length ? groups[0].eps.length : 0;
    f.totalEps = total;
    f.lastChecked = Date.now();
    f.hasNew = total > f.watchedIdx + 1;
    saveFollow(list);
    renderFollow();
  }).catch(function(e){
    if(btn){ btn.disabled = false; btn.textContent = '检查更新'; }
    alert('检查失败：' + e.message);
  });
}
function checkAllUpdates(){
  var list = loadFollow();
  if(!list.length){ $('checkAllMsg').textContent = '列表是空的'; return; }
  var btn = $('checkAllBtn');
  btn.disabled = true;
  var i = 0, updated = 0;
  $('checkAllMsg').textContent = '正在检查 1/' + list.length + '…';
  (function next(){
    if(i >= list.length){
      btn.disabled = false;
      $('checkAllMsg').textContent = '检查完成' + (updated ? '，' + updated + ' 部有更新' : '，暂无更新');
      renderFollow();
      return;
    }
    var f = list[i];
    $('checkAllMsg').textContent = '正在检查 ' + (i + 1) + '/' + list.length + '：' + f.vod_name;
    spider(f.site, 'detail', { id: f.vod_id }).then(function(j){
      var vod = (j && j.list && j.list[0]) || null;
      if(vod){
        var groups = parseGroups(vod);
        var total = groups.length ? groups[0].eps.length : 0;
        if(total > (f.totalEps || 0) && total > f.watchedIdx + 1) updated++;
        f.totalEps = total;
        f.lastChecked = Date.now();
        f.hasNew = total > f.watchedIdx + 1;
      }
      i++;
      saveFollow(list);
      next();
    }).catch(function(){ i++; next(); });
  })();
}

// ---------- init ----------
(function init(){
  var srv = getServer();
  if(srv) $('srvInput').value = srv;
  updateBadge();
  if(!srv){ showTab('settings'); return; }
  loadSites(function(){ reloadHome(); });
})();
