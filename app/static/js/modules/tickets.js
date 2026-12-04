import { fetchAPI } from './api.js';
import { state, isAdminRole, isNvpRole, isNbodRole } from './auth.js';

let activeTicketId = null;
let ticketQuickFilter = 'ALL'; // ALL | NEEDS_REPLY | Open | In Progress | Resolved | Closed
let ticketSearchKeyword = '';
let cachedTicketsRaw = [];

const TICKET_CATEGORY_GUIDES = {
    'Scoring Dispute': 'Cantumkan kode Standar (misal: EFF-02) atau aspek KPI, skor saat ini, serta tautan/screenshot bukti revisi yang sudah diunggah.',
    'Technical Issue': 'Sertakan screenshot pesan error, nama menu/halaman yang bermasalah, dan jenis perangkat/browser yang digunakan.',
    'KPI / Standard Inquiry': 'Sebutkan nomor/nama Standar atau Aspek KPI yang ingin diklarifikasi agar Evaluator dapat memberikan jawaban spesifik.',
    'Account / Access': 'Sebutkan nama lengkap, email terdaftar, role yang diajukan (PIC / NVP / NBOD), serta nama chapter terkait.',
    'Other': 'Jelaskan keperluan atau pertanyaan Anda secara ringkas dan jelas beserta lampiran pendukung bila ada.'
};

function formatWibDateTime(rawDate, options = {}) {
    if (!rawDate) return '-';
    let str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)) {
        str += 'Z';
    }
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return String(rawDate);

    return d.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        ...options
    });
}

export function updateTicketBadges(count) {
    ['sidebarOpenTicketBadge', 'drawerOpenTicketBadge'].forEach(id => {
        const badge = document.getElementById(id);
        if (badge) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.classList.toggle('hidden', !count || count <= 0);
        }
    });
}

function showTicketPopup(message, type = 'success', title = '') {
    document.getElementById('ticketStatusPopupModal')?.remove();

    const isErr = type === 'error';
    const modal = document.createElement('div');
    modal.id = 'ticketStatusPopupModal';
    modal.className = 'fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4 text-xs">
            <div class="flex items-start gap-3">
                <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isErr ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'
                }">
                    <i class="fa-solid ${isErr ? 'fa-circle-exclamation' : 'fa-circle-check'} text-base"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        isErr ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                    }">
                        ${title || (isErr ? 'Gagal' : 'Berhasil')}
                    </span>
                    <p class="text-slate-700 font-semibold mt-1.5 leading-relaxed">${message}</p>
                </div>
            </div>
            <div class="flex justify-end pt-2 border-t border-slate-100">
                <button type="button" id="btnCloseTicketPopup"
                    class="px-4 py-2 rounded-xl font-extrabold text-white cursor-pointer ${
                        isErr ? 'bg-rose-600 hover:bg-rose-700' : 'bg-jci-blue hover:bg-jci-navy'
                    }">
                    OK
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('btnCloseTicketPopup')?.addEventListener('click', () => modal.remove());
}

