import { fetchAPI } from '../api.js';

const SUPERADMIN_EMAIL = 'danielsetiawan22@gmail.com';

let currentRoleFilter = 'ALL'; // ALL | NBOD | NVP | PIC | ADMIN
let currentStatusFilter = 'ALL'; // ALL | ACTIVE | PENDING
let currentSearchQuery = '';
let cachedUsersList = [];

function isProtectedAdmin(userObj) {
    const r = (userObj?.role || '').toString().toUpperCase();
    const em = (userObj?.email || '').trim().toLowerCase();
    return r === 'ADMIN' || em === SUPERADMIN_EMAIL;
}

function showAdminToast(message, type = 'success') {
    let host = document.getElementById('adminToastHost');
    if (!host) {
        host = document.createElement('div');
        host.id = 'adminToastHost';
        host.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 max-w-sm';
        document.body.appendChild(host);
    }

    const id = `admToast-${Date.now()}`;
    const isErr = type === 'error';
    const el = document.createElement('div');
    el.id = id;
    el.className = `px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2.5 ${
        isErr
            ? 'bg-rose-950 text-rose-100 border-rose-700'
            : 'bg-[#0A2540] text-white border-sky-500/40'
    }`;
    el.innerHTML = `
        <i class="fa-solid ${isErr ? 'fa-circle-exclamation text-rose-400' : 'fa-circle-check text-emerald-400'} text-sm shrink-0"></i>
        <span class="flex-1">${message}</span>
        <button type="button" onclick="document.getElementById('${id}')?.remove()" class="text-white/60 hover:text-white cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;
    host.appendChild(el);
    setTimeout(() => document.getElementById(id)?.remove(), 4000);
}

function openConfirmActionModal({ title, badgeText = 'Konfirmasi Admin', badgeClass = 'bg-slate-100 text-slate-700', description, confirmText, confirmClass, onConfirm }) {
    document.getElementById('adminUserActionModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'adminUserActionModal';
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4 text-xs">
            <div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${badgeClass}">${badgeText}</span>
                <h4 class="text-sm font-extrabold text-slate-900 mt-1.5">${title}</h4>
                <p class="text-slate-600 mt-1 leading-relaxed">${description}</p>
            </div>
            <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" id="btnCancelAdminUserModal"
                    class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">
                    Batal
                </button>
                <button type="button" id="btnConfirmAdminUserModal"
                    class="px-4 py-2 rounded-xl text-white font-extrabold cursor-pointer ${confirmClass || 'bg-rose-600 hover:bg-rose-700'}">
                    ${confirmText || 'Ya, Lanjutkan'}
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('btnCancelAdminUserModal')?.addEventListener('click', () => modal.remove());
    document.getElementById('btnConfirmAdminUserModal')?.addEventListener('click', async () => {
        modal.remove();
        await onConfirm?.();
    });
}

export function openCreateAdminModal() {
    document.getElementById('createAdminUserModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'createAdminUserModal';
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                    <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">Evaluator / Admin Access</span>
                    <h4 class="text-sm font-extrabold text-slate-900 mt-1">Tambah Akun Admin Baru</h4>
                    <p class="text-[11px] text-slate-500 mt-0.5">Akun Admin yang dibuat tidak dapat saling menghapus atau menghapus Superadmin.</p>
                </div>
                <button type="button" onclick="document.getElementById('createAdminUserModal')?.remove()"
                    class="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>

            <form id="createAdminUserForm" class="space-y-3">
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Nama Lengkap *</label>
                    <input type="text" id="newAdminFullName" required placeholder="Nama Admin Baru"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-jci-blue">
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Email Resmi *</label>
                    <input type="email" id="newAdminEmail" required placeholder="admin2@jciindonesia.com"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-jci-blue">
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Password *</label>
                    <input type="password" id="newAdminPassword" required minlength="6" placeholder="Minimal 6 karakter"
                        class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-jci-blue">
                </div>
                <div id="createAdminErrorBox" class="hidden p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold"></div>

                <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button type="button" onclick="document.getElementById('createAdminUserModal')?.remove()"
                        class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">
                        Batal
                    </button>
                    <button type="submit" id="btnSubmitCreateAdmin"
                        class="px-4 py-2 rounded-xl bg-jci-blue hover:bg-jci-navy text-white font-extrabold cursor-pointer">
                        <i class="fa-solid fa-user-plus mr-1"></i> Buat Akun Admin
                    </button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('createAdminUserForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('createAdminErrorBox');
        const btn = document.getElementById('btnSubmitCreateAdmin');
        if (errBox) errBox.classList.add('hidden');

        const full_name = document.getElementById('newAdminFullName').value.trim();
        const email = document.getElementById('newAdminEmail').value.trim();
        const password = document.getElementById('newAdminPassword').value;

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin mr-1"></i> Menyimpan...`;
        }

        try {
            const res = await fetchAPI('/admin/users/create-admin', {
                method: 'POST',
                body: JSON.stringify({ full_name, email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Gagal membuat akun Admin');

            modal.remove();
            showAdminToast(data.message || 'Akun Admin baru berhasil dibuat.', 'success');
            await loadAllUsersManagement();
        } catch (err) {
            if (errBox) {
                errBox.textContent = err.message;
                errBox.classList.remove('hidden');
            } else {
                showAdminToast('Error: ' + err.message, 'error');
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<i class="fa-solid fa-user-plus mr-1"></i> Buat Akun Admin`;
            }
        }
    });
}

function ensureUsersManagementHost() {
    let host = document.getElementById('adminUsersManagementContainer');
    if (host) return host;

    const pendingList = document.getElementById('pendingUsersList');
    const parent = pendingList?.parentElement;
    if (!parent) return null;

    host = document.createElement('div');
    host.id = 'adminUsersManagementContainer';
    host.className = 'mt-5 pt-5 border-t border-slate-200 space-y-3';
    parent.appendChild(host);
    return host;
}

function renderRoleBadge(roleRaw, email = '') {
    const r = (roleRaw || '').toString().toUpperCase();
    const isSuper = (email || '').trim().toLowerCase() === SUPERADMIN_EMAIL;
    if (isSuper) {
        return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-200 text-amber-950">SUPERADMIN</span>`;
    }
    if (r === 'NBOD') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800">NBOD</span>`;
    if (r === 'NVP') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-indigo-800">NVP</span>`;
    if (r === 'ADMIN') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">ADMIN</span>`;
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800">CHAPTER PIC</span>`;
}

function getFilteredUsers() {
    return (Array.isArray(cachedUsersList) ? cachedUsersList : []).filter(u => {
        const rUpper = (u.role || '').toUpperCase();

        if (currentRoleFilter === 'NBOD' && rUpper !== 'NBOD') return false;
        if (currentRoleFilter === 'NVP' && rUpper !== 'NVP') return false;
        if (currentRoleFilter === 'PIC' && !['CHAPTER_PIC', 'CHAPTER_USER'].includes(rUpper)) return false;
        if (currentRoleFilter === 'ADMIN' && rUpper !== 'ADMIN') return false;

        if (currentStatusFilter === 'ACTIVE' && !u.is_approved) return false;
        if (currentStatusFilter === 'PENDING' && Boolean(u.is_approved)) return false;

        if (currentSearchQuery.trim()) {
            const q = currentSearchQuery.trim().toLowerCase();
            const matchName = (u.full_name || '').toLowerCase().includes(q);
            const matchEmail = (u.email || '').toLowerCase().includes(q);
            const matchChap = (u.chapter_name || '').toLowerCase().includes(q);
            const matchRole = rUpper.toLowerCase().includes(q);
            if (!matchName && !matchEmail && !matchChap && !matchRole) return false;
        }
        return true;
    });
}

function renderUsersManagementView(host) {
    if (!host) return;

    const totalCount = cachedUsersList.length;
    const filtered = getFilteredUsers();
    const hasActiveFilter = currentRoleFilter !== 'ALL' || currentStatusFilter !== 'ALL' || Boolean(currentSearchQuery.trim());

    const rolePills = [
        { key: 'ALL', label: 'Semua Role' },
        { key: 'NBOD', label: 'NBOD' },
        { key: 'NVP', label: 'NVP' },
        { key: 'PIC', label: 'Chapter PIC' },
        { key: 'ADMIN', label: 'Admin' }
    ].map(p => {
        const active = currentRoleFilter === p.key;
        return `
            <button type="button" onclick="filterUsersByRole('${p.key}')"
                class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer transition ${
                    active ? 'bg-jci-blue text-white shadow-2xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }">${p.label}</button>
        `;
    }).join('');

    const statusSelectHtml = `
        <select id="adminUserStatusFilter" onchange="filterUsersByStatus(this.value)"
            class="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 focus:outline-none focus:border-jci-blue cursor-pointer">
            <option value="ALL" ${currentStatusFilter === 'ALL' ? 'selected' : ''}>Semua Status</option>
            <option value="ACTIVE" ${currentStatusFilter === 'ACTIVE' ? 'selected' : ''}>Aktif</option>
            <option value="PENDING" ${currentStatusFilter === 'PENDING' ? 'selected' : ''}>Pending</option>
        </select>
    `;

    const rowsHtml = filtered.length
        ? filtered.map(u => {
            const rUpper = (u.role || '').toUpperCase();
            const protectedAdmin = isProtectedAdmin(u);
            const safeName = (u.full_name || '').replace(/'/g, "\\'");
            const safeEmail = (u.email || '').replace(/'/g, "\\'");
            const statusBadge = u.is_approved
                ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">Aktif</span>`
                : `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">Pending</span>`;

            const actionButtons = protectedAdmin
                ? `<span class="px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold inline-flex items-center gap-1" title="Akun Admin tidak dapat saling menghapus dan Superadmin dilindungi">
                        <i class="fa-solid fa-lock text-[9px]"></i> Protected
                   </span>`
                : `
                    <div class="flex items-center justify-end gap-1.5">
                        ${u.is_approved
                            ? `<button type="button" onclick="toggleUserApproval(${u.id}, false, '${safeName}', '${safeEmail}', '${rUpper}')"
                                class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-800 font-bold text-[10px] cursor-pointer transition">Cabut Akses</button>`
                            : `<button type="button" onclick="toggleUserApproval(${u.id}, true, '${safeName}', '${safeEmail}', '${rUpper}')"
                                class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer transition">Approve</button>`
                        }
                        <button type="button" onclick="deleteUserAccountAction(${u.id}, '${safeName}', '${safeEmail}')"
                            class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px] cursor-pointer transition" title="Hapus Akun">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                `;

            return `
                <tr class="hover:bg-slate-50/70 transition">
                    <td class="p-3 font-bold text-slate-800">${u.full_name}<div class="text-[10px] font-normal text-slate-500">${u.email}</div></td>
                    <td class="p-3">${renderRoleBadge(rUpper, u.email)}</td>
                    <td class="p-3 text-slate-600">${u.chapter_name || '-'}</td>
                    <td class="p-3">${statusBadge}</td>
                    <td class="p-3 text-right">${actionButtons}</td>
                </tr>
            `;
        }).join('')
        : `<tr><td colspan="5" class="p-6 text-center text-slate-400 italic">Tidak ada user yang sesuai dengan filter atau pencarian.</td></tr>`;

    host.innerHTML = `
        <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h4 class="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                        <i class="fa-solid fa-users-gear text-jci-blue mr-1"></i> Daftar Akun Terdaftar (${filtered.length} / ${totalCount})
                    </h4>
                    <p class="text-[10px] text-slate-500">Pantau siapa saja Admin, NBOD, NVP, dan Chapter PIC yang sudah aktif atau pending.</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    ${hasActiveFilter ? `
                        <button type="button" onclick="resetUsersFilters()"
                            class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10px] cursor-pointer">
                            <i class="fa-solid fa-rotate-left mr-1"></i> Reset Filter
                        </button>
                    ` : ''}
                    <button type="button" onclick="openCreateAdminModal()"
                        class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-[11px] shadow-2xs cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-user-plus"></i> Tambah Admin
                    </button>
                </div>
            </div>

            <div class="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div class="relative flex-1 max-w-md">
                    <i class="fa-solid fa-magnifying-glass text-slate-400 text-[11px] absolute left-3 top-1/2 -translate-y-1/2"></i>
                    <input type="text" id="adminUserSearchInput" value="${currentSearchQuery}"
                        oninput="searchUsersManagement(this.value)"
                        placeholder="Cari nama, email, atau chapter..."
                        class="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-jci-blue">
                    ${currentSearchQuery ? `
                        <button type="button" onclick="searchUsersManagement('')"
                            class="text-slate-400 hover:text-slate-600 text-xs absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer" title="Hapus pencarian">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    ` : ''}
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${rolePills}
                    ${statusSelectHtml}
                </div>
            </div>

            <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                            <th class="p-3">User</th>
                            <th class="p-3">Role</th>
                            <th class="p-3">Chapter / Jabatan</th>
                            <th class="p-3">Status</th>
                            <th class="p-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">${rowsHtml}</tbody>
                </table>
            </div>
        </div>
    `;

    const inputEl = document.getElementById('adminUserSearchInput');
    if (inputEl && document.activeElement?.id === 'adminUserSearchInput') {
        const len = inputEl.value.length;
        inputEl.focus();
        inputEl.setSelectionRange(len, len);
    }
}

export async function loadAllUsersManagement(roleFilter = currentRoleFilter, searchQuery = currentSearchQuery) {
    currentRoleFilter = roleFilter || 'ALL';
    currentSearchQuery = searchQuery ?? '';

    const host = ensureUsersManagementHost();
    if (!host) return;

    if (!cachedUsersList.length) {
        host.innerHTML = `
            <div class="py-6 text-center text-xs text-slate-400">
                <i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat daftar user...
            </div>
        `;
    }

    try {
        const res = await fetchAPI('/admin/users');
        if (!res) throw new Error('Tidak ada respons dari server (/admin/users).');
        const rawText = await res.text();
        let users = [];
        try {
            users = rawText ? JSON.parse(rawText) : [];
        } catch {
            throw new Error(rawText.slice(0, 140) || `HTTP ${res.status}`);
        }
        if (!res.ok) {
            throw new Error(users?.detail || `Gagal memuat user (HTTP ${res.status})`);
        }

        cachedUsersList = Array.isArray(users) ? users : [];
        renderUsersManagementView(host);
    } catch (err) {
        console.error('Gagal memuat daftar user management:', err);
        host.innerHTML = `
            <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                Gagal memuat daftar user: ${err.message}
            </div>
        `;
    }
}

export function filterUsersByRole(role) {
    currentRoleFilter = role || 'ALL';
    renderUsersManagementView(ensureUsersManagementHost());
}

export function filterUsersByStatus(statusVal) {
    currentStatusFilter = statusVal || 'ALL';
    renderUsersManagementView(ensureUsersManagementHost());
}

export function searchUsersManagement(q) {
    currentSearchQuery = q ?? '';
    renderUsersManagementView(ensureUsersManagementHost());
}

export function resetUsersFilters() {
    currentRoleFilter = 'ALL';
    currentStatusFilter = 'ALL';
    currentSearchQuery = '';
    renderUsersManagementView(ensureUsersManagementHost());
}

export function toggleUserApproval(userId, approved, fullName = '', email = '', roleLabel = '') {
    if ((email || '').trim().toLowerCase() === SUPERADMIN_EMAIL || (roleLabel || '').toUpperCase() === 'ADMIN') {
        showAdminToast('Akun Admin & Superadmin dilindungi dan tidak dapat diubah status aksesnya.', 'error');
        return;
    }

    const isApprove = Boolean(approved);
    openConfirmActionModal({
        title: isApprove ? 'Setujui & Aktifkan Akun?' : 'Cabut Akses Akun?',
        badgeText: isApprove ? 'Konfirmasi Approval' : 'Konfirmasi Cabut Akses',
        badgeClass: isApprove ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800',
        description: isApprove
            ? `Akun <strong>${fullName || `User #${userId}`}</strong> ${email ? `(${email})` : ''} ${roleLabel ? `dengan role <strong>${roleLabel}</strong>` : ''} akan diaktifkan dan diizinkan masuk ke portal.`
            : `Akses login untuk <strong>${fullName || `User #${userId}`}</strong> ${email ? `(${email})` : ''} akan dicabut sementara (status kembali menjadi Pending).`,
        confirmText: isApprove ? 'Ya, Approve Akun' : 'Ya, Cabut Akses',
        confirmClass: isApprove ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700',
        onConfirm: async () => {
            try {
                const res = await fetchAPI(`/admin/users/${userId}/status?is_approved=${isApprove}`, { method: 'PATCH' });
                const result = await res.json();
                if (!res.ok) throw new Error(result.detail || 'Gagal memperbarui status user');

                showAdminToast(result.message || 'Status akun diperbarui.', 'success');
                await Promise.all([loadPendingUsers(), loadAllUsersManagement()]);
            } catch (err) {
                showAdminToast('Error: ' + err.message, 'error');
            }
        }
    });
}

export function deleteUserAccountAction(userId, fullName = '', email = '') {
    const target = cachedUsersList.find(item => item.id === userId);
    if (target && isProtectedAdmin(target)) {
        showAdminToast('Akun Admin tidak dapat saling menghapus dan Superadmin tidak dapat dihapus.', 'error');
        return;
    }
    if ((email || '').trim().toLowerCase() === SUPERADMIN_EMAIL) {
        showAdminToast('Akun Superadmin tidak dapat dihapus.', 'error');
        return;
    }

    openConfirmActionModal({
        title: 'Hapus Akun User?',
        badgeText: 'Konfirmasi Hapus Permanen',
        badgeClass: 'bg-rose-100 text-rose-800',
        description: `Akun <strong>${fullName || `User #${userId}`}</strong> ${email ? `(${email})` : ''} akan dihapus permanen dari sistem.`,
        confirmText: 'Ya, Hapus',
        confirmClass: 'bg-rose-600 hover:bg-rose-700',
        onConfirm: async () => {
            try {
                const res = await fetchAPI(`/admin/users/${userId}`, { method: 'DELETE' });
                const result = await res.json();
                if (!res.ok) throw new Error(result.detail || 'Gagal menghapus akun');

                showAdminToast(result.message || 'Akun berhasil dihapus.', 'success');
                await Promise.all([loadPendingUsers(), loadAllUsersManagement()]);
            } catch (err) {
                showAdminToast('Error: ' + err.message, 'error');
            }
        }
    });
}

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
            container.innerHTML = `<p class="text-slate-400 italic text-xs">Tidak ada pendaftaran user yang tertunda.</p>`;
        } else {
            container.innerHTML = pending.map(u => {
                const roleRaw = (u.role || '').toString().toUpperCase();
                const safeName = (u.full_name || '').replace(/'/g, "\\'");
                const safeEmail = (u.email || '').replace(/'/g, "\\'");

                return `
                    <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="font-bold text-slate-800 text-xs">${u.full_name}</span>
                                <span class="text-[10px] text-slate-500">(${u.email})</span>
                                ${renderRoleBadge(roleRaw, u.email)}
                            </div>
                            <p class="text-[10px] text-slate-500 truncate mt-0.5">${u.chapter_name || 'National'}</p>
                        </div>
                        <div class="flex space-x-2 shrink-0">
                            <button type="button" onclick="approveUserAction(${u.id}, 'approve', '${safeName}', '${safeEmail}', '${roleRaw}')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px] transition cursor-pointer">Approve</button>
                            <button type="button" onclick="approveUserAction(${u.id}, 'reject', '${safeName}', '${safeEmail}', '${roleRaw}')" class="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded text-[10px] transition cursor-pointer">Reject</button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    } catch (err) {
        console.error('Gagal load pending users:', err);
    }
}

export async function approveUserAction(userId, action, fullName = '', email = '', roleLabel = '') {
    if (action === 'reject') {
        openConfirmActionModal({
            title: 'Tolak & Hapus Pendaftaran?',
            badgeText: 'Konfirmasi Penolakan',
            badgeClass: 'bg-rose-100 text-rose-800',
            description: `Pendaftaran <strong>${fullName || `User #${userId}`}</strong> ${email ? `(${email})` : ''} akan ditolak dan akunnya dihapus.`,
            confirmText: 'Ya, Tolak',
            confirmClass: 'bg-rose-600 hover:bg-rose-700',
            onConfirm: async () => {
                try {
                    const res = await fetchAPI(`/admin/approve-user/${userId}?action=reject`, { method: 'PUT' });
                    const result = await res.json();
                    if (!res.ok) throw new Error(result.detail || 'Gagal memproses user');

                    showAdminToast(result.message || 'Pendaftaran ditolak.', 'success');
                    await Promise.all([loadPendingUsers(), loadAllUsersManagement()]);
                } catch (err) {
                    showAdminToast('Gagal memproses user: ' + err.message, 'error');
                }
            }
        });
        return;
    }

    openConfirmActionModal({
        title: 'Setujui Pendaftaran User?',
        badgeText: 'Konfirmasi Approval',
        badgeClass: 'bg-emerald-100 text-emerald-800',
        description: `Setujui pendaftaran <strong>${fullName || `User #${userId}`}</strong> ${email ? `(${email})` : ''} ${roleLabel ? `sebagai <strong>${roleLabel}</strong>` : ''}?`,
        confirmText: 'Ya, Approve',
        confirmClass: 'bg-emerald-600 hover:bg-emerald-700',
        onConfirm: async () => {
            try {
                const res = await fetchAPI(`/admin/approve-user/${userId}?action=approve`, { method: 'PUT' });
                const result = await res.json();
                if (!res.ok) throw new Error(result.detail || 'Gagal memproses user');

                showAdminToast(result.message || 'User berhasil disetujui!', 'success');
                await Promise.all([loadPendingUsers(), loadAllUsersManagement()]);
            } catch (err) {
                showAdminToast('Gagal memproses user: ' + err.message, 'error');
            }
        }
    });
}

window.loadPendingUsers = loadPendingUsers;
window.loadAllUsersManagement = loadAllUsersManagement;
window.filterUsersByRole = filterUsersByRole;
window.filterUsersByStatus = filterUsersByStatus;
window.searchUsersManagement = searchUsersManagement;
window.resetUsersFilters = resetUsersFilters;
window.openCreateAdminModal = openCreateAdminModal;
window.toggleUserApproval = toggleUserApproval;
window.deleteUserAccountAction = deleteUserAccountAction;
window.approveUserAction = approveUserAction;