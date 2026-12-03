from __future__ import annotations


def render_admin_html() -> str:
    return r"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SmartHome Admin Console</title>
  <style>
    :root {
      --primary: #0BB5AD;
      --primary-dark: #08948D;
      --primary-light: #E6F8F7;
      --navy: #0F2230;
      --slate: #475569;
      --muted: #64748B;
      --bg: #F1F6F8;
      --surface: #FFFFFF;
      --border: #E2ECEE;
      --danger: #EF4444;
      --danger-bg: #FEE2E2;
      --amber: #D97706;
      --amber-bg: #FEF3C7;
      --green: #16A34A;
      --green-bg: #DCFCE7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--navy);
      -webkit-font-smoothing: antialiased;
    }
    .topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .topbar-inner {
      max-width: 1320px;
      margin: 0 auto;
      padding: 12px 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 11px;
    }
    .brand-logo {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      background: linear-gradient(135deg, #0BB5AD, #0F2230);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 15px;
      letter-spacing: -0.5px;
    }
    .brand-title { font-size: 17px; font-weight: 800; letter-spacing: -0.3px; }
    .brand-sub { font-size: 12px; color: var(--muted); font-weight: 500; }
    .nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .nav a {
      text-decoration: none;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 14px;
      border-radius: 10px;
      color: var(--navy);
      background: #F8FBFC;
      border: 1px solid var(--border);
      transition: all 0.15s ease;
    }
    .nav a:hover { border-color: var(--primary); color: var(--primary-dark); }
    .nav a.active {
      background: var(--primary);
      color: #fff;
      border-color: var(--primary);
    }

    .container {
      max-width: 1320px;
      margin: 0 auto;
      padding: 22px 24px 48px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    /* KPI Strip */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
    @media (max-width: 960px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 540px) { .kpi-grid { grid-template-columns: 1fr; } }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 18px;
      box-shadow: 0 4px 14px rgba(15, 34, 48, 0.04);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .kpi-label { font-size: 12px; font-weight: 600; color: var(--muted); }
    .kpi-val { font-size: 24px; font-weight: 800; margin-top: 4px; letter-spacing: -0.5px; }
    .kpi-icon {
      width: 42px;
      height: 42px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 800;
      flex-shrink: 0;
    }

    /* Main Workspace Split */
    .workspace {
      display: grid;
      grid-template-columns: 360px minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 1080px) { .workspace { grid-template-columns: 1fr; } }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 20px;
      box-shadow: 0 6px 20px rgba(15, 34, 48, 0.04);
    }
    .card-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }
    .card-title { font-size: 16px; font-weight: 800; margin: 0; }
    .card-desc { font-size: 12.5px; color: var(--muted); margin: 3px 0 0; }

    /* Form Controls */
    .form-grid { display: grid; gap: 12px; }
    .form-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field label {
      display: block;
      font-size: 12px;
      font-weight: 700;
      color: var(--slate);
      margin-bottom: 5px;
    }
    .field input[type="text"],
    .field input[type="password"] {
      width: 100%;
      height: 40px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #F8FBFC;
      padding: 0 12px;
      font-size: 13.5px;
      color: var(--navy);
      outline: none;
      transition: border-color 0.15s;
    }
    .field input:focus { border-color: var(--primary); background: #fff; }
    .mode-box {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 11px 12px;
      border-radius: 12px;
      background: var(--primary-light);
      border: 1px solid #BEECE9;
      cursor: pointer;
    }
    .mode-box input { margin-top: 2px; accent-color: var(--primary); width: 16px; height: 16px; }
    .mode-title { font-size: 13px; font-weight: 700; color: var(--navy); }
    .mode-sub { font-size: 11.5px; color: var(--slate); margin-top: 2px; line-height: 1.4; }

    .btn-primary {
      height: 42px;
      border: none;
      border-radius: 11px;
      background: var(--primary);
      color: #fff;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      width: 100%;
      transition: background 0.15s;
    }
    .btn-primary:hover { background: var(--primary-dark); }

    /* Toolbar + Table */
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .search-input {
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #F8FBFC;
      padding: 0 12px;
      font-size: 13px;
      min-width: 200px;
      outline: none;
    }
    .search-input:focus { border-color: var(--primary); background: #fff; }

    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 720px; }
    th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: var(--muted);
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    td {
      padding: 12px;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
      vertical-align: middle;
    }
    tr.user-row { cursor: pointer; transition: background 0.12s; }
    tr.user-row:hover { background: #F8FCFC; }
    tr.user-row.selected { background: #E9FAFA; }

    .avatar-cell { display: flex; align-items: center; gap: 10px; }
    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--primary-light);
      color: var(--primary-dark);
      font-weight: 800;
      font-size: 13px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 99px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .pill-clean { background: var(--primary-light); color: var(--primary-dark); }
    .pill-demo { background: var(--amber-bg); color: var(--amber); }
    .pill-online { background: var(--green-bg); color: var(--green); }
    .pill-wait { background: #F1F5F9; color: var(--slate); }

    .token-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #F8FAFC;
      border: 1px solid var(--border);
      padding: 4px 6px 4px 10px;
      border-radius: 9px;
    }
    .token-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--navy);
      white-space: nowrap;
    }

    .btn-xs {
      height: 28px;
      padding: 0 9px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: #fff;
      color: var(--navy);
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-xs:hover { border-color: var(--primary); color: var(--primary-dark); }
    .btn-xs.danger { color: var(--danger); background: var(--danger-bg); border-color: transparent; }
    .btn-xs.danger:hover { filter: brightness(0.96); }

    .actions-row { display: flex; align-items: center; gap: 6px; }

    /* Snippet Preview Box */
    .snippet-box {
      margin-top: 16px;
      background: #0F172A;
      color: #E2E8F0;
      border-radius: 14px;
      padding: 16px;
    }
    .snippet-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
    }
    .snippet-title { font-size: 12.5px; font-weight: 700; color: #94A3B8; }
    pre {
      margin: 0;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.55;
      color: #E2E8F0;
    }
    .toast {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 700;
      display: none;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <div class="brand-logo">SH</div>
        <div>
          <div class="brand-title">SmartHome Admin Console</div>
          <div class="brand-sub">Quản lý Tài khoản • Cấp Token Phần cứng ESP8266/STM32</div>
        </div>
      </div>
      <nav class="nav">
        <a class="active" href="/admin">Quản lý User</a>
        <a href="/docs" target="_blank">Swagger API (/docs)</a>
        <a href="/redoc" target="_blank">ReDoc (/redoc)</a>
        <a href="/hardware-guide" target="_blank">Tài liệu Hardware</a>
      </nav>
    </div>
  </header>

  <main class="container">
    <!-- KPI Summary -->
    <section class="kpi-grid">
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Tổng số tài khoản</div>
          <div class="kpi-val" id="kpiTotal">-</div>
        </div>
        <div class="kpi-icon" style="background:#E6F8F7;color:#08948D;">U</div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Tài khoản sạch (0 Mockup)</div>
          <div class="kpi-val" id="kpiClean">-</div>
        </div>
        <div class="kpi-icon" style="background:#E0F2FE;color:#0284C7;">✓</div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Phần cứng đã kết nối</div>
          <div class="kpi-val" id="kpiHw">-</div>
        </div>
        <div class="kpi-icon" style="background:#DCFCE7;color:#16A34A;">IoT</div>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Tổng thiết bị thực</div>
          <div class="kpi-val" id="kpiDevices">-</div>
        </div>
        <div class="kpi-icon" style="background:#FEF3C7;color:#D97706;">D</div>
      </div>
    </section>

    <!-- Main Split -->
    <section class="workspace">
      <!-- Left: Create Account Card -->
      <div class="card">
        <div class="card-header" style="margin-bottom:12px;">
          <div>
            <h2 class="card-title">Tạo tài khoản mới</h2>
            <p class="card-desc">Cấp riêng tài khoản &amp; Device Token cho app/mạch mới</p>
          </div>
        </div>
        <form id="createForm" class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label>Tên đăng nhập</label>
              <input id="username" type="text" placeholder="vd: user2" />
            </div>
            <div class="field">
              <label>Mã PIN cửa</label>
              <input id="doorPin" type="text" value="123456" pattern="\d{4,6}" />
            </div>
          </div>

          <div class="field">
            <label>Email đăng nhập *</label>
            <input id="email" type="text" required placeholder="vd: user2@smarthome.vn" />
          </div>

          <div class="field">
            <label>Mật khẩu * (tối thiểu 6 ký tự)</label>
            <input id="password" type="password" required minlength="6" placeholder="••••••" />
          </div>

          <div class="form-row-2">
            <div class="field">
              <label>Tên hiển thị</label>
              <input id="name" type="text" placeholder="Nhà tầng 2" />
            </div>
            <div class="field">
              <label>SĐT nhận SMS</label>
              <input id="phone" type="text" placeholder="+84901234567" />
            </div>
          </div>

          <label class="mode-box">
            <input id="cleanMode" type="checkbox" checked />
            <div>
              <div class="mode-title">Clean Mode (Không Mockup Data)</div>
              <div class="mode-sub">Khởi tạo 0 thiết bị, cảm biến 0, tắt simulator — chỉ nhận dữ liệu phần cứng thật.</div>
            </div>
          </label>

          <button class="btn-primary" type="submit">+ Tạo tài khoản &amp; Sinh Token</button>
          <div id="formToast" class="toast"></div>
        </form>
      </div>

      <!-- Right: Users Table & Hardware Preview -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Danh sách Tài khoản &amp; Trạng thái Phần cứng</h2>
            <p class="card-desc">Nhấn vào 1 dòng để xem lệnh mẫu đẩy dữ liệu phần cứng cho tài khoản đó</p>
          </div>
          <div class="toolbar">
            <input id="searchBox" class="search-input" type="text" placeholder="Tìm username, email..." oninput="renderUsers()" />
            <button class="btn-xs" style="height:36px;padding:0 14px;" onclick="loadUsers()">Làm mới</button>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Chế độ</th>
                <th>Device Token</th>
                <th>Cảm biến / HW</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody id="usersBody">
              <tr><td colspan="5">Đang tải...</td></tr>
            </tbody>
          </table>
        </div>

        <div class="snippet-box">
          <div class="snippet-top">
            <span class="snippet-title" id="snippetTitle">Lệnh cURL test đẩy dữ liệu cho: user1</span>
            <button class="btn-xs" style="background:#1E293B;color:#fff;border-color:#334155;" onclick="copyCurl()">Sao chép lệnh</button>
          </div>
          <pre id="curlPreview"></pre>
        </div>
      </div>
    </section>
  </main>

  <script>
    let allUsers = [];
    let selectedToken = 'sh_user1_hw_token';
    let selectedLabel = 'user1';

    function showToast(msg, ok) {
      const el = document.getElementById('formToast');
      el.textContent = msg;
      el.style.display = 'block';
      el.style.background = ok ? '#E6F8F7' : '#FEE2E2';
      el.style.color = ok ? '#08948D' : '#B91C1C';
    }

    function copyText(text) {
      navigator.clipboard.writeText(text).then(() => {
        showToast('Đã sao chép: ' + text, true);
      });
    }

    function updateSnippet(label, token) {
      selectedLabel = label;
      selectedToken = token || 'sh_user1_hw_token';
      document.getElementById('snippetTitle').textContent = 'Lệnh cURL đẩy telemetry thật vào: ' + selectedLabel;
      document.getElementById('curlPreview').textContent = [
        'curl -X POST "' + window.location.origin + '/api/iot/telemetry" \\',
        '  -H "Content-Type: application/json" \\',
        '  -H "x-device-token: ' + selectedToken + '" \\',
        '  -d \'{"temperature": 29.4, "humidity": 61.2, "gasLevel": 18, "smokeLevel": 15}\''
      ].join('\n');
      renderUsers();
    }

    function copyCurl() {
      copyText(document.getElementById('curlPreview').textContent);
    }

    function renderUsers() {
      const q = (document.getElementById('searchBox').value || '').trim().toLowerCase();
      const filtered = allUsers.filter(u =>
        !q ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.name || '').toLowerCase().includes(q)
      );

      const tbody = document.getElementById('usersBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748B;padding:24px;">Không tìm thấy tài khoản nào.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(u => {
        const label = u.username || u.email;
        const isSel = u.deviceToken === selectedToken;
        const initial = (label[0] || 'U').toUpperCase();
        return `
          <tr class="user-row ${isSel ? 'selected' : ''}" onclick="updateSnippet('${label}', '${u.deviceToken || ''}')">
            <td>
              <div class="avatar-cell">
                <div class="avatar">${initial}</div>
                <div>
                  <div style="font-weight:700;">${label}</div>
                  <div style="color:#64748B;font-size:12px;">${u.email}</div>
                </div>
              </div>
            </td>
            <td>
              <span class="pill ${u.dataMode === 'clean' ? 'pill-clean' : 'pill-demo'}">
                ${u.dataMode === 'clean' ? 'Clean (0 Mockup)' : 'Demo Simulator'}
              </span>
            </td>
            <td onclick="event.stopPropagation()">
              <div class="token-wrap">
                <span class="token-code">${u.deviceToken || '-'}</span>
                ${u.deviceToken ? `<button class="btn-xs" onclick="copyText('${u.deviceToken}')">Copy</button>` : ''}
              </div>
            </td>
            <td>
              <span class="pill ${u.hardwareSeen ? 'pill-online' : 'pill-wait'}">
                ${u.hardwareSeen ? '● Đã có HW' : 'Chờ phần cứng'}
              </span>
              <div style="color:#64748B;font-size:11.5px;margin-top:4px;">
                ${Number(u.lastTemperature || 0).toFixed(1)}°C • ${Number(u.lastHumidity || 0).toFixed(1)}% • ${u.deviceCount} thiết bị
              </div>
            </td>
            <td onclick="event.stopPropagation()">
              <div class="actions-row">
                <button class="btn-xs" onclick="rotateToken('${u.id}')">Đổi Token</button>
                ${u.id !== 'user-demo-1' ? `<button class="btn-xs danger" onclick="deleteUser('${u.id}', '${label}')">Xóa</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    async function loadUsers() {
      try {
        const res = await fetch('/api/admin/users');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        allUsers = data.users || [];

        document.getElementById('kpiTotal').textContent = allUsers.length;
        document.getElementById('kpiClean').textContent = allUsers.filter(u => u.dataMode === 'clean').length;
        document.getElementById('kpiHw').textContent = allUsers.filter(u => u.hardwareSeen).length;
        document.getElementById('kpiDevices').textContent = allUsers.reduce((s, u) => s + (u.deviceCount || 0), 0);

        const user1 = allUsers.find(u => u.username === 'user1') || allUsers[0];
        if (user1 && !allUsers.some(u => u.deviceToken === selectedToken)) {
          selectedLabel = user1.username || user1.email;
          selectedToken = user1.deviceToken || 'sh_user1_hw_token';
        }
        updateSnippet(selectedLabel, selectedToken);
      } catch (err) {
        document.getElementById('usersBody').innerHTML =
          '<tr><td colspan="5" style="color:#B91C1C;padding:18px;">Lỗi tải danh sách: ' + (err && err.message ? err.message : 'Unknown') + '</td></tr>';
      }
    }

    async function rotateToken(id) {
      const res = await fetch('/api/admin/users/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regenerateDeviceToken: true }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast('Đã cấp Device Token mới: ' + data.deviceToken, true);
        loadUsers();
      }
    }

    async function deleteUser(id, label) {
      if (!confirm('Xóa tài khoản ' + label + '?')) return;
      const res = await fetch('/api/admin/users/' + id, { method: 'DELETE' });
      if (res.ok) {
        showToast('Đã xóa tài khoản ' + label, true);
        loadUsers();
      } else {
        showToast('Không thể xóa tài khoản này.', false);
      }
    }

    document.getElementById('createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        username: document.getElementById('username').value.trim(),
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value,
        name: document.getElementById('name').value.trim(),
        phone: document.getElementById('phone').value.trim(),
        doorPin: document.getElementById('doorPin').value.trim() || '123456',
        cleanMode: document.getElementById('cleanMode').checked,
      };
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Tạo tài khoản thất bại', false);
        return;
      }
      const createdLabel = data.user.username || data.user.email;
      showToast('Tạo thành công ' + createdLabel + ' (Token: ' + data.deviceToken + ')', true);
      e.target.reset();
      document.getElementById('doorPin').value = '123456';
      document.getElementById('cleanMode').checked = true;
      selectedLabel = createdLabel;
      selectedToken = data.deviceToken;
      loadUsers();
    });

    loadUsers();
  </script>
