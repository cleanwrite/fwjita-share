(() => {
  'use strict';
  let isSubmitting=false,adminAuthed=false;
  function escapeHtml(value){
    const d=document.createElement('div');
    d.textContent=value;
    return d.innerHTML;
  }
  function openModal(id){document.getElementById(id).showModal()}
  function closeModal(id){document.getElementById(id).close()}
  for(const modal of document.querySelectorAll('dialog.community')){
    modal.querySelector('.close-btn').onclick=()=>modal.close();
    modal.onclose=()=>{
      if(modal.id==='submitModal')closeSubmitModal();
      if(modal.id==='adminModal'){
        document.getElementById('adminPassword').value='';
        window._adminTabsData=[];
        closeAdminPanel();
      }
    };
  }
  document.getElementById('submitForm').onsubmit=e=>{e.preventDefault(); submitTab()};

  const API_BASE = location.hostname === 'fwjita.de5.net' ? '' : 'https://fwjita-share.ss20211111705.workers.dev';
  let request;

  function openSubmitModal() {
    request?.abort();
    const submissionRequest = request = new AbortController();
    const form = document.getElementById('submitForm');
    const status = document.getElementById('submitStatus');
    const email = document.getElementById('emailSubmission');
    form.hidden = email.hidden = true;
    status.textContent = '正在检查投稿服务…';
    const timeout = setTimeout(() => submissionRequest.abort(), 9000);
    var select = document.getElementById('submitCategory');
    select.innerHTML = '<option value="">加载中...</option>';
    fetch(API_BASE + '/api/categories', {signal: submissionRequest.signal})
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (request !== submissionRequest) return;
        if (!data.success || !Array.isArray(data.categories)) throw Error('分类暂不可用');
        const enabled = data.submissionsEnabled === true;
        form.hidden = !enabled;
        email.hidden = enabled;
        status.textContent = enabled ? '' : '在线投稿暂未开放，欢迎通过邮件投稿。';
        select.innerHTML = '<option value="">-- 选择分类 --</option>';
        if (data.success && data.categories) {
          // 排序：单曲放最后
          var cats = data.categories.sort(function (a, b) {
            if (a === '单曲') return 1;
            if (b === '单曲') return -1;
            return a.localeCompare(b);
          });
          cats.forEach(function (cat) {
            var opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            select.appendChild(opt);
          });
        }
        var newOpt = document.createElement('option');
        newOpt.value = '__new__';
        newOpt.textContent = '+ 新建分类';
        select.appendChild(newOpt);
      })
      .catch(function () {
        if (request !== submissionRequest) return;
        status.textContent = '暂时无法连接投稿服务，请稍后重试或通过邮件投稿。';
        email.hidden = false;
      }).finally(() => clearTimeout(timeout));

    openModal('submitModal', document.activeElement);
  }

  function handleFileSelect(e) {
    var tags = document.getElementById('fileTags');
    tags.innerHTML = '';
    var files = e.target.files;
    var totalSize = 0;

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      totalSize += file.size;
      var ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
      var type = 'unknown';
      if (['.gp', '.gp3', '.gp4', '.gp5', '.gp7', '.gp8', '.gpx'].includes(ext)) type = 'GPX';
      else if (ext === '.pdf') type = 'PDF';
      else if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'].includes(ext)) type = '图片';

      var tag = document.createElement('span');
      tag.className = 'file-tag ' + (type === 'unknown' ? 'unsupported' : type.toLowerCase());
      tag.textContent = file.name + ' (' + type + (file.size > 1024 * 1024 ? ' ' + (file.size / 1024 / 1024).toFixed(1) + 'MB' : '') + ')';
      tags.appendChild(tag);
    }

    if (files.length > 0) {
      var sizeTag = document.createElement('span');
      sizeTag.className = 'file-tag total';
      sizeTag.textContent = '总计: ' + (totalSize / 1024 / 1024).toFixed(1) + 'MB / 50MB';
      sizeTag.style.background = totalSize > 50 * 1024 * 1024 ? 'rgba(248,81,73,0.2)' : '';
      tags.appendChild(sizeTag);
    }
  }

  function closeSubmitModal() {
    request?.abort();
    request = null;
    closeModal('submitModal');
    document.getElementById('submitForm').reset();
    document.getElementById('fileTags').innerHTML = '';
    document.getElementById('submitResult').innerHTML = '';
    document.getElementById('newCategory').style.display = 'none';
    isSubmitting = false;
  }

  function submitTab() {
    if (document.getElementById('submitForm').hidden) return;
    if (isSubmitting) return;
    isSubmitting = true;

    var btn = document.querySelector('.submit-form-btn');
    var result = document.getElementById('submitResult');
    btn.disabled = true;
    btn.textContent = '提交中...';
    result.innerHTML = '<p class="result-loading">⏳ 上传中，请稍候...</p>';

    var category = document.getElementById('submitCategory').value === '__new__'
      ? document.getElementById('newCategory').value.trim()
      : document.getElementById('submitCategory').value;
    var songGroup = document.getElementById('submitSongGroup').value.trim();
    var contributor = document.getElementById('submitContributor').value.trim();
    var bilibili = document.getElementById('submitBilibili').value.trim();
    var password = document.getElementById('submitPassword').value;
    var files = document.getElementById('submitFiles').files;

    if (!category || !songGroup) {
      result.innerHTML = '<p class="result-error">请填写分类和歌曲名</p>';
      resetSubmitBtn(btn);
      return;
    }
    if (files.length === 0) {
      result.innerHTML = '<p class="result-error">请至少上传一个文件</p>';
      resetSubmitBtn(btn);
      return;
    }
    if (!password) {
      result.innerHTML = '<p class="result-error">请输入提交密码</p>';
      resetSubmitBtn(btn);
      return;
    }

    if ([...files].some(f=>f.size>10485760)||[...files].reduce((n,f)=>n+f.size,0)>52428800) {
      result.textContent='请将每个文件控制在 10 MB 以内，总计不超过 50 MB。';
      resetSubmitBtn(btn);
      return;
    }
    // 读取文件为 base64，用 JSON 提交（避免中文编码问题）
    var fileReaders = [];
    for (var i = 0; i < files.length; i++) {
      (function (file) {
        var reader = new FileReader();
        var promise = new Promise(function (resolve,reject) {
          reader.onerror=reject;
          reader.onload = function () {
            var base64 = reader.result.split(',')[1];
            resolve({ name: file.name, base64: base64 });
          };
          reader.readAsDataURL(file);
        });
        fileReaders.push(promise);
      })(files[i]);
    }

    Promise.all(fileReaders).then(function (fileDataArray) {
      var payload = {
        category: category,
        songGroup: songGroup,
        contributor: contributor,
        bilibili: bilibili,
        password: password,
        files: fileDataArray
      };

      fetch(API_BASE + '/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.success) {
            result.innerHTML = '<p class="result-success">✅ ' + escapeHtml(data.message) + '</p>';
            btn.textContent = '提交成功！';
            setTimeout(function () { closeSubmitModal(); }, 2000);
          } else {
            result.innerHTML = '<p class="result-error">❌ ' + escapeHtml(data.error) + '</p>';
            resetSubmitBtn(btn);
          }
        })
        .catch(function () {
          result.innerHTML = '<p class="result-error">❌ 网络错误，请稍后重试</p>';
          resetSubmitBtn(btn);
        });
    }).catch(()=>{result.textContent="文件读取失败";resetSubmitBtn(btn)});
  }

  function resetSubmitBtn(btn) {
    isSubmitting = false;
    btn.disabled = false;
    btn.textContent = '提交';
  }

  // === 管理员面板 ===

  function openAdminPanel() {
    document.getElementById('adminContent').style.display = 'none';
    document.getElementById('adminPassword').value = '';
    document.querySelector('.admin-auth').style.display = 'flex';
    document.getElementById('adminTabContent').innerHTML = '';
    // 重置 Tab 高亮
    document.querySelectorAll('.admin-tab').forEach(function (t) { t.classList.remove('active'); });
    var firstTab = document.querySelector('.admin-tab[data-tab="tabs"]');
    if (firstTab) firstTab.classList.add('active');
    adminAuthed = false;
    openModal('adminModal', document.activeElement);
  }

  function closeAdminPanel() {
    closeModal('adminModal');
    document.getElementById('adminContent').style.display = 'none';
    document.querySelector('.admin-auth').style.display = 'flex';
    adminAuthed = false;
  }

  function loginAdmin() {
    var pwd = document.getElementById('adminPassword').value;
    if (!pwd) return;

    fetch(API_BASE + '/api/tabs-data', { headers: { Authorization: 'Bearer ' + pwd } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.success) {
          adminAuthed = true;
          document.getElementById('adminContent').style.display = 'block';
          document.querySelector('.admin-auth').style.display = 'none';
          window._adminTabsData = data.data;
          showAdminTabList();
        } else {
          alert('密码错误');
        }
      })
      .catch(function (err) { alert('登录失败: ' + (err.message || '网络错误')); });
  }

  function showAdminTabList() {
    var container = document.getElementById('adminTabContent');
    var tabs = window._adminTabsData || [];
    if (tabs.length === 0) {
      container.innerHTML = '<p class="empty-state">暂无谱子</p>';
      return;
    }
    container.innerHTML = '<div class="admin-actions"><span>' + tabs.length + ' 首谱子</span>' +
      '<button onclick="refreshAdminData()" class="admin-refresh-btn">刷新</button></div>' +
      tabs.map(function (t) {
        var GPX_FORMATS = ['gp', 'gp3', 'gp4', 'gp5', 'gp7', 'gp8', 'gpx'];
        var formatBadges = (t.formats || []).map(function (f) {
          return '<span class="admin-tag">' + f + '</span>';
        }).join('');
        return '<div class="admin-tab-item">' +
          '<div class="admin-tab-info">' +
            '<strong>' + escapeHtml(t.title) + '</strong>' +
            '<span class="admin-tag">' + escapeHtml(t.category) + '</span>' +
            formatBadges +
            '<span class="admin-contrib">' + escapeHtml((t.contributor && t.contributor.name) || '') + '</span>' +
          '</div>' +
          '<button onclick="deleteTab(' + t.id + ')" class="admin-delete-btn">删除</button>' +
        '</div>';
      }).join('');
  }

  function showAdminLogs() {
    var container = document.getElementById('adminTabContent');
    container.innerHTML = '<p class="loading-text">加载中...</p>';
    fetch(API_BASE + '/api/admin/logs', { headers: { Authorization: 'Bearer ' + document.getElementById('adminPassword').value } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data.success || !data.logs || !data.logs.length) {
          container.innerHTML = '<p class="empty-state">暂无日志</p>';
          return;
        }
        container.innerHTML = '<div class="admin-actions"><span>' + data.logs.length + ' 条日志</span>' +
          '<button onclick="clearAdminLogs()" class="admin-clear-btn">清空</button></div>' +
          data.logs.map(function (log) {
            return '<div class="admin-log-item">' +
              '<span class="log-action ' + (log.action || '') + '">' + (log.action === 'submit' ? '新增' : '删除') + '</span>' +
              '<span class="log-title">' + escapeHtml(log.title || '') + '</span>' +
              '<span class="log-meta">' + escapeHtml(log.category || '') + ' · ' + escapeHtml(log.contributor || '') + '</span>' +
              '<span class="log-time">' + (log.time ? log.time.replace('T', ' ').slice(0, 16) : '') + '</span>' +
            '</div>';
          }).join('');
      })
      .catch(function () { container.innerHTML = '<p class="error-text">加载失败</p>'; });
  }

  function switchAdminTab(tab, btnEl) {
    document.querySelectorAll('.admin-tab').forEach(function (t) { t.classList.remove('active'); });
    var targetBtn = btnEl || document.querySelector('.admin-tab[data-tab="' + tab + '"]');
    if (targetBtn) targetBtn.classList.add('active');
    if (tab === 'tabs') showAdminTabList();
    else if (tab === 'logs') showAdminLogs();
  }

  function clearAdminLogs() {
    if (!confirm('确定要清空所有日志吗？此操作不可恢复。')) return;
    var pwd = document.getElementById('adminPassword').value;
    fetch(API_BASE + '/api/admin/logs/clear', { method: 'POST', headers: { Authorization: 'Bearer ' + pwd } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.success) {
          showAdminLogs();
        } else {
          alert('清空失败: ' + data.error);
        }
      })
      .catch(function () { alert('清空失败'); });
  }

  function deleteTab(id) {
    if (!confirm('确定要删除这首谱子吗？此操作不可恢复。')) return;
    var pwd = document.getElementById('adminPassword').value;
    fetch(API_BASE + '/api/tabs/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + pwd } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.success) {
          if(data.pending?.length)alert(data.message);
          window._adminTabsData = window._adminTabsData.filter(function (t) { return t.id !== id; });
          showAdminTabList();
        } else {
          alert('删除失败: ' + data.error);
        }
      })
      .catch(function () { alert('删除失败'); });
  }

  function refreshAdminData() {
    var pwd = document.getElementById('adminPassword').value;
    fetch(API_BASE + '/api/tabs-data', { headers: { Authorization: 'Bearer ' + pwd } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.success) {
          window._adminTabsData = data.data;
          showAdminTabList();
        }
      });
  }

  // === 致谢墙 ===

  function showCredits() {
    var modal = document.getElementById('credits-modal');
    var list = document.getElementById('credits-list');

    var contributors = Object.create(null);
    tabsData.forEach(function (tab) {
      if (tab.contributor) {
        var key = tab.contributor.bilibili || tab.contributor.name || tab.contributor.uid;
        if (!contributors[key]) {
          contributors[key] = { name: tab.contributor.name || tab.contributor.uid || '匿名', bilibili: tab.contributor.bilibili || tab.contributor.url, count: 1 };
        } else {
          contributors[key].count++;
        }
      }
    });

    var keys = Object.keys(contributors);
    if (keys.length === 0) {
      list.innerHTML = '<li class="credits-empty">还没有贡献者，等你来当第一个！</li>';
    } else {
      list.innerHTML = keys.map(function (key) {
        var c = contributors[key];
        var link = /^https:\/\/space\.bilibili\.com\/\d+\/?$/.test(c.bilibili) ? '<a href="' + c.bilibili + '" target="_blank" rel="noopener">' + escapeHtml(c.name) + '</a>' : escapeHtml(c.name);
        return '<li><span class="credits-name">' + link + '</span><span class="credits-count">贡献 ' + c.count + ' 首</span></li>';
      }).join('');
    }

    openModal('credits-modal', document.activeElement);
  }

  function closeCredits() {
    closeModal('credits-modal');
  }


    // 头部按钮
    document.getElementById('openSubmitBtn').addEventListener('click', openSubmitModal);
    document.getElementById('openAdminBtn').addEventListener('click', openAdminPanel);
    document.getElementById('credits-btn').addEventListener('click', showCredits);

    // 提交表单
    document.getElementById('submitWish').addEventListener('click', submitTab);
    document.getElementById('submitFiles').addEventListener('change', handleFileSelect);
    document.getElementById('submitCategory').addEventListener('change', function () {
      document.getElementById('newCategory').style.display = this.value === '__new__' ? 'block' : 'none';
    });

    // 管理员登录
    document.getElementById('adminLoginBtn').addEventListener('click', loginAdmin);
    document.getElementById('adminPassword').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') loginAdmin();
    });

    // 管理员 Tab 切换
    document.querySelectorAll('.admin-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchAdminTab(btn.dataset.tab, btn);
      });
    });
  
 Object.assign(window,{deleteTab,refreshAdminData,clearAdminLogs});
})();
