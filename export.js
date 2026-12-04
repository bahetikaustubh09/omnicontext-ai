(function() {
  function esc(s) {
    if (!s) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  function fmt(raw) {
    if (!raw) return '';
    var parts = raw.split(/(```[\s\S]*?```)/g);
    return parts.map(function(p) {
      if (p.startsWith('```') && p.endsWith('```')) {
        var idx = p.indexOf('\n');
        var code = idx !== -1 ? p.substring(idx + 1, p.length - 3) : p.substring(3, p.length - 3);
        return '<pre><code>' + esc(code) + '</code></pre>';
      } else {
        return p.split(/\n\n+/).map(function(pg) {
          var t = pg.trim();
          if (!t) return '';
          return '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>';
        }).join('');
      }
    }).join('');
  }

  function render(payload) {
    var l = document.getElementById('loading');
    var c = document.getElementById('content');
    var b = document.getElementById('turn-badge');
    if (l) l.style.display = 'none';
    if (c) c.style.display = 'block';

    var turns = payload.turns || [];
    var title = payload.title || 'Chat Export';
    var platform = payload.platform || 'OmniContext AI';
    var model = payload.model || 'AI';
    var time = payload.exportTime || new Date().toLocaleString();

    document.title = title + ' - ' + platform;
    if (b) b.textContent = turns.length + ' Turns • ' + platform;

    var h = '<div class="header-box">';
    h += '<h1>' + esc(title) + '</h1>';
    h += '<div class="meta-row">';
    h += '<div><strong>Platform:</strong> ' + esc(platform) + '</div>';
    h += '<div><strong>Model:</strong> ' + esc(model) + '</div>';
    h += '<div><strong>Total Turns:</strong> ' + turns.length + '</div>';
    h += '<div><strong>Date:</strong> ' + esc(time) + '</div>';
    h += '</div></div>';

    turns.forEach(function(t, i) {
      var isUser = t.role === 'user';
      var cls = isUser ? 'turn-user' : 'turn-assistant';
      var label = isUser ? '👤 User' : ('🤖 ' + esc(t.model || model || 'Assistant'));
      h += '<div class="turn-box ' + cls + '">';
      h += '<div class="turn-head">' + '#' + (i + 1) + ' ' + label + '</div>';
      h += '<div class="turn-body">' + fmt(t.content) + '</div>';
      h += '</div>';
    });

    if (c) c.innerHTML = h;

    setTimeout(function() {
      try { window.print(); } catch(e) {}
    }, 450);
  }

  function init() {
    var btnPrint = document.getElementById('btn-print');
    var btnHtml = document.getElementById('btn-html');
    var btnClose = document.getElementById('btn-close');

    if (btnPrint) btnPrint.onclick = function() { window.print(); };
    if (btnClose) btnClose.onclick = function() { window.close(); };
    if (btnHtml) {
      btnHtml.onclick = function() {
        var full = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
        var blob = new Blob([full], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (document.title || 'chat-export').replace(/[\\/:*?"<>|]/g, '_') + '.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['omnicontext_export_payload'], function(res) {
        if (res && res.omnicontext_export_payload) {
          render(res.omnicontext_export_payload);
        } else {
          var l = document.getElementById('loading');
          if (l) l.innerHTML = '<h2>No conversation payload found.</h2><p>Please open OmniContext AI sidepanel and click Print/PDF again.</p>';
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();