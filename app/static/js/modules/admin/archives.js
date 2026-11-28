import { fetchAPI } from '../api.js';
import { state } from '../auth.js';
import { adminStore } from './store.js';

export async function loadAnnualArchives(requestedChapterName) {
    const container = document.getElementById('archiveListContainer');
    if (!container) return;

    const roleStr = state.currentRole || localStorage.getItem('jci_role') || 'CHAPTER_PIC';
    const isUserAdmin = (roleStr === 'ADMIN' || roleStr === 'UserRole.ADMIN');
    const myChapter = state.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta';

    const targetChapter = isUserAdmin ? (requestedChapterName || myChapter) : myChapter;

    const badgeEl = document.getElementById('archiveActiveChapterBadge');
    if (badgeEl) {
        badgeEl.textContent = isUserAdmin ? `Viewing: ${targetChapter}` : `Khusus Chapter: ${myChapter}`;
    }

    const adminControls = document.getElementById('adminArchiveControls');
    const archiveSelect = document.getElementById('archiveChapterSelect');
    if (adminControls) {
        if (isUserAdmin) {
            adminControls.classList.remove('hidden');
            if (archiveSelect && adminStore.chapters.length > 0 && archiveSelect.options.length <= 1) {
                archiveSelect.innerHTML = adminStore.chapters.map(c => `
                    <option value="${c.name}" ${c.name === targetChapter ? 'selected' : ''}>${c.name}</option>
                `).join('');
            } else if (archiveSelect) {
                archiveSelect.value = targetChapter;
            }
        } else {
            adminControls.classList.add('hidden');
        }
    }

    try {
        let res = await fetchAPI(`/admin/archives/${encodeURIComponent(targetChapter)}`);
        if (!res || !res.ok) {
            res = await fetchAPI(`/archives/${encodeURIComponent(targetChapter)}`);
        }

        if (!res || !res.ok) {
            const errData = res ? await res.json().catch(() => ({})) : {};
            container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">${errData.detail || `Belum ada arsip tahunan untuk ${targetChapter}.`}</div>`;
            return;
        }

        const data = await res.json();
        adminStore.archives = Array.isArray(data) ? data : [];

        if (adminStore.archives.length === 0) {
            container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">Belum ada arsip tahunan yang difinalisasi untuk <strong>${targetChapter}</strong>.</div>`;
            return;
        }

        container.innerHTML = adminStore.archives.map((a, idx) => {
            const details = a.breakdown_json || {};
            const picInfo = details.pic_info || {};
            const subsList = Array.isArray(details.submissions) ? details.submissions : [];
            const kpiInfo = details.kpi || null;

            const picLabel = (picInfo.pic_names && picInfo.pic_names.length > 0)
                ? picInfo.pic_names.join(', ')
                : (picInfo.pic_email && picInfo.pic_email !== '-' ? picInfo.pic_email : 'PIC Periode ' + a.year);

            const subsRowsHtml = subsList.length > 0
                ? subsList.map(s => `
                    <div class="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 text-xs">
                        <div>
                            <span class="font-bold text-jci-blue">[${s.standard_id}]</span>
                            <span class="font-semibold text-slate-800 ml-1">${s.title}</span>
                            <p class="text-[11px] text-slate-500 mt-0.5">${s.description || '-'}</p>
                            ${s.url ? `<a href="${s.url}" target="_blank" class="text-[11px] text-blue-600 hover:underline font-bold inline-flex items-center gap-1 mt-1"><i class="fa-solid fa-link"></i> Bukti Dokumen (${a.year})</a>` : ''}
                        </div>
                        <div class="text-right whitespace-nowrap ml-3">
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${s.status}</span>
                            <div class="font-extrabold text-emerald-700 mt-1">${s.score_earned || 0} pts</div>
                        </div>
                    </div>
                `).join('')
                : `<p class="text-xs text-slate-400 italic">Tidak ada rekaman detail dokumen submission pada arsip tahun ini.</p>`;

            const kpiSummaryHtml = kpiInfo
                ? `
                    <div class="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl flex items-center justify-between">
                        <div>
                            <span class="text-[10px] font-bold uppercase text-emerald-700">Arsip KPI Self-Assessment (${a.year})</span>
                            <p class="text-xs text-slate-600 mt-0.5">Status Akhir: <strong>${kpiInfo.status || '-'}</strong></p>
                            ${kpiInfo.evaluator_feedback ? `<p class="text-[11px] text-slate-500 mt-0.5">Catatan Evaluator: ${kpiInfo.evaluator_feedback}</p>` : ''}
                        </div>
                        <div class="text-right">
                            <span class="text-sm font-black text-emerald-700">${kpiInfo.evaluator_score || 0} pts</span>
                        </div>
                    </div>
                `
                : '';

            return `
                <div class="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
                    <div class="p-4 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <div class="flex items-center gap-2">
                                <span class="px-2.5 py-0.5 rounded-md bg-jci-blue text-white text-xs font-extrabold">Arsip Tahun ${a.year}</span>
                                <h4 class="font-extrabold text-slate-900 text-sm">${a.chapter_name}</h4>
                            </div>
                            <p class="text-xs text-slate-500 mt-1">
                                <i class="fa-solid fa-user-check mr-1 text-slate-400"></i> <strong>PIC (${a.year}):</strong> ${picLabel} 
                                • <strong>NVP:</strong> ${picInfo.nvp_name || '-'}
                                • <strong>Band:</strong> ${a.efficiency_band}
                            </p>
                        </div>
                        <div class="flex items-center gap-4">
                            <div class="text-right">
                                <span class="text-xs font-bold text-amber-600 block"><i class="fa-solid fa-star"></i> ${a.qualified_stars} / 5 Stars</span>
                                <span class="text-sm font-black text-slate-900">${a.total_score} pts (Star)</span>
                            </div>
                            <button type="button" onclick="toggleArchiveDetailPanel(${idx})" class="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-bold text-slate-700 transition cursor-pointer">
                                <i class="fa-solid fa-folder-open mr-1 text-jci-blue"></i> Lihat Rincian Arsip
                            </button>
                        </div>
                    </div>

                    <div id="archive-detail-panel-${idx}" class="hidden p-4 border-t border-slate-200 space-y-3 bg-slate-50/40">
                        ${kpiSummaryHtml}
                        <div>
                            <h5 class="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">
                                Daftar Bukti Submission 5-Star (${subsList.length} Dokumen)
                            </h5>
                            <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
                                ${subsRowsHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.warn("Notice: Archives tidak ditemukan / kosong:", err);
        container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border">Belum ada arsip tahunan.</div>`;
    }
}

export function toggleArchiveDetailPanel(idx) {
    const panel = document.getElementById(`archive-detail-panel-${idx}`);
    if (panel) panel.classList.toggle('hidden');
}

export async function handleFinalizeAnnualArchive(yearToArchive = 2026) {
    const inputYear = prompt("Masukkan Tahun Siklus yang akan DIFINALISASI & DIARSIPKAN:", String(yearToArchive));
    if (!inputYear) return;

    const yearNum = parseInt(inputYear, 10);
    if (isNaN(yearNum) || yearNum < 2020 || yearNum > 2100) {
        return alert("Tahun tidak valid!");
    }

    const confirmMsg = `PERINGATAN FINALISASI TAHUN ${yearNum}:\n\n` +
        `1. Seluruh skor & bukti submission (5-Star & KPI) tahun ${yearNum} dari semua Chapter akan disimpan ke Arsip Tahunan.\n` +
        `2. Lembar kerja aktif akan dikosongkan untuk siklus tahun ${yearNum + 1}.\n` +
        `3. Akun PIC periode ${yearNum} akan di-reset agar PIC baru tahun ${yearNum + 1} dapat didaftarkan.\n\n` +
        `Lanjutkan finalisasi & arsip tahun ${yearNum}?`;

    if (!confirm(confirmMsg)) return;

    try {
        const res = await fetchAPI(`/admin/archive-year/${yearNum}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reset_pic_accounts: true })
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal memfinalisasi arsip tahunan");

        alert(result.message || `Tahun ${yearNum} berhasil diarsipkan!`);
        await loadAnnualArchives();
        if (typeof window.loadData === 'function') await window.loadData();
    } catch (err) {
        alert("Gagal memfinalisasi tahun: " + err.message);
    }
}