function openTicketConfirmModal({ title, badgeText = 'Konfirmasi Tiket', description, confirmText = 'Ya, Lanjutkan', onConfirm, onCancel }) {
    document.getElementById('ticketConfirmActionModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'ticketConfirmActionModal';
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4 text-xs">
            <div>
                <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">${badgeText}</span>
                <h4 class="text-sm font-extrabold text-slate-900 mt-1.5">${title}</h4>
                <p class="text-slate-600 mt-1 leading-relaxed">${description}</p>
            </div>
            <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" id="btnCancelTicketConfirm"
                    class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">
                    Batal
                </button>
                <button type="button" id="btnConfirmTicketConfirm"
                    class="px-4 py-2 rounded-xl bg-jci-blue hover:bg-jci-navy text-white font-extrabold cursor-pointer">
                    ${confirmText}
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('btnCancelTicketConfirm')?.addEventListener('click', () => {
        modal.remove();
        onCancel?.();
    });
    document.getElementById('btnConfirmTicketConfirm')?.addEventListener('click', async () => {
        modal.remove();
        await onConfirm?.();
    });
}

function statusBadgeHtml(status) {
    const map = {
        'Open': 'bg-amber-100 text-amber-800 border-amber-200',
        'In Progress': 'bg-blue-100 text-blue-800 border-blue-200',
        'Resolved': 'bg-emerald-100 text-emerald-800 border-emerald-200',
        'Closed': 'bg-slate-200 text-slate-700 border-slate-300'
    };
    const cls = map[status] || 'bg-slate-100 text-slate-700 border-slate-200';
    return `<span class="px-2 py-0.5 text-[10px] font-extrabold rounded-full border ${cls}">${status}</span>`;
}

function statusSelectStyle(status) {
    const map = {
        'Open': 'bg-amber-50/90 border-amber-300 text-amber-950 focus:ring-amber-400/40',
        'In Progress': 'bg-sky-50/90 border-sky-300 text-sky-950 focus:ring-sky-400/40',
        'Resolved': 'bg-emerald-50/90 border-emerald-300 text-emerald-950 focus:ring-emerald-400/40',
        'Closed': 'bg-slate-100 border-slate-300 text-slate-800 focus:ring-slate-400/40'
    };
    return map[status] || 'bg-white border-slate-200 text-slate-800 focus:ring-jci-blue/30';
}

function renderAttachmentHtml(url) {
    if (!url) return '';
    const isPdf = url.toLowerCase().endsWith('.pdf');
    if (isPdf) {
        return `
            <a href="${url}" target="_blank" class="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold hover:bg-rose-100">
                <i class="fa-solid fa-file-pdf"></i> Lihat Lampiran PDF
            </a>
        `;
    }
    return `
        <div class="mt-2">
            <a href="${url}" target="_blank" title="Klik untuk memperbesar gambar">
                <img src="${url}" alt="Screenshot lampiran" class="max-h-52 rounded-xl border border-slate-200 shadow-2xs hover:opacity-95 transition">
            </a>
        </div>
    `;
}

function buildQuickToolbarHtml() {
    const needsReplyCount = cachedTicketsRaw.filter(t => t.needs_reply).length;
    const pills = [
        { key: 'ALL', label: `Semua (${cachedTicketsRaw.length})` },
        { key: 'NEEDS_REPLY', label: `Perlu Respons (${needsReplyCount})`, highlight: needsReplyCount > 0 },
        { key: 'Open', label: 'Open' },
        { key: 'In Progress', label: 'In Progress' },
        { key: 'Resolved', label: 'Resolved' },
        { key: 'Closed', label: 'Closed' }
    ];

    return `
        <div id="ticketsQuickFilterToolbar" class="mb-3 space-y-2">
            <div class="relative">
                <i class="fa-solid fa-magnifying-glass text-slate-400 text-[11px] absolute left-3 top-1/2 -translate-y-1/2"></i>
                <input type="text" id="ticketKeywordSearchInput" value="${ticketSearchKeyword}"
                    oninput="setTicketSearchKeyword(this.value)"
                    placeholder="Cari kode tiket (TKT-...) atau subjek..."
                    class="w-full pl-8 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-jci-blue">
                ${ticketSearchKeyword ? `
                    <button type="button" onclick="setTicketSearchKeyword('')"
                        class="text-slate-400 hover:text-slate-600 text-xs absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                ` : ''}
            </div>
            <div class="flex items-center gap-1.5 flex-nowrap overflow-x-auto pb-1">
                ${pills.map(p => {
                    const active = ticketQuickFilter === p.key;
                    return `
                        <button type="button" onclick="setTicketQuickFilter('${p.key}')"
                            class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition ${
                                active
                                    ? 'bg-jci-blue text-white shadow-2xs'
                                    : p.highlight
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                            }">${p.label}</button>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

function renderFilteredTicketsList() {
    const listEl = document.getElementById('ticketsListContainer');
    if (!listEl) return;

    const wasFocused = document.activeElement?.id === 'ticketKeywordSearchInput';

    const filtered = cachedTicketsRaw.filter(t => {
        if (ticketQuickFilter === 'NEEDS_REPLY' && !t.needs_reply) return false;
        if (ticketQuickFilter !== 'ALL' && ticketQuickFilter !== 'NEEDS_REPLY') {
            if (String(t.status || '').toLowerCase() !== ticketQuickFilter.toLowerCase()) return false;
        }
        if (ticketSearchKeyword.trim()) {
            const q = ticketSearchKeyword.trim().toLowerCase();
            const matchCode = String(t.ticket_code || '').toLowerCase().includes(q);
            const matchSubj = String(t.subject || '').toLowerCase().includes(q);
            const matchChap = String(t.chapter_name || '').toLowerCase().includes(q);
            if (!matchCode && !matchSubj && !matchChap) return false;
        }
        return true;
    });

    const cardsHtml = filtered.length === 0
        ? `
            <div class="p-8 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200 space-y-2">
                <i class="fa-regular fa-folder-open text-2xl text-slate-300 block"></i>
                <p class="font-bold text-slate-700">${cachedTicketsRaw.length === 0 ? 'Belum ada tiket dibuat.' : 'Tidak ada tiket yang cocok.'}</p>
                <p class="text-[11px] text-slate-400">${cachedTicketsRaw.length === 0 ? 'Seluruh tiket komplain atau pertanyaan akan muncul di sini.' : 'Coba ubah filter status atau kata kunci pencarian.'}</p>
            </div>
        `
        : filtered.map(t => {
            const isSelected = String(t.id) === String(activeTicketId);
            const dateStr = formatWibDateTime(t.updated_at);

            const actionDot = t.needs_reply
                ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                       <span class="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping"></span>
                       ${isAdminRole() ? 'Perlu Respons' : 'Balasan Admin'}
                   </span>`
                : '';

            return `
                <button type="button" onclick="openTicketDetail(${t.id})"
                    class="w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        isSelected ? 'bg-blue-50/70 border-jci-blue shadow-xs' : 'bg-white border-slate-200 hover:bg-slate-50'
                    }">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-extrabold text-jci-blue">${t.ticket_code}</span>
                        <div class="flex items-center gap-1.5">
                            ${actionDot}
                            ${statusBadgeHtml(t.status)}
                        </div>
                    </div>
                    <h4 class="text-xs font-extrabold text-slate-900 mt-1.5 line-clamp-1">${t.subject}</h4>
                    <div class="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-slate-500">
                        <span class="font-semibold"><i class="fa-solid fa-building mr-1 text-slate-400"></i>${t.chapter_name}</span>
                        <span>${t.category} • ${dateStr}</span>
                    </div>
                </button>
            `;
        }).join('');

    listEl.innerHTML = `${buildQuickToolbarHtml()}<div class="space-y-2.5">${cardsHtml}</div>`;

    if (wasFocused) {
        const inp = document.getElementById('ticketKeywordSearchInput');
        if (inp) {
            const len = inp.value.length;
            inp.focus();
            inp.setSelectionRange(len, len);
        }
    }
}

export function setTicketQuickFilter(filterKey) {
    ticketQuickFilter = filterKey || 'ALL';
    renderFilteredTicketsList();
}

export function setTicketSearchKeyword(val) {
    ticketSearchKeyword = val || '';
    renderFilteredTicketsList();
}

export async function loadTicketsTab() {
    const listEl = document.getElementById('ticketsListContainer');
    if (!listEl) return;

    const createBtn = document.getElementById('btnOpenNewTicket');
    const titleEl = document.getElementById('ticketsHeaderTitle');
    const subEl = document.getElementById('ticketsHeaderSubtitle');
    const chapWrap = document.getElementById('ticketChapterFilterWrapper');
    const chapSelect = document.getElementById('ticketChapterFilter');

    if (isAdminRole()) {
        if (createBtn) createBtn.classList.add('hidden');
        if (titleEl) titleEl.textContent = 'National Resolution Desk (All Chapters)';
        if (subEl) subEl.textContent = 'Tinjau, tanggapi, dan selesaikan tiket kendala maupun sanggahan skor dari seluruh Local Chapter.';
        if (chapWrap) chapWrap.classList.remove('hidden');
    } else if (isNbodRole()) {
        if (createBtn) createBtn.classList.add('hidden');
        if (titleEl) titleEl.textContent = 'Support & Resolution — National Overview (Read-Only)';
        if (subEl) subEl.textContent = 'Pantau tiket kendala dan resolusi dari seluruh chapter secara read-only.';
        if (chapWrap) chapWrap.classList.remove('hidden');
    } else if (isNvpRole()) {
        if (createBtn) createBtn.classList.remove('hidden');
        if (titleEl) titleEl.textContent = 'Support & Resolution — Supervised Chapters';
        if (subEl) subEl.textContent = 'Pantau tiket kendala dari chapter binaan Anda atau ajukan pertanyaan ke National Evaluator Desk.';
        if (chapWrap) chapWrap.classList.remove('hidden');
    } else {
        if (createBtn) createBtn.classList.remove('hidden');
        if (titleEl) titleEl.textContent = `Support & Resolution — ${state.currentChapter}`;
        if (subEl) subEl.textContent = 'Ajukan kendala teknis, klarifikasi penilaian Standard/KPI, atau sanggahan skor beserta bukti screenshot.';
        if (chapWrap) chapWrap.classList.add('hidden');
    }

    if ((isAdminRole() || isNvpRole() || isNbodRole()) && chapSelect && chapSelect.options.length <= 1) {
        try {
            const chapRes = await fetchAPI('/chapters');
            if (chapRes && chapRes.ok) {
                const rawChap = await chapRes.json();
                const chapList = Array.isArray(rawChap) ? rawChap : (rawChap.chapters || rawChap.data || []);
                let visibleList = chapList;
                if (isNvpRole() && Array.isArray(state.assignedChapters) && state.assignedChapters.length > 0) {
                    const allowedSet = state.assignedChapters.map(n => n.replace(/^JCI\s+/i, '').trim().toLowerCase());
                    visibleList = chapList.filter(c => allowedSet.includes(c.name.replace(/^JCI\s+/i, '').trim().toLowerCase()));
                }
                const opts = visibleList.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
                chapSelect.innerHTML = `<option value="ALL">Semua Chapter</option>${opts}`;
            }
        } catch (e) {
            console.warn('Gagal memuat filter chapter:', e);
        }
    }

    const chapterFilter = chapSelect?.value || 'ALL';
    const params = new URLSearchParams();
    if ((isAdminRole() || isNvpRole() || isNbodRole()) && chapterFilter !== 'ALL') {
        params.set('chapter_filter', chapterFilter);
    }

    try {
        const res = await fetchAPI(`/tickets?${params.toString()}`);

        if (!res || !res.ok) {
            cachedTicketsRaw = [];
            renderFilteredTicketsList();
            return;
        }

        const raw = await res.json();
        cachedTicketsRaw = Array.isArray(raw) ? raw : [];

        const actionRequiredCount = cachedTicketsRaw.filter(t => t.needs_reply).length;
        updateTicketBadges(actionRequiredCount);

        renderFilteredTicketsList();

        if (activeTicketId) {
            await openTicketDetail(activeTicketId, false);
        }
    } catch (err) {
        cachedTicketsRaw = [];
        renderFilteredTicketsList();
    }
}

export async function openTicketDetail(ticketId, refreshList = true) {
    activeTicketId = ticketId;
    if (refreshList) {
        renderFilteredTicketsList();
    }

    const detailEl = document.getElementById('ticketDetailContainer');
    if (!detailEl) return;

    try {
        const res = await fetchAPI(`/tickets/${ticketId}`);
        if (!res || !res.ok) throw new Error('Gagal memuat detail tiket');
        const t = await res.json();

        const isClosed = t.status === 'Closed';
        const updatedStr = formatWibDateTime(t.updated_at, { year: 'numeric' });

        const timelineItems = Array.isArray(t.status_timeline) ? t.status_timeline : [];
        const timelineHtml = timelineItems.length ? `
            <div class="mt-3 p-3 rounded-xl bg-slate-50/90 border border-slate-200/80">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <i class="fa-solid fa-timeline text-jci-blue"></i> Riwayat Timeline Status (WIB)
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    ${timelineItems.map((item, idx) => {
                        const ts = formatWibDateTime(item.timestamp);
                        return `
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px]" title="${item.note || ''}">
                                <span class="w-1.5 h-1.5 rounded-full ${idx === timelineItems.length - 1 ? 'bg-jci-blue' : 'bg-slate-400'}"></span>
                                <span class="font-extrabold text-slate-800">${item.note || item.status}</span>
                                <span class="text-slate-400">• ${item.actor} (${ts})</span>
                            </div>
                        `;
                    }).join('<i class="fa-solid fa-arrow-right text-[9px] text-slate-300"></i>')}
                </div>
            </div>
        ` : '';

        const messagesHtml = (t.messages || []).map(m => {
            const isAdm = m.sender_role === 'ADMIN';
            const timeStr = formatWibDateTime(m.created_at);
            return `
                <div class="p-3.5 rounded-2xl border ${isAdm ? 'bg-amber-50/70 border-amber-200 ml-4' : 'bg-slate-50 border-slate-200 mr-4'}">
                    <div class="flex items-center justify-between gap-2 text-[11px]">
                        <span class="font-extrabold ${isAdm ? 'text-amber-900' : 'text-slate-800'}">
                            ${m.sender_name}
                            <span class="ml-1 px-1.5 py-0.5 rounded text-[9px] uppercase ${isAdm ? 'bg-amber-200 text-amber-900' : 'bg-slate-200 text-slate-700'}">
                                ${m.sender_role}
                            </span>
                        </span>
                        <span class="text-slate-400">${timeStr}</span>
                    </div>
                    <p class="text-xs text-slate-700 mt-1.5 whitespace-pre-wrap leading-relaxed">${m.message}</p>
                    ${renderAttachmentHtml(m.attachment_url)}
                </div>
            `;
        }).join('');

        const statuses = ['Open', 'In Progress', 'Resolved', 'Closed'];
        const quickStatusSelect = isAdminRole() ? `
            <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 hidden sm:inline">Status:</span>
                <select id="quickTicketStatusSelect" data-prev-status="${t.status}"
                    onchange="handleQuickTicketStatusChange(${t.id}, this.value, this)"
                    class="px-3 py-1.5 border rounded-xl text-xs font-extrabold cursor-pointer transition focus:outline-none focus:ring-2 ${statusSelectStyle(t.status)}">
                    ${statuses.map(s => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s === t.status ? `Status: ${s}` : `Ubah ke ${s}`}</option>`).join('')}
                </select>
            </div>
        ` : (!isNbodRole() && !isClosed && t.status !== 'Resolved' ? `
            <button type="button" onclick="markTicketResolved(${t.id})"
                class="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold rounded-xl text-xs cursor-pointer">
                <i class="fa-solid fa-check-double mr-1"></i> Tandai Selesai (Resolved)
            </button>
        ` : '');

        const replySectionHtml = isClosed ? `
            <div class="pt-3 border-t border-slate-100">
                <div class="p-3.5 rounded-2xl bg-slate-100/90 border border-slate-200 text-xs text-slate-600 flex items-center gap-2.5">
                    <div class="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-lock text-xs"></i>
                    </div>
                    <div>
                        <div class="font-extrabold text-slate-800">Tiket Ditutup (Closed)</div>
                        <p class="text-[11px] text-slate-500 mt-0.5">Diskusi pada tiket ini telah ditutup dan tidak dapat dibalas lagi${isAdminRole() ? ' kecuali statusnya dibuka kembali dari menu status di atas.' : '.'}</p>
                    </div>
                </div>
            </div>
        ` : isNbodRole() ? `
            <div class="pt-3 border-t border-slate-100">
                <div class="p-3 rounded-xl bg-sky-50 border border-sky-200/80 text-[11px] text-sky-900 font-semibold">
                    <i class="fa-solid fa-eye mr-1"></i> Mode Pantauan Read-Only NBOD.
                </div>
            </div>
        ` : `
            <form onsubmit="handleReplyTicketSubmit(event, ${t.id})" class="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                <textarea id="ticketReplyInput" rows="2" required placeholder="Tulis balasan atau klarifikasi..."
                    class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"></textarea>
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <input type="file" id="ticketReplyAttachment" accept="image/png,image/jpeg,image/webp,application/pdf"
                        class="text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-slate-100 file:text-slate-700">
                    <button type="submit" id="btnSendTicketReply"
                        class="px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-extrabold rounded-xl shadow-xs cursor-pointer">
                        <i class="fa-solid fa-reply mr-1"></i> Kirim Balasan
                    </button>
                </div>
            </form>
        `;

        detailEl.innerHTML = `
            <div>
                <div class="pb-3 border-b border-slate-100 flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-xs font-extrabold text-jci-blue">${t.ticket_code}</span>
                            ${statusBadgeHtml(t.status)}
                            <span class="text-[11px] font-bold text-slate-500">• ${t.chapter_name}</span>
                            <span class="text-[10px] text-slate-400">• Update: ${updatedStr} WIB</span>
                        </div>
                        <h3 class="text-sm font-extrabold text-slate-900 mt-1">${t.subject}</h3>
                    </div>
                    ${quickStatusSelect}
                </div>

                ${timelineHtml}

                <div class="my-4 space-y-3 max-h-[340px] overflow-y-auto pr-1">
                    ${messagesHtml}
                </div>
            </div>

            ${replySectionHtml}
        `;
    } catch (err) {
        detailEl.innerHTML = `<div class="p-4 text-xs text-rose-600">${err.message}</div>`;
    }
}

export async function handleQuickTicketStatusChange(ticketId, newStatus, selectEl = null) {
    const prevStatus = selectEl?.getAttribute('data-prev-status') || 'Open';
    if (!newStatus || newStatus === prevStatus) return;

    const executeStatusPut = async () => {
        try {
            const res = await fetchAPI(`/tickets/${ticketId}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: newStatus })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Gagal memperbarui status tiket');

            if (selectEl) selectEl.setAttribute('data-prev-status', newStatus);
            await loadTicketsTab();
            showTicketPopup(
                data.message || `Status tiket berhasil diubah menjadi ${newStatus}.`,
                'success',
                'Status Tiket Diperbarui'
            );
        } catch (err) {
            if (selectEl) selectEl.value = prevStatus;
            showTicketPopup(
                err.message || 'Gagal mengubah status tiket.',
                'error',
                'Gagal Mengubah Status'
            );
        }
    };

    if (newStatus === 'Closed') {
        openTicketConfirmModal({
            title: 'Tutup Tiket (Closed)?',
            badgeText: 'Konfirmasi Penutupan Tiket',
            description: 'Tiket yang diubah menjadi <strong>Closed</strong> akan ditutup dan <strong>tidak dapat dibalas lagi</strong>.',
            confirmText: 'Ya, Tutup Tiket',
            onConfirm: executeStatusPut,
            onCancel: () => {
                if (selectEl) selectEl.value = prevStatus;
            }
        });
    } else if (newStatus === 'Resolved') {
        openTicketConfirmModal({
            title: 'Ubah Status ke "Resolved"?',
            badgeText: 'Konfirmasi Status',
            description: 'Pastikan kendala pada tiket ini sudah selesai ditangani sebelum mengubah status menjadi <strong>Resolved</strong>.',
            confirmText: 'Ya, Set Resolved',
            onConfirm: executeStatusPut,
            onCancel: () => {
                if (selectEl) selectEl.value = prevStatus;
            }
        });
    } else {
        await executeStatusPut();
    }
}