</body>
</html>
"""


def render_hardware_guide_html(base_url: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hướng dẫn Kết nối Hardware với App SmartHome</title>
  <style>
    body {{
      margin: 0; font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F1F6F8; color: #0F2230; line-height: 1.65;
    }}
    header {{
      background: #fff; border-bottom: 1px solid #E2ECEE; padding: 12px 24px;
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
    }}
    .nav a {{
      text-decoration: none; font-size: 13px; font-weight: 600; padding: 7px 13px;
      border-radius: 9px; color: #0F2230; background: #F8FBFC; border: 1px solid #E2ECEE; margin-left: 6px;
    }}
    .nav a.active {{ background: #0BB5AD; color: #fff; border-color: #0BB5AD; }}
    .wrap {{ max-width: 940px; margin: 24px auto; padding: 0 18px 50px; }}
    .card {{
      background: #fff; border: 1px solid #E2ECEE; border-radius: 18px;
      padding: 24px; margin-bottom: 18px; box-shadow: 0 6px 18px rgba(15,34,48,0.04);
    }}
    h1 {{ margin: 8px 0 6px; color: #08948D; font-size: 22px; }}
    h2 {{ border-bottom: 1px solid #E2ECEE; padding-bottom: 6px; font-size: 17px; }}
    code {{ background: #F1F5F9; padding: 2px 6px; border-radius: 6px; font-size: 13px; }}
    pre {{
      background: #0F172A; color: #E2E8F0; padding: 14px; border-radius: 12px; overflow-x: auto; font-size: 12.5px;
    }}
    .badge {{
      display: inline-block; padding: 4px 10px; border-radius: 99px; background: #E6F8F7;
      color: #08948D; font-weight: 700; font-size: 12px;
    }}
  </style>
</head>
<body>
  <header>
    <strong>SmartHome Hardware Documentation</strong>
    <div class="nav">
      <a href="/admin">Quản lý User</a>
      <a href="/docs" target="_blank">Swagger API (/docs)</a>
      <a href="/redoc" target="_blank">ReDoc (/redoc)</a>
      <a class="active" href="/hardware-guide">Tài liệu Hardware</a>
    </div>
  </header>
  <div class="wrap">
    <div class="card">
      <span class="badge">STM32 / ESP8266 ↔ Render Backend ↔ Android App</span>
      <h1>Hướng dẫn Kết nối Phần cứng với App SmartHome</h1>
      <p>Server Production: <code>{base_url}</code></p>
    </div>

    <div class="card">
      <h2>1. Tài khoản sạch không Mockup (<code>user1</code>)</h2>
      <ul>
        <li>Tên đăng nhập trên App Android: <code>user1</code> (hoặc <code>user1@smarthome.vn</code>) • Mật khẩu: <code>123456</code></li>
        <li>Device Token phần cứng (<code>x-device-token</code>): <code>sh_user1_hw_token</code></li>
        <li>Khởi tạo sạch 100%: 0 thiết bị mẫu, thông số cảm biến ban đầu <code>0</code>, tắt hoàn toàn simulator — chỉ hiển thị dữ liệu từ phần cứng thật.</li>
      </ul>
    </div>

    <div class="card">
      <h2>2. Đẩy dữ liệu cảm biến từ ESP8266 / STM32 lên Server</h2>
      <p><code>POST {base_url}/api/iot/telemetry</code> • Header: <code>x-device-token: sh_user1_hw_token</code></p>
      <pre>{{
  "temperature": 29.4,
  "humidity": 61.2,
  "gasLevel": 18,
  "smokeLevel": 15,
  "flameDetected": false,
  "sensorFault": false,
  "warmupRemainingSec": 0
}}</pre>
      <p>Hoặc gửi chuỗi UART thô trực tiếp từ STM32:</p>
      <pre>{{"uartLine": "ENV:294,612,18,15"}}</pre>
    </div>

    <div class="card">
      <h2>3. Nhận lệnh điều khiển từ App Android &amp; Xác nhận (ACK)</h2>
      <pre>GET {base_url}/api/iot/commands
Header: x-device-token: sh_user1_hw_token</pre>
      <pre>POST {base_url}/api/iot/commands/ack
Header: x-device-token: sh_user1_hw_token
Body: {{"commandIds": ["cmd-1700000000"]}}</pre>
    </div>
  </div>
</body>
</html>
"""
