import { BIOPULSE_LOGO } from './logo';
import { DEFAULT_PROJECTS } from './defaultData';
import { exportPersistedState } from './localDemoStore';
import type { Member, Project } from '../types/database';

async function resolveLogoDataUri(): Promise<string> {
  if (BIOPULSE_LOGO.startsWith('data:')) {
    return BIOPULSE_LOGO;
  }
  try {
    const res = await fetch(BIOPULSE_LOGO);
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(BIOPULSE_LOGO);
      reader.readAsDataURL(blob);
    });
  } catch {
    return BIOPULSE_LOGO;
  }
}

export interface ExportIdHtmlOptions {
  member: Member;
  brandTitle?: string;
  badgeText?: string;
  tagline?: string;
  termsText?: string;
  signatoryTitle?: string;
  signatorySubtitle?: string;
  address?: string;
  phone?: string;
  email?: string;
  issuedDate?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  customDetails?: Array<{ label: string; value: string }>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function downloadMemberIdHtml(opts: ExportIdHtmlOptions): Promise<void> {
  const logoSrc = await resolveLogoDataUri();
  const {
    member,
    brandTitle = 'BIOPULSE',
    badgeText = 'VERIFIED',
    tagline = 'Pulse of Innovation • Future of Technology',
    termsText = 'This card is the property of BioPulse and is valid only for the authorized member listed on the front. Non-transferable.',
    signatoryTitle = 'Authorized Signatory',
    signatorySubtitle = 'Founder and Chairman / Founder and Vice Chairman / CEO',
    address = 'Erode, Tamil Nadu',
    phone = '+91 8667051285',
    email = 'biopulse23112026@gmail.com',
    issuedDate = new Date(member.created_at || Date.now()).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }),
    primaryColor = '#164a75',
    secondaryColor = '#48a583',
    accentColor = '#d9786c',
    customDetails = [],
  } = opts;

  const initials = member.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const customRowsHtml = customDetails
    .map(
      (d) =>
        `<p><strong>${escapeHtml(d.label)}:</strong> ${escapeHtml(d.value)}</p>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(brandTitle)} Member ID — ${escapeHtml(member.member_code)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 32px 16px;
    }
    .page-title {
      font-size: 18px;
      font-weight: 800;
      color: ${primaryColor};
      margin-bottom: 6px;
      text-align: center;
    }
    .page-sub {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 24px;
      text-align: center;
    }
    .cards {
      display: flex;
      flex-wrap: wrap;
      gap: 28px;
      justify-content: center;
    }
    .card-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .side-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #64748b;
    }
    .card {
      width: 330px;
      height: 540px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 24px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 20px 35px -10px rgba(15, 23, 42, 0.12);
    }
    .grad {
      background: linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%);
    }
    .front-header {
      padding: 20px 24px 54px;
      text-align: center;
      color: #ffffff;
      position: relative;
    }
    .badge {
      position: absolute;
      top: 16px;
      right: 16px;
      background: rgba(255,255,255,0.18);
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }
    .logo-ring {
      width: 78px;
      height: 78px;
      border-radius: 999px;
      background: #ffffff;
      padding: 4px;
      margin: 0 auto;
      box-shadow: 0 6px 14px rgba(0,0,0,0.12);
    }
    .logo-ring img {
      width: 100%;
      height: 100%;
      border-radius: 999px;
      object-fit: contain;
    }
    .brand-title {
      margin-top: 8px;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.14em;
    }
    .divider {
      margin-top: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .divider-line { flex: 1; height: 1px; background: rgba(255,255,255,0.28); }
    .divider-pill { width: 40px; height: 6px; border-radius: 999px; background: ${accentColor}; }
    .avatar-wrap {
      margin-top: -44px;
      display: flex;
      justify-content: center;
    }
    .avatar-ring {
      width: 96px;
      height: 96px;
      border-radius: 18px;
      padding: 4px;
      background: linear-gradient(135deg, ${primaryColor}, ${secondaryColor}, ${accentColor});
      box-shadow: 0 10px 20px rgba(0,0,0,0.12);
    }
    .avatar-inner {
      width: 100%;
      height: 100%;
      border-radius: 14px;
      background: #ffffff;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      font-weight: 800;
      color: ${primaryColor};
    }
    .avatar-inner img { width: 100%; height: 100%; object-fit: cover; }
    .front-body { padding: 14px 24px 0; text-align: center; }
    .member-name { font-size: 20px; font-weight: 800; color: #0f172a; }
    .member-role { margin-top: 2px; font-size: 13px; font-weight: 600; color: ${accentColor}; }
    .dept-pill {
      margin-top: 10px;
      display: inline-block;
      padding: 4px 14px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      background: ${primaryColor}15;
      color: ${primaryColor};
    }
    .id-box {
      margin-top: 16px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 16px;
      padding: 10px 14px;
    }
    .id-label {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #94a3b8;
    }
    .id-code {
      margin-top: 2px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 18px;
      font-weight: 800;
      color: ${primaryColor};
      letter-spacing: 0.08em;
    }
    .card-footer-text {
      border-top: 1px solid #f1f5f9;
      background: #f8fafc;
      padding: 10px 16px;
      text-align: center;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #64748b;
    }
    .bottom-bar { height: 8px; width: 100%; }
    .back-top-bar { height: 10px; width: 100%; }
    .back-header {
      padding: 14px 20px;
      text-align: center;
      border-bottom: 1px solid #f1f5f9;
    }
    .back-logo {
      width: 56px;
      height: 56px;
      border-radius: 999px;
      object-fit: contain;
      padding: 2px;
      border: 2px solid ${primaryColor}33;
      background: #ffffff;
    }
    .back-body { padding: 14px 22px; display: flex; flex-direction: column; gap: 12px; }
    .cred-box {
      border-radius: 14px;
      border: 1px solid ${secondaryColor}40;
      background: ${secondaryColor}12;
      padding: 12px;
      font-size: 11px;
      line-height: 1.55;
      color: #475569;
    }
    .cred-title { font-size: 12px; font-weight: 800; color: ${primaryColor}; margin-bottom: 6px; }
    .terms-title { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #1e293b; margin-bottom: 4px; }
    .terms-text { font-size: 10.5px; line-height: 1.5; color: #475569; }
    .contact-box {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      padding: 10px 12px;
      font-size: 10.5px;
      line-height: 1.55;
      color: #334155;
    }
    .sig-wrap { padding: 0 24px 10px; text-align: center; }
    .sig-line { width: 160px; margin: 0 auto; border-top: 1px solid #cbd5e1; padding-top: 4px; }
    .sig-title { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #334155; }
    .sig-sub { font-size: 9px; color: #94a3b8; }
    .back-footer {
      padding: 10px 16px;
      text-align: center;
      color: #ffffff;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .page-title, .page-sub { display: none; }
    }
  </style>
</head>
<body>
  <h1 class="page-title">${escapeHtml(brandTitle)} — Official Member ID Card</h1>
  <p class="page-sub">${escapeHtml(member.name)} (${escapeHtml(member.member_code)}) • Standalone Offline Pass</p>

  <div class="cards">
    <div class="card-wrap">
      <span class="side-label">Front Side</span>
      <div class="card">
        <div>
          <div class="grad front-header">
            ${badgeText ? `<span class="badge">${escapeHtml(badgeText)}</span>` : ''}
            <div class="logo-ring">
              <img src="${logoSrc}" alt="${escapeHtml(brandTitle)}" />
            </div>
            <p class="brand-title">${escapeHtml(brandTitle)}</p>
            <div class="divider">
              <div class="divider-line"></div>
              <div class="divider-pill"></div>
              <div class="divider-line"></div>
            </div>
          </div>
          <div class="avatar-wrap">
            <div class="avatar-ring">
              <div class="avatar-inner">
                ${
                  member.photo_url
                    ? `<img src="${escapeHtml(member.photo_url)}" alt="${escapeHtml(member.name)}" />`
                    : escapeHtml(initials || 'BP')
                }
              </div>
            </div>
          </div>
          <div class="front-body">
            <h2 class="member-name">${escapeHtml(member.name)}</h2>
            <p class="member-role">${escapeHtml(member.designation)}</p>
            <div class="dept-pill">${escapeHtml(member.department)}</div>
            <div class="id-box">
              <p class="id-label">Member Identification</p>
              <p class="id-code">${escapeHtml(member.member_code)}</p>
            </div>
          </div>
        </div>
        <div>
          <div class="card-footer-text">${escapeHtml(tagline)}</div>
          <div class="grad bottom-bar"></div>
        </div>
      </div>
    </div>

    <div class="card-wrap">
      <span class="side-label">Back Side</span>
      <div class="card">
        <div>
          <div class="grad back-top-bar"></div>
          <div class="back-header">
            <img class="back-logo" src="${logoSrc}" alt="${escapeHtml(brandTitle)}" />
            <p class="brand-title" style="color:${primaryColor};font-size:14px;">${escapeHtml(brandTitle)}</p>
            <p class="id-code" style="font-size:12px;">${escapeHtml(member.member_code)}</p>
          </div>
          <div class="back-body">
            <div class="cred-box">
              <p class="cred-title">Official Credentials</p>
              <p><strong>Holder:</strong> ${escapeHtml(member.name)}</p>
              <p><strong>Role:</strong> ${escapeHtml(member.designation)}</p>
              <p><strong>Dept:</strong> ${escapeHtml(member.department)}</p>
              <p><strong>Issued:</strong> ${escapeHtml(issuedDate)}</p>
              ${customRowsHtml}
            </div>
            <div>
              <p class="terms-title">Terms &amp; Return Notice</p>
              <p class="terms-text">${escapeHtml(termsText)}</p>
            </div>
            <div class="contact-box">
              ${email ? `<p><strong>Email:</strong> ${escapeHtml(email)}</p>` : ''}
              ${phone ? `<p><strong>Phone:</strong> ${escapeHtml(phone)}</p>` : ''}
              ${address ? `<p><strong>Address:</strong> ${escapeHtml(address)}</p>` : ''}
              <p><strong>Portal:</strong> ${escapeHtml(tagline)}</p>
            </div>
          </div>
        </div>
        <div>
          <div class="sig-wrap">
            <div class="sig-line">
              <p class="sig-title">${escapeHtml(signatoryTitle)}</p>
              <p class="sig-sub">${escapeHtml(signatorySubtitle)}</p>
            </div>
          </div>
          <div class="grad back-footer">${escapeHtml(brandTitle)} Official Identity Card</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BioPulse_Member_ID_${member.member_code}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadFullSiteHtml(): Promise<void> {
  // Escape '<' as '\u003c' so embedded JSON can never prematurely close a <script> tag
  const stateJson = JSON.stringify(exportPersistedState()).replace(/</g, '\\u003c');
  const stateTag = `<script id="biopulse-state" type="application/json">${stateJson}</script>`;

  const isDevServer = Boolean(document.querySelector('script[src="/src/main.tsx"]'));

  let finalHtml: string;

  if (isDevServer) {
    const res = await fetch('/biopulse-portal.html', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error('Standalone HTML bundle not found.');
    }
    const raw = await res.text();
    const withoutOldState = raw.replace(
      /<script id="biopulse-state" type="application\/json">[\s\S]*?<\/script>/gi,
      ''
    );
    const bodyCloseIdx = withoutOldState.lastIndexOf('</body>');
    finalHtml =
      bodyCloseIdx !== -1
        ? withoutOldState.slice(0, bodyCloseIdx) +
          `${stateTag}\n` +
          withoutOldState.slice(bodyCloseIdx)
        : withoutOldState;
  } else {
    const clone = document.documentElement.cloneNode(true) as HTMLElement;

    // Strip any open modals, overlays, or crash fallback nodes
    clone
      .querySelectorAll('#biopulse-crash-fallback, [data-export-strip="true"]')
      .forEach((el) => el.remove());

    // Reset #root so the exported index.html mounts cleanly on the public site
    const rootEl = clone.querySelector('#root');
    if (rootEl) rootEl.innerHTML = '';

    // Remove any existing embedded state tag and append fresh state
    clone.querySelectorAll('#biopulse-state').forEach((el) => el.remove());

    const bodyEl = clone.querySelector('body');
    if (bodyEl) {
      bodyEl.classList.remove('overflow-hidden');
      const scriptEl = document.createElement('script');
      scriptEl.id = 'biopulse-state';
      scriptEl.type = 'application/json';
      scriptEl.textContent = stateJson;
      bodyEl.appendChild(scriptEl);
    }

    const serialized = clone.outerHTML.replace(/^<!doctype html>\s*/i, '');
    finalHtml = `<!DOCTYPE html>\n${serialized}`;
  }

  const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'index.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadFullWebAppHtml(fallbackParams: {
  members: Member[];
  projects?: Project[];
  contactEmail?: string;
  contactLocation?: string;
}): Promise<void> {
  try {
    const res = await fetch('/biopulse-portal.html', { cache: 'no-store' });
    if (res.ok) {
      const htmlText = await res.text();
      if (htmlText.includes('<!doctype html>') || htmlText.includes('<!DOCTYPE html>')) {
        const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'BioPulse_Full_Portal.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
    }
  } catch {
    // Fallback when running directly from file://
  }

  await downloadPortalBackupHtml(fallbackParams);
}

export async function downloadPortalBackupHtml(params: {
  members: Member[];
  projects?: Project[];
  contactEmail?: string;
  contactLocation?: string;
}): Promise<void> {
  const logoSrc = await resolveLogoDataUri();
  const projects = params.projects && params.projects.length > 0 ? params.projects : DEFAULT_PROJECTS;
  const activeMembers = params.members.filter((m) => m.is_active);
  const generatedAt = new Date().toLocaleString();

  const membersHtml =
    activeMembers.length === 0
      ? '<p style="color:#64748b;font-size:13px;">No approved members recorded yet.</p>'
      : activeMembers
          .map((m) => {
            const initials = m.name
              .split(' ')
              .filter(Boolean)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');
            return `
        <div class="card">
          <div class="member-head">
            <div class="avatar">${
              m.photo_url
                ? `<img src="${escapeHtml(m.photo_url)}" alt="${escapeHtml(m.name)}" />`
                : escapeHtml(initials || 'BP')
            }</div>
            <div>
              <h3>${escapeHtml(m.name)}</h3>
              <p class="role">${escapeHtml(m.designation)}</p>
              <span class="pill">${escapeHtml(m.department)}</span>
            </div>
          </div>
          ${m.bio ? `<p class="bio">${escapeHtml(m.bio)}</p>` : ''}
          <div class="card-foot">
            <span class="verified">Verified Member</span>
            <span class="code">${escapeHtml(m.member_code)}</span>
          </div>
        </div>`;
          })
          .join('');

  const projectsHtml = projects
    .map(
      (p) => `
      <div class="card">
        <span class="pill">${escapeHtml(p.category)} • ${escapeHtml(p.status)}</span>
        <h3 style="margin-top:10px;">${escapeHtml(p.title)}</h3>
        ${p.tagline ? `<p class="role">${escapeHtml(p.tagline)}</p>` : ''}
        <p class="bio">${escapeHtml(p.description)}</p>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BioPulse — Portal Backup Snapshot</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #ffffff;
      color: #0f172a;
      line-height: 1.5;
    }
    header {
      background: linear-gradient(135deg, #164a75 0%, #0d9488 100%);
      color: #ffffff;
      padding: 32px 24px;
      text-align: center;
    }
    .logo {
      width: 72px;
      height: 72px;
      border-radius: 999px;
      background: #ffffff;
      padding: 4px;
      object-fit: contain;
      margin-bottom: 10px;
    }
    header h1 { font-size: 26px; font-weight: 800; letter-spacing: 0.08em; }
    header p { font-size: 13px; opacity: 0.9; margin-top: 4px; }
    .container { max-width: 1100px; margin: 0 auto; padding: 32px 20px; }
    .section-title {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 16px;
      border-left: 4px solid #0d9488;
      padding-left: 12px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 18px;
      margin-bottom: 36px;
    }
    .card {
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      padding: 18px;
      background: #ffffff;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
    }
    .member-head { display: flex; align-items: center; gap: 12px; }
    .avatar {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      background: linear-gradient(135deg, #164a75, #0d9488);
      color: #ffffff;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      flex-shrink: 0;
    }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .card h3 { font-size: 16px; font-weight: 800; color: #0f172a; }
    .role { font-size: 12px; font-weight: 600; color: #d9786c; margin-top: 2px; }
    .pill {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      background: #0d948818;
      color: #0d9488;
    }
    .bio { font-size: 12.5px; color: #475569; margin-top: 10px; }
    .card-foot {
      margin-top: 14px;
      padding-top: 10px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
    }
    .verified { color: #0d9488; font-weight: 700; }
    .code { font-family: ui-monospace, monospace; font-weight: 800; color: #164a75; }
    footer {
      border-top: 1px solid #e2e8f0;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <header>
    <img class="logo" src="${logoSrc}" alt="BioPulse Logo" />
    <h1>BIOPULSE PORTAL SNAPSHOT</h1>
    <p>Pulse of Innovation, Future of Technology • Exported ${escapeHtml(generatedAt)}</p>
  </header>
  <main class="container">
    <h2 class="section-title">Approved Team Members (${activeMembers.length})</h2>
    <div class="grid">${membersHtml}</div>

    <h2 class="section-title">Flagship Projects (${projects.length})</h2>
    <div class="grid">${projectsHtml}</div>
  </main>
  <footer>
    BioPulse • ${escapeHtml(params.contactEmail || 'biopulse23112026@gmail.com')} • ${escapeHtml(
    params.contactLocation || 'Erode, Tamil Nadu'
  )}
  </footer>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'BioPulse_Portal_Backup.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
