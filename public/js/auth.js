import { apiFetch, showNotice } from './api.js';

export async function guardSession() {
  const me = await apiFetch('/api/auth/me');
  if (!me) return null;
  const badge = document.getElementById('userBadge');
  if (badge) badge.textContent = `Masuk sebagai ${me.member.memberName}`;
  return me.member;
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberName = document.getElementById('memberName').value.trim();
    const pin = document.getElementById('pin').value;
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ memberName, pin })
      });
      window.location.href = '/index.html';
    } catch (err) {
      showNotice(err.message, true);
    }
  });
}