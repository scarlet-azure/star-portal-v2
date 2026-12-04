import { fetchAPI } from '../api.js';

export async function loadReminderBlastPreview(retryCount = 0) {
    const mode = document.getElementById('reminderBlastMode')?.value || 'ALL_PENDING';
    const listEl = document.getElementById('reminderPreviewList');
    const countEl = document.getElementById('reminderPreviewCount');
    if (!listEl) return;

    listEl.innerHTML = `<p class="py-2 text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Memuat daftar penerima...</p>`;

    try {
        const res = await fetchAPI(`/governance/reminders/preview?mode=${encodeURIComponent(mode)}`);
        if (!res || !res.ok) {
            if (retryCount < 2) setTimeout(() => loadReminderBlastPreview(retryCount + 1), 400);
            return;
        }
        const items = await res.json();
        if (countEl) countEl.textContent = items.length;

        if (!items.length) {
            listEl.innerHTML = `<p class="py-2 text-slate-400">Tidak ada chapter yang memenuhi kriteria kategori ini.</p>`;
            return;
        }

        listEl.innerHTML = items.map(item => `
            <label class="py-2 flex items-center justify-between gap-2 cursor-pointer">
                <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" class="blast-chap-cb rounded text-jci-blue" value="${item.chapter_name}" checked>
                    <span class="font-extrabold text-slate-800">${item.chapter_name}</span>
                    <span class="text-slate-500 truncate">— ${item.reason}</span>
                </div>
                <span class="text-[11px] font-semibold ${item.has_email ? 'text-emerald-700' : 'text-rose-500'} shrink-0">
                    ${item.has_email ? item.pic_email : 'Email PIC belum diatur'}
                </span>
            </label>
        `).join('');
    } catch (err) {
        console.error('Gagal memuat preview blast:', err);
    }
}

export function toggleAllBlastCheckboxes(checked) {
    document.querySelectorAll('.blast-chap-cb').forEach(cb => {
        cb.checked = checked;
    });
}

export async function triggerBulkReminderBlast() {
    const mode = document.getElementById('reminderBlastMode')?.value || 'ALL_PENDING';
    const custom_title = (document.getElementById('reminderBlastCustomTitle')?.value || '').trim();
    const custom_message = (document.getElementById('reminderBlastCustomMsg')?.value || '').trim();
    const send_email = !!document.getElementById('reminderBlastSendEmail')?.checked;

    const selected_chapters = Array.from(document.querySelectorAll('.blast-chap-cb:checked')).map(cb => cb.value);
    if (!selected_chapters.length) {
        return alert('Pilih minimal 1 Chapter pada daftar penerima di atas.');
    }

    if (mode === 'CUSTOM_ANNOUNCEMENT' && !custom_message) {
        return alert('Isi pesan pengumuman kustom terlebih dahulu sebelum mengirim.');
    }

    const labelAksi = mode === 'CUSTOM_ANNOUNCEMENT' ? 'pengumuman / pesan kustom' : 'pengingat';
    if (!confirm(`Kirim ${labelAksi} ke ${selected_chapters.length} Chapter terpilih?`)) return;

    try {
        const res = await fetchAPI('/governance/reminders/blast', {
            method: 'POST',
            body: JSON.stringify({ mode, custom_title, custom_message, send_email, selected_chapters })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal mengirim pesan');
        alert(data.message);
        window.loadSecurityAuditLogs?.();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

Object.assign(window, {
    loadReminderBlastPreview,
    toggleAllBlastCheckboxes,
    triggerBulkReminderBlast
});