import { fetchAPI } from '../api.js';

export async function loadPendingUsers() {
    try {
        const res = await fetchAPI('/admin/pending-users');
        if (!res || !res.ok) return;
        const pending = await res.json();

        const badge = document.getElementById('pendingUsersBadge');
        if (badge) {
            if (Array.isArray(pending) && pending.length > 0) {
                badge.textContent = pending.length;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        const container = document.getElementById('pendingUsersList');
        if (!container) return;

        if (!Array.isArray(pending) || pending.length === 0) {
            container.innerHTML = `<p class="text-slate-400 italic text-xs">Tidak ada pendaftaran PIC yang tertunda.</p>`;
            return;
        }

        container.innerHTML = pending.map(u => `
            <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                    <span class="font-bold text-slate-800 text-xs">${u.full_name} (${u.email})</span>
                    <p class="text-[10px] text-slate-500">Chapter: ${u.chapter_name}</p>
                </div>
                <div class="flex space-x-2">
                    <button onclick="approveUserAction(${u.id}, 'approve')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px] transition cursor-pointer">Approve</button>
                    <button onclick="approveUserAction(${u.id}, 'reject')" class="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded text-[10px] transition cursor-pointer">Reject</button>
                </div>
            </div>
        `).join('');
    } catch (err) {
        console.error("Gagal load pending users:", err);
    }
}

export async function approveUserAction(userId, action) {
    try {
        const res = await fetchAPI(`/admin/approve-user/${userId}?action=${action}`, { method: 'PUT' });
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal memproses user");

        alert(result.message || "Aksi user berhasil diproses!");
        loadPendingUsers();
    } catch (err) {
        alert("Gagal memproses user: " + err.message);
    }
}