export function updateNewTicketCategoryHint() {
    const sel = document.getElementById('tktCategory');
    if (!sel) return;
    let hintBox = document.getElementById('tktCategoryHintBox');
    if (!hintBox) {
        hintBox = document.createElement('div');
        hintBox.id = 'tktCategoryHintBox';
        hintBox.className = 'p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 leading-relaxed mt-2';
        sel.closest('div')?.parentElement?.insertAdjacentElement('afterend', hintBox);
    }
    const msg = TICKET_CATEGORY_GUIDES[sel.value] || TICKET_CATEGORY_GUIDES['Other'];
    hintBox.innerHTML = `<i class="fa-solid fa-circle-info text-sky-600 mr-1"></i> <strong>Tips Tiket:</strong> ${msg}`;
}

export function openNewTicketModal() {
    const modal = document.getElementById('newTicketModal');
    if (modal) {
        modal.classList.remove('hidden');
        const sel = document.getElementById('tktCategory');
        if (sel) sel.onchange = updateNewTicketCategoryHint;
        updateNewTicketCategoryHint();
    }
}

export function closeNewTicketModal() {
    const modal = document.getElementById('newTicketModal');
    if (modal) modal.classList.add('hidden');
}

export async function handleCreateTicketSubmit(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btnSubmitNewTicket');
    const formData = new FormData();
    formData.append('chapter_name', state.currentChapter || 'Jakarta');
    formData.append('category', document.getElementById('tktCategory').value);
    formData.append('priority', document.getElementById('tktPriority').value);
    formData.append('subject', document.getElementById('tktSubject').value.trim());
    formData.append('message', document.getElementById('tktMessage').value.trim());
    formData.append('sender_email', state.currentUserEmail || '');

    const fileInput = document.getElementById('tktAttachment');
    if (fileInput?.files?.[0]) {
        formData.append('attachment', fileInput.files[0]);
    }

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...';
    }

    try {
        const res = await fetchAPI('/tickets', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal membuat tiket');

        document.getElementById('tktSubject').value = '';
        document.getElementById('tktMessage').value = '';
        if (fileInput) fileInput.value = '';
        closeNewTicketModal();
        activeTicketId = data.ticket_id;
        await loadTicketsTab();
        showTicketPopup(data.message || 'Tiket berhasil dibuat!', 'success', 'Tiket Terkirim');
    } catch (err) {
        showTicketPopup(err.message || 'Gagal membuat tiket.', 'error', 'Gagal Membuat Tiket');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-paper-plane mr-1"></i> Kirim Tiket & Notifikasi Admin';
        }
    }
}

