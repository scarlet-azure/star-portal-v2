import { fetchAPI } from './api.js';
import { state } from './auth.js';

let isPanelOpen = false;

export function updateHeaderNotifBadge(count) {
    const badge = document.getElementById('headerNotifBadge');
    if (!badge) return;
    badge.textContent = count > 99 ? '99+' : count;
    badge.classList.toggle('hidden', !count || count <= 0);
}

function getNotifStyle(type) {
    switch (type) {
        case 'approved':
            return { icon: 'fa-circle-check', bg: 'bg-emerald-100 text-emerald-700' };
        case 'rejected':
        case 'revision':
            return { icon: 'fa-triangle-exclamation', bg: 'bg-rose-100 text-rose-700' };
        case 'ticket':
            return { icon: 'fa-headset', bg: 'bg-indigo-100 text-indigo-700' };
        case 'deadline':
            return { icon: 'fa-clock', bg: 'bg-amber-100 text-amber-700' };
        case 'submission':
            return { icon: 'fa-file-arrow-up', bg: 'bg-sky-100 text-sky-700' };
        default:
            return { icon: 'fa-bell', bg: 'bg-slate-100 text-slate-700' };
    }
}

export async function loadNotificationsList() {
    const listEl = document.getElementById('notificationListContainer');
    if (!listEl) return;

    try {
        const chap = encodeURIComponent(state.currentChapter || '');
        const res = await fetchAPI(`/notifications?chapter=${chap}`);
        if (!res || !res.ok) throw new Error('Gagal memuat notifikasi');

        const items = await res.json();
        const unreadCount = items.filter(i => !i.is_read).length;
        updateHeaderNotifBadge(unreadCount);

        if (!items.length) {
            listEl.innerHTML = `
                <div class="p-8 text-center text-xs text-slate-400 space-y-1.5">
                    <i class="fa-regular fa-bell-slash text-2xl text-slate-300 block"></i>
                    <p class="font-bold text-slate-600">Belum ada notifikasi baru</p>
                    <p class="text-[11px]">Status evaluasi, tiket, dan pengingat deadline akan muncul di sini.</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = items.map(item => {
            const st = getNotifStyle(item.notif_type);
            const timeStr = new Date(item.created_at).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
            });
            return `
                <button type="button" onclick="handleNotificationClick('${item.id}', '${item.link_tab}', ${item.is_dynamic ? 'true' : 'false'})"
                    class="w-full text-left p-3.5 hover:bg-slate-50 transition flex items-start gap-3 cursor-pointer ${
                        item.is_read ? 'opacity-70 bg-white' : 'bg-blue-50/40'
                    }">
                    <div class="w-8 h-8 rounded-xl ${st.bg} flex items-center justify-center shrink-0 mt-0.5">
                        <i class="fa-solid ${st.icon} text-xs"></i>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-start justify-between gap-2">
                            <p class="text-xs font-extrabold text-slate-900 leading-snug">${item.title}</p>
                            ${!item.is_read ? '<span class="w-2 h-2 rounded-full bg-jci-blue shrink-0 mt-1"></span>' : ''}
                        </div>
                        <p class="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">${item.message}</p>
                        <span class="text-[10px] text-slate-400 mt-1 block">${timeStr}</span>
                    </div>
                </button>
            `;
        }).join('');
    } catch (err) {
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-slate-400">Tidak ada notifikasi saat ini.</div>`;
    }
}

export async function toggleNotificationDropdown(e) {
    if (e) e.stopPropagation();
    const panel = document.getElementById('notificationDropdownPanel');
    if (!panel) return;

    isPanelOpen = !isPanelOpen;
    panel.classList.toggle('hidden', !isPanelOpen);

    if (isPanelOpen) {
        await loadNotificationsList();
    }
}

export async function handleNotificationClick(notifId, linkTab, isDynamic) {
    const panel = document.getElementById('notificationDropdownPanel');
    if (panel) {
        panel.classList.add('hidden');
        isPanelOpen = false;
    }

    if (!isDynamic && notifId) {
        fetchAPI(`/notifications/${notifId}/read`, { method: 'PUT' }).catch(() => {});
    }

    if (linkTab && typeof window.switchTab === 'function') {
        await window.switchTab(linkTab);
    }

    // Segarkan angka badge setelah diklik
    setTimeout(async () => {
        const chap = encodeURIComponent(state.currentChapter || '');
        const res = await fetchAPI(`/notifications/unread-count?chapter=${chap}`);
        if (res && res.ok) {
            const { count } = await res.json();
            updateHeaderNotifBadge(count);
        }
    }, 300);
}

export async function markAllNotificationsRead() {
    try {
        const chap = encodeURIComponent(state.currentChapter || '');
        await fetchAPI(`/notifications/read-all?chapter=${chap}`, { method: 'PUT' });
        updateHeaderNotifBadge(0);
        await loadNotificationsList();
    } catch (err) {
        console.error('Gagal menandai notifikasi dibaca:', err);
    }
}

// Tutup dropdown otomatis jika klik di luar panel lonceng
document.addEventListener('click', (e) => {
    const wrapper = document.getElementById('notificationBellWrapper');
    const panel = document.getElementById('notificationDropdownPanel');
    if (wrapper && panel && !wrapper.contains(e.target) && !panel.classList.contains('hidden')) {
        panel.classList.add('hidden');
        isPanelOpen = false;
    }
});

Object.assign(window, {
    toggleNotificationDropdown,
    handleNotificationClick,
    markAllNotificationsRead,
    loadNotificationsList
});