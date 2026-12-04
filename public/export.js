document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('export-content');
  try {
    const data = await chrome.storage.local.get('omnicontext_export_payload');
    const payload = data ? data.omnicontext_export_payload : null;

    if (!payload || !payload.turns || payload.turns.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:60px 20px;color:#64748b;"><h2>No conversation data found</h2><p style="margin-top:10px;">Please open the OmniContext sidepanel on your chat tab and click 🖨️ Print / PDF again.</p></div>';
      return;
    }

    const rawTitle = payload.title || 'Conversation_Export';
    const safeTitle = rawTitle.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
    document.title = safeTitle + '_Report';

    let html = '<header class="report-header">';
    html += '<h1 class="report-title">' + escapeHtml(payload.title || 'AI Conversation Report') + '</h1>';
    html += '<div class="report-meta">';
    html += '<span><strong>Platform:</strong> ' + escapeHtml(payload.platform || 'AI Platform') + '</span>';
    html += '<span><strong>Export Date:</strong> ' + new Date(payload.timestamp || Date.now()).toLocaleString() + '</span>';
    html += '<span><strong>Turns:</strong> ' + payload.turns.length + '</span>';
    html += '<span><strong>Total Words:</strong> ' + (payload.wordCount || 0).toLocaleString() + '</span>';
    html += '</div></header><main class="report-turns">';

    payload.turns.forEach((turn, idx) => {
      const isUser = turn.role === 'user';
      const roleClass = isUser ? 'turn-user' : 'turn-assistant';
      const roleIcon = isUser ? '👤' : '🤖';
      const roleName = isUser ? 'User' : (turn.model || 'Assistant');

      html += '<article class="turn-card ' + roleClass + '">';
      html += '<div class="turn-header">';
      html += '<span class="turn-badge">' + roleIcon + ' #' + (idx + 1) + ' ' + escapeHtml(roleName) + '</span>';
      if (turn.timestamp) {
        html += '<span class="turn-time">' + new Date(turn.timestamp).toLocaleTimeString() + '</span>';
      }
      html += '</div>';
      html += '<div class="turn-body">' + formatContent(turn.content) + '</div>';
      html += '</article>';
    });

    html += '</main><footer class="report-footer"><p>Exported securely via <strong>OmniContext AI Pro</strong> • 100% Client-Side & Private</p></footer>';
    container.innerHTML = html;

    const btnPdf = document.getElementById('btn-save-pdf');
    if (btnPdf) btnPdf.addEventListener('click', () => window.print());

    const btnClose = document.getElementById('btn-close');
    if (btnClose) btnClose.addEventListener('click', () => window.close());

    setTimeout(() => {
      window.print();
    }, 450);

  } catch (err) {
    container.innerHTML = '<div style="color:red;padding:40px;">Error rendering report: ' + escapeHtml(err.message) + '</div>';
  }
});

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatContent(text) {
  if (!text) return '';
  let out = escapeHtml(text);
  out = out.replace(/\x60\x60\x60([a-zA-Z0-9_-]*)\n([\s\S]*?)\x60\x60\x60/g, '<pre><code>$2</code></pre>');
  out = out.replace(/\x60([^\x60\n]+)\x60/g, '<code>$1</code>');
  out = out.replace(/\n/g, '<br>');
  return out;
}