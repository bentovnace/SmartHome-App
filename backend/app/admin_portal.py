from __future__ import annotations


def render_admin_html() -> str:
    return """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SmartHome Backend — Quản lý Tài khoản & Phần cứng</title>
  <style>
    :root {
      --primary: #0BB5AD;
      --primary-dark: #099891;
      --primary-light: #E7F8F7;
      --navy: #142B3B;
      --bg: #F4F8FA;
      --surface: #FFFFFF;
      --border: #E2ECEE;
      --muted: #64748B;
      --danger: #EF4444;
      --danger-bg: #FEE2E2;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--navy);
    }
    header {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 14px 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 18px; }
    .brand-badge {
      width: 34px; height: 34px; border-radius: 10px; background: var(--primary);
      color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 900;
    }
    .nav { display: flex; flex-wrap: wrap; gap: 8px; }
    .nav a {
      text-decoration: none; font-size: 13px; font-weight: 700; padding: 8px 14px;
      border-radius: 10px; color: var(--navy); background: var(--bg); border: 1px solid var(--border);
    }
    .nav a.active { background: var(--primary); color: #fff; border-color: var(--primary); }
    main { max-width: 1120px; margin: 24px auto; padding: 0 18px 40px; display: grid; gap: 20px; }
    .grid { display: grid; grid-template-columns: 360px 1fr; gap: 20px; align-items: start; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 18px;
      padding: 20px; box-shadow: 0 6px 18px rgba(20, 43, 59, 0.05);
    }
    h2 { margin: 0 0 14px; font-size: 17px; }
    label { display: block; font-size: 12px; font-weight: 700; color: var(--muted); margin: 10px 0 5px; }
    input[type="text"], input[type="email"], input[type="password"] {
      width: 100%; height: 40px; border-radius: 10px; border: 1px solid var(--border);
      padding: 0 12px; font-size: 14px; background: #F8FBFC; color: var(--navy);
    }
    .check-row { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; font-weight: 600; }
    .btn {
      margin-top: 16px; width: 100%; height: 42px; border: none; border-radius: 12px;
      background: var(--primary); color: #fff; font-weight: 700; font-size: 14px; cursor: pointer;
    }
    .btn:hover { background: var(--primary-dark); }
    .btn-sm {
      padding: 6px 10px; border-radius: 8px; border: 1px solid var(--border);
      background: #fff; cursor: pointer; font-size: 12px; font-weight: 700; color: var(--navy);
    }
    .btn-danger { color: var(--danger); background: var(--danger-bg); border-color: transparent; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 11px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-size: 11.5px; text-transform: uppercase; color: var(--muted); }
    .pill {
      display: inline-block; padding: 3px 9px; border-radius: 99px; font-size: 11px; font-weight: 800;
    }
    .pill-clean { background: var(--primary-light); color: var(--primary-dark); }
    .pill-demo { background: #FEF3C7; color: #B45309; }
    .token {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
      background: #F1F5F9; padding: 3px 7px; border-radius: 6px;
    }
    .toast {
      margin-top: 10px; padding: 10px 12px; border-radius: 10px; font-size: 13px; font-weight: 600; display: none;
    }
    pre {
      background: #0F172A; color: #E2E8F0; padding: 14px; border-radius: 12px;
      overflow-x: auto; font-size: 12px; line-height: 1.5; margin: 10px 0 0;
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <div class="brand-badge">SH</div>
      <span>SmartHome Backend Portal</span>
    </div>
    <nav class="nav">
      <a class="active" href="/admin">Quản lý User</a>
      <a href="/docs" target="_blank">Swagger API (/docs)</a>
      <a href="/redoc" target="_blank">ReDoc (/redoc)</a>
      <a href="/hardware-guide" target="_blank">Hướng dẫn Hardware</a>
    </nav>
  </header>

  <main>
    <div class="grid">
      <section class="card">
        <h2>Tạo tài khoản User mới</h2>
        <form id="createForm">
          <label>Tên đăng nhập (username)</label>
          <input id="username" type="text" placeholder="vd: user2, tang1..." />

          <label>Email *</label>
          <input id="email" type="text" required placeholder="vd: user2@smarthome.vn" />

          <label>Mật khẩu * (tối thiểu 6 ký tự)</label>
          <input id="password" type="password" required minlength="6" placeholder="••••••" />

          <label>Tên hiển thị</label>
          <input id="name" type="text" placeholder="vd: Nhà tầng 1" />

          <label>Số điện thoại nhận SMS cảnh báo</label>
          <input id="phone" type="text" placeholder="+84901234567" />

          <label>Mã PIN khóa cửa mặc định (4–6 số)</label>
          <input id="doorPin" type="text" value="123456" pattern="\\d{4,6}" />

          <label class="check-row">
            <input id="cleanMode" type="checkbox" checked />
            <span>Tài khoản sạch 100% (Không mockup data, chỉ nhận phần cứng thật)</span>
          </label>

          <button class="btn" type="submit">Tạo tài khoản</button>
          <div id="formToast" class="toast"></div>
        </form>
      </section>

      <section class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <h2 style="margin:0;">Danh sách Tài khoản &amp; Token Hardware</h2>
          <button class="btn-sm" onclick="loadUsers()">Làm mới</button>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Chế độ dữ liệu</th>
                <th>Device Token (x-device-token)</th>
                <th>Trạng thái HW</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody id="usersBody">
              <tr><td colspan="5">Đang tải...</td></tr>
            </tbody>
          </table>
        </div>
        <div style="margin-top:18px;">
          <h2 style="margin-bottom:6px;">Lệnh mẫu cho Team Hardware đẩy dữ liệu vào <code>user1</code></h2>
          <pre id="curlPreview">curl -X POST "<span id="originUrl"></span>/api/iot/telemetry" \\
  -H "Content-Type: application/json" \\
  -H "x-device-token: sh_user1_hw_token" \\
  -d '{"temperature": 29.4, "humidity": 61.2, "gasLevel": 18, "smokeLevel": 15}'</pre>
        </div>
      </section>
    </div>
  </main>

  <script>
    document.getElementById('originUrl').textContent = window.location.origin;

    function showToast(msg, ok) {
      const el = document.getElementById('formToast');
      el.textContent = msg;
      el.style.display = 'block';
      el.style.background = ok ? '#E7F8F7' : '#FEE2E2';
      el.style.color = ok ? '#099891' : '#B91C1C';
    }

    function copyText(text) {
      navigator.clipboard.writeText(text).then(() => alert('Đã sao chép: ' + text));
    }

    async function loadUsers() {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      const tbody = document.getElementById('usersBody');
      if (!data.users || data.users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5">Chưa có tài khoản nào.</td></tr>';
        return;
      }
      tbody.innerHTML = data.users.map(u => `
        <tr>
          <td>
            <strong>${u.username || u.name}</strong><br/>
            <span style="color:#64748B;font-size:12px;">${u.email}</span>
          </td>
          <td>
            <span class="pill ${u.dataMode === 'clean' ? 'pill-clean' : 'pill-demo'}">
              ${u.dataMode === 'clean' ? 'Clean (0 Mockup)' : 'Demo Simulator'}
            </span>
          </td>
          <td>
            <span class="token">${u.deviceToken || '-'}</span>
            ${u.deviceToken ? `<button class="btn-sm" onclick="copyText('${u.deviceToken}')">Copy</button>` : ''}
          </td>
          <td>
            <span style="font-size:12px;font-weight:700;">${u.hardwareSeen ? 'Đã kết nối HW' : 'Chờ phần cứng'}</span><br/>
            <span style="color:#64748B;font-size:11.5px;">${u.deviceCount} thiết bị</span>
          </td>
          <td>
            ${u.id !== 'user-demo-1' ? `<button class="btn-sm btn-danger" onclick="deleteUser('${u.id}', '${u.username || u.email}')">Xóa</button>` : '<span style="color:#94A3B8;font-size:11px;">Mặc định</span>'}
          </td>
        </tr>
      `).join('');
    }

    async function deleteUser(id, label) {
      if (!confirm('Xóa tài khoản ' + label + '?')) return;
      const res = await fetch('/api/admin/users/' + id, { method: 'DELETE' });
      if (res.ok) loadUsers();
      else alert('Không thể xóa tài khoản này.');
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
      showToast('Đã tạo tài khoản ' + (data.user.username || data.user.email) + ' (Token: ' + data.deviceToken + ')', true);
      e.target.reset();
      document.getElementById('doorPin').value = '123456';
      document.getElementById('cleanMode').checked = true;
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
      margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F4F8FA; color: #142B3B; line-height: 1.65;
    }}
    .wrap {{ max-width: 900px; margin: 28px auto; padding: 0 18px 50px; }}
    .card {{
      background: #fff; border: 1px solid #E2ECEE; border-radius: 18px;
      padding: 24px; margin-bottom: 18px; box-shadow: 0 6px 16px rgba(20,43,59,0.04);
    }}
    h1 {{ margin-top: 0; color: #099891; }}
    h2 {{ border-bottom: 1px solid #E2ECEE; padding-bottom: 6px; }}
    code {{ background: #F1F5F9; padding: 2px 6px; border-radius: 6px; font-size: 13px; }}
    pre {{
      background: #0F172A; color: #E2E8F0; padding: 14px; border-radius: 12px; overflow-x: auto; font-size: 12.5px;
    }}
    .badge {{
      display: inline-block; padding: 4px 10px; border-radius: 8px; background: #E7F8F7;
      color: #099891; font-weight: 700; font-size: 12px;
    }}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <span class="badge">SmartHome Hardware Integration Guide</span>
      <h1>Hướng dẫn Kết nối Phần cứng (STM32 / ESP8266) với App SmartHome</h1>
      <p>
        Backend Render: <code>{base_url}</code><br/>
        Swagger API Docs: <a href="/docs">{base_url}/docs</a> •
        Quản lý Tài khoản User: <a href="/admin">{base_url}/admin</a>
      </p>
    </div>

    <div class="card">
      <h2>1. Tài khoản sạch không Mockup (<code>user1</code>)</h2>
      <ul>
        <li>Tên đăng nhập trên App: <code>user1</code> (hoặc <code>user1@smarthome.vn</code>) • Mật khẩu mặc định: <code>123456</code></li>
        <li>Device Token cho phần cứng (gửi qua header <code>x-device-token</code>): <code>sh_user1_hw_token</code></li>
        <li>Mọi thông số cảm biến của <code>user1</code> bắt đầu từ <code>0</code>, không có thiết bị mẫu, không chạy simulator — chỉ cập nhật khi phần cứng thật gửi lên.</li>
      </ul>
    </div>

    <div class="card">
      <h2>2. Đẩy dữ liệu cảm biến từ ESP8266 / STM32 lên Server</h2>
      <p>Endpoint: <code>POST {base_url}/api/iot/telemetry</code> (Header: <code>x-device-token: sh_user1_hw_token</code>)</p>
      <pre>{{
  "temperature": 29.4,
  "humidity": 61.2,
  "gasLevel": 18,
  "smokeLevel": 15,
  "flameDetected": false,
  "sensorFault": false,
  "warmupRemainingSec": 0
}}</pre>
      <p>Hoặc gửi chuỗi UART thô trực tiếp từ STM32 qua ESP8266:</p>
      <pre>{{
  "uartLine": "ENV:294,612,18,15"
}}</pre>
    </div>

    <div class="card">
      <h2>3. Nhận lệnh điều khiển từ App (Đèn, Relay, Khóa cửa, Tắt còi)</h2>
      <p>ESP8266 gọi định kỳ mỗi 1–2 giây:</p>
      <pre>GET {base_url}/api/iot/commands
Header: x-device-token: sh_user1_hw_token</pre>
      <p>Sau khi ESP8266 / STM32 thực thi xong các lệnh nhận được, gửi xác nhận để xóa hàng đợi:</p>
      <pre>POST {base_url}/api/iot/commands/ack
Header: x-device-token: sh_user1_hw_token
Body: {{"commandIds": ["cmd-1700000000"]}}</pre>
    </div>
  </div>
</body>
</html>
"""