export async function handleReplyTicketSubmit(e, ticketId) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btnSendTicketReply');
    const msgVal = document.getElementById('ticketReplyInput')?.value.trim();
    if (!msgVal) return;

    const formData = new FormData();
    formData.append('message', msgVal);
    formData.append('sender_email', state.currentUserEmail || '');

    const fileInput = document.getElementById('ticketReplyAttachment');
    if (fileInput?.files?.[0]) {
        formData.append('attachment', fileInput.files[0]);
    }

    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Mengirim...';
    }

    try {
        const res = await fetchAPI(`/tickets/${ticketId}/reply`, { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal mengirim balasan');

        await loadTicketsTab();
        showTicketPopup(
            data.message || 'Balasan berhasil dikirim!',
            'success',
            'Balasan Terkirim'
        );
    } catch (err) {
        showTicketPopup(err.message || 'Gagal mengirim balasan.', 'error', 'Gagal Mengirim Balasan');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-reply mr-1"></i> Kirim Balasan';
        }
    }
}

export async function markTicketResolved(ticketId) {
    openTicketConfirmModal({
        title: 'Tandai Tiket Selesai (Resolved)?',
        badgeText: 'Konfirmasi Penyelesaian',
        description: 'Apakah kendala pada tiket ini sudah selesai ditangani dan dapat ditandai sebagai <strong>Resolved</strong>?',
        confirmText: 'Ya, Tandai Resolved',
        onConfirm: async () => {
            try {
                const res = await fetchAPI(`/tickets/${ticketId}/status`, {
                    method: 'PUT',
                    body: JSON.stringify({ status: 'Resolved' })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Gagal memperbarui status');

                await loadTicketsTab();
                showTicketPopup(
                    data.message || 'Tiket berhasil ditandai sebagai Resolved.',
                    'success',
                    'Tiket Resolved'
                );
            } catch (err) {
                showTicketPopup(err.message || 'Gagal memperbarui status.', 'error', 'Gagal');
            }
        }
    });
}

Object.assign(window, {
    loadTicketsTab,
    openTicketDetail,
    setTicketQuickFilter,
    setTicketSearchKeyword,
    updateNewTicketCategoryHint,
    handleQuickTicketStatusChange,
    openNewTicketModal,
    closeNewTicketModal,
    handleCreateTicketSubmit,
    handleReplyTicketSubmit,
    markTicketResolved,
    updateTicketBadges
});