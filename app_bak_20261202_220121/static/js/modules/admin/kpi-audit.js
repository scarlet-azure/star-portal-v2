import { fetchAPI } from '../api.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export async function loadAdminKpiSubmissions() {
    try {
        const res = await fetchAPI('/kpi/admin/submissions');
        if (!res || !res.ok) return;

        const data = await res.json();
        adminStore.kpiSubmissions = Array.isArray(data) ? data : [];

        const container = document.getElementById('evaluatorKpiSubmissionsList');
        if (!container) return;

        if (adminStore.kpiSubmissions.length === 0) {
            container.innerHTML = `
                <div class="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
                    <div class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-lg">
                        <i class="fa-solid fa-clipboard-question"></i>
                    </div>
                    <h4 class="font-extrabold text-slate-800 text-sm">Belum Ada Pengajuan KPI</h4>
                    <p class="text-xs text-slate-500">Belum ada pengajuan KPI Self-Assessment dari chapter yang masuk ke sistem.</p>
                </div>
            `;
            return;
        }

        const headerActionsHtml = `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm mb-4">
                <div>
                    <h3 class="font-extrabold text-slate-900 text-sm">Daftar Pengajuan KPI Chapter</h3>
                    <p class="text-xs text-slate-500">Kelola dan lakukan audit penilaian mandiri KPI dari berbagai chapter.</p>
                </div>
                <div class="flex items-center gap-3">
                    <span class="text-xs font-bold bg-blue-50 text-jci-blue px-3 py-1.5 rounded-xl border border-blue-100">Total: ${adminStore.kpiSubmissions.length} Chapter</span>
                    <button type="button" onclick="exportKpiSubmissionsCsv()" class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition inline-flex items-center gap-1.5 shadow-xs cursor-pointer">
                        <i class="fa-solid fa-file-csv text-emerald-400"></i> Export CSV / Excel
                    </button>
                </div>
            </div>
        `;

        const cardsHtml = adminStore.kpiSubmissions.map(sub => {
            let statusBadgeClass = 'bg-slate-100 text-slate-700 border border-slate-300';
            if (sub.status === 'OK / Approved') statusBadgeClass = 'bg-emerald-100 text-emerald-800 border border-emerald-300';
            else if (sub.status === 'Needs Clarification') statusBadgeClass = 'bg-amber-100 text-amber-800 border border-amber-300';
            else if (sub.status === 'Rejected') statusBadgeClass = 'bg-rose-100 text-rose-800 border border-rose-300';
            else if (sub.status === 'Submitted') statusBadgeClass = 'bg-sky-100 text-sky-800 border border-sky-300';

            const submittedDate = sub.submitted_at
                ? new Date(sub.submitted_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : '-';

            return `
                <div class="bg-white p-5 border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div class="space-y-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="font-extrabold text-slate-900 text-sm">${sub.chapter_name}</span>
                            <span class="px-3 py-1 rounded-full text-[10px] font-bold ${statusBadgeClass}"><i class="fa-solid fa-circle text-[6px] mr-1"></i>${sub.status}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            <span><i class="fa-solid fa-calendar mr-1"></i> Tahun: <strong>${sub.year || 2026}</strong></span>
                            <span>•</span>
                            <span><i class="fa-solid fa-clock-rotate-left mr-1"></i> Diperbarui: ${submittedDate}</span>
                        </div>
                        ${sub.evaluator_feedback ? `
                            <div class="text-xs text-slate-700 bg-slate-50 border border-slate-200 p-2.5 rounded-xl mt-2">
                                <span class="font-bold block text-slate-900 mb-0.5"><i class="fa-solid fa-comment-dots text-jci-blue mr-1"></i> Catatan Evaluator:</span>
                                ${sub.evaluator_feedback}
                            </div>
                        ` : ''}
                    </div>

                    <div class="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0">
                        <div class="text-left md:text-right">
                            <span class="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Nilai Evaluator</span>
                            <span class="text-lg font-black text-emerald-700">${sub.evaluator_score || 0} pts</span>
                        </div>
                        <button type="button" onclick="openKpiAuditModal(${sub.id})" class="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition flex items-center gap-2 shadow-xs cursor-pointer">
                            <i class="fa-solid fa-clipboard-check"></i> Audit KPI
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = headerActionsHtml + `<div class="space-y-3">${cardsHtml}</div>`;
    } catch (err) {
        console.error("Gagal memuat data KPI Submissions:", err);
    }
}

function calculateItemScore(field, rawData) {
    const maxPts = field.max_score ?? 25;
    const scoringMode = field.scoring_mode || 'sum';
    const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
        ? field.sub_inputs
        : [{
            id: 'part_1',
            type: field.type || 'text',
            options: field.options || [],
            score_per_item: field.score_per_item || 0,
            checkbox_score: field.max_score || 0,
            file_score: field.file_score || 0
        }];

    let fieldScore = 0;
    let selectMultiplierScore = null;
    let dynamicListCount = 0;

    subInputs.forEach((si, idx) => {
        const subKey = subInputs.length === 1 ? field.key : `${field.key}__${si.id || `part_${idx + 1}`}`;
        const val = rawData[subKey] !== undefined ? rawData[subKey] : (idx === 0 ? rawData[field.key] : undefined);

        if (val === undefined || val === null || val === '' || val === '-') return;

        if (si.type === 'select' && Array.isArray(si.options)) {
            const found = si.options.find(o => String(o.label) === String(val));
            const s = found ? parseInt(found.score || 0, 10) : 0;
            if (selectMultiplierScore === null) selectMultiplierScore = s;
            fieldScore += s;
        } else if (si.type === 'paired_list' && Array.isArray(val)) {
            val.forEach(rowObj => {
                if (rowObj && (rowObj.text || rowObj.option)) {
                    const found = (si.options || []).find(o => String(o.label) === String(rowObj.option));
                    if (found) fieldScore += parseInt(found.score || 0, 10);
                }
            });
        } else if (si.type === 'paired_text_select' && val && typeof val === 'object') {
            if (val.text || val.option) {
                const found = (si.options || []).find(o => String(o.label) === String(val.option));
                if (found) fieldScore += parseInt(found.score || 0, 10);
            }
        } else if (si.type === 'dynamic_list') {
            const arr = Array.isArray(val) ? val.filter(Boolean) : [];
            dynamicListCount += arr.length;
            const perItem = parseInt(si.score_per_item || 0, 10);
            fieldScore += arr.length * perItem;
        } else if (si.type === 'checkbox') {
            if (val === true || val === 'true' || val === '1' || val === 'Sudah / Ya') {
                fieldScore += parseInt(si.checkbox_score || 0, 10);
            }
        } else if (si.type === 'file') {
            if (val) fieldScore += parseInt(si.file_score || 0, 10);
        } else if (si.type === 'number') {
            const num = parseInt(val, 10);
            if (!isNaN(num)) fieldScore += num;
        }
    });

    if (scoringMode === 'multiply_select_list' && selectMultiplierScore !== null) {
        fieldScore = selectMultiplierScore * dynamicListCount;
    }

    return Math.min(fieldScore, maxPts);
}

export async function openKpiAuditModal(subId) {
    const sub = adminStore.kpiSubmissions.find(s => s.id === subId);
    if (!sub) return alert("Data pengajuan tidak ditemukan!");

    if (document.getElementById('kpiAuditSubId')) document.getElementById('kpiAuditSubId').value = sub.id;
    if (document.getElementById('kpiAuditChapterSubtitle')) document.getElementById('kpiAuditChapterSubtitle').textContent = `Chapter: ${sub.chapter_name} (Tahun ${sub.year || 2026})`;
    if (document.getElementById('kpiAuditStatus')) document.getElementById('kpiAuditStatus').value = sub.status || 'OK / Approved';
    if (document.getElementById('kpiAuditFeedback')) document.getElementById('kpiAuditFeedback').value = sub.evaluator_feedback || '';

    const summaryContainer = document.getElementById('kpiAuditSummaryContainer');
    const tabsHeaderContainer = document.getElementById('kpiAuditTabsHeader');
    if (!summaryContainer || !tabsHeaderContainer) return;

    if (!Array.isArray(adminStore.kpiSchema) || adminStore.kpiSchema.length === 0) {
        try {
            const res = await fetchAPI('/kpi/schema');
            if (res && res.ok) adminStore.kpiSchema = await res.json();
        } catch (e) {
            console.error("Gagal load schema:", e);
        }
    }

    const schema = adminStore.kpiSchema || [];
    if (schema.length === 0) {
        summaryContainer.innerHTML = `<div class="p-8 text-center text-xs text-slate-400">Belum ada skema tab KPI terdaftar di sistem.</div>`;
        safeOpenModal('kpiAuditModal');
        return;
    }

    let rawData = sub.form_data || sub.membership_data || {};
    if (typeof rawData === 'string') {
        try { rawData = JSON.parse(rawData); } catch (e) { rawData = {}; }
    }

    // Render tombol tab aspek ke elemen terpisah (tabsHeaderContainer)
    tabsHeaderContainer.innerHTML = schema.map((tab, idx) => `
        <button type="button" onclick="switchKpiAuditTab('audit_tab_${idx}')" id="kpi-audit-btn-audit_tab_${idx}"
            class="kpi-audit-tab-btn px-3.5 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${idx === 0 ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            ${tab.title || `Aspect #${idx + 1}`}
        </button>
    `).join('');

    // Render isi konten kriteria
    const tabsContentHtml = schema.map((tab, idx) => {
        const fields = tab.fields || [];
        const fieldsHtml = fields.length > 0 ? fields.map(field => {
            const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
                ? field.sub_inputs
                : [{ id: 'part_1', type: field.type || 'text', label: '', options: field.options || [], score_per_item: field.score_per_item || 0 }];

            const answersHtml = subInputs.map((si, sIdx) => {
                const subKey = subInputs.length === 1 ? field.key : `${field.key}__${si.id || `part_${sIdx + 1}`}`;
                const val = rawData[subKey] !== undefined ? rawData[subKey] : (sIdx === 0 ? rawData[field.key] : undefined);
                const labelPrefix = si.label ? `<span class="text-[10px] font-bold text-slate-500 block mb-0.5">${si.label}:</span>` : '';

                if (si.type === 'paired_list' && Array.isArray(val)) {
                    const rows = val.filter(r => r && (r.text || r.option)).map((r, rIdx) => `
                        <li class="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
                            <span class="font-semibold text-slate-800">${rIdx + 1}. ${r.text || '-'}</span>
                            <span class="px-2 py-0.5 bg-blue-50 text-jci-blue rounded-md font-bold text-[10px] border border-blue-100">${r.option || 'Tanpa Opsi'}</span>
                        </li>
                    `).join('');
                    return `<div class="mb-2">${labelPrefix}${rows ? `<ul class="space-y-1.5 mt-1">${rows}</ul>` : '<span class="text-slate-400 italic">Kosong</span>'}</div>`;
                } else if (si.type === 'paired_text_select' && val && typeof val === 'object') {
                    return `<div class="mb-2">${labelPrefix}<div class="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200 mt-1 text-xs"><span class="font-semibold text-slate-800">${val.text || '-'}</span><span class="px-2 py-0.5 bg-blue-50 text-jci-blue rounded-md font-bold text-[10px]">${val.option || '-'}</span></div></div>`;
                } else if (Array.isArray(val)) {
                    const listItems = val.filter(Boolean).map(v => `<li class="py-0.5">${v}</li>`).join('');
                    return `<div class="mb-2">${labelPrefix}${listItems ? `<ul class="list-disc pl-4 font-semibold text-slate-800 text-xs space-y-1">${listItems}</ul>` : '<span class="text-slate-400 italic">Kosong</span>'}</div>`;
                } else if (si.type === 'file' && val) {
                    return `<div class="mb-2">${labelPrefix}<a href="${val}" target="_blank" class="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl font-bold text-xs hover:underline"><i class="fa-solid fa-file-arrow-down"></i> Lihat Lampiran Berkas/Foto</a></div>`;
                } else if (si.type === 'checkbox') {
                    const checked = (val === true || val === 'true' || val === 'Sudah / Ya');
                    return `<div class="mb-2">${labelPrefix}<span class="font-bold text-xs ${checked ? 'text-emerald-700' : 'text-slate-400'}"><i class="fa-solid ${checked ? 'fa-square-check' : 'fa-square'} mr-1.5 text-sm"></i>${checked ? 'Ya / Selesai' : 'Tidak Dicentang'}</span></div>`;
                } else {
                    return `<div class="mb-2">${labelPrefix}<span class="font-semibold text-slate-800 text-xs">${val || '-'}</span></div>`;
                }
            }).join('');

            const rawLinks = rawData[`${field.key}_evidence`];
            const rawFiles = rawData[`${field.key}_evidence_files`] || [];
            const linksArr = Array.isArray(rawLinks) ? rawLinks.filter(Boolean) : (rawLinks ? [rawLinks] : []);
            const filesArr = Array.isArray(rawFiles) ? rawFiles.filter(Boolean) : [];

            let evidenceHtml = '';
            if (linksArr.length > 0 || filesArr.length > 0) {
                const linksBadges = linksArr.map((u, i) => {
                    const clean = String(u).startsWith('http') ? u : `https://${u}`;
                    return `<a href="${clean}" target="_blank" class="inline-flex items-center gap-1 px-3 py-1 bg-blue-50 text-jci-blue border border-blue-200 rounded-xl font-bold text-xs hover:underline"><i class="fa-solid fa-link"></i> Link ${i + 1}</a>`;
                }).join(' ');

                const filesBadges = filesArr.map((fUrl, i) => {
                    const fName = String(fUrl).split('/').pop().replace(/^\d+_/, '');
                    return `<a href="${fUrl}" target="_blank" class="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs hover:underline"><i class="fa-solid fa-file-arrow-down"></i> Berkas ${i + 1}: ${fName}</a>`;
                }).join(' ');

                evidenceHtml = `
                    <div class="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                        <span class="text-[11px] font-bold text-slate-500 uppercase mr-1">Bukti Pendukung:</span>
                        ${linksBadges} ${filesBadges}
                    </div>
                `;
            }

            const itemScore = calculateItemScore(field, rawData);

            return `
                <div class="bg-white p-4 border border-slate-200 rounded-2xl shadow-2xs space-y-3">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <span class="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">${field.key}</span>
                            <h6 class="text-xs font-bold text-slate-900 mt-1.5">${field.label}</h6>
                        </div>
                        <span class="text-[10px] font-extrabold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg border border-blue-100 shrink-0">
                            Max: ${field.max_score || 25} pts
                        </span>
                    </div>
                    <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-2">
                        ${answersHtml}
                        ${evidenceHtml}
                    </div>
                    <div class="flex items-center justify-between pt-2 border-t border-slate-100">
                        <label class="text-[11px] font-bold text-slate-700 uppercase tracking-wide">Poin Diberikan (Audit):</label>
                        <input type="number" name="score_${field.key}" data-max="${field.max_score || 25}" value="${itemScore}" onchange="recalculateTotalKpiAuditScore()" class="kpi-item-score-input w-32 bg-emerald-50/60 border border-emerald-300 rounded-xl px-3 py-1.5 text-xs font-black text-emerald-800 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500/30">
                    </div>
                </div>
            `;
        }).join('') : `<div class="p-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-2xl border border-slate-200">Belum ada kriteria di tab ini.</div>`;

        return `<div id="kpi-audit-panel-audit_tab_${idx}" class="kpi-audit-tab-panel space-y-3 ${idx === 0 ? '' : 'hidden'}">${fieldsHtml}</div>`;
    }).join('');

    summaryContainer.innerHTML = tabsContentHtml;

    recalculateTotalKpiAuditScore();
    safeOpenModal('kpiAuditModal');
}

export function recalculateTotalKpiAuditScore() {
    let total = 0;
    document.querySelectorAll('.kpi-item-score-input').forEach(input => {
        const max = parseInt(input.getAttribute('data-max') || 25, 10);
        let val = parseInt(input.value || 0, 10);
        
        // Validasi: Jika nilai kosong atau negatif, set ke 0
        if (isNaN(val) || val < 0) {
            val = 0;
        }
        
        // Validasi: Jika nilai melebihi max, batasi otomatis ke nilai max
        if (val > max) {
            val = max;
            input.value = max; // Memaksa nilai di input kembali ke batas max
        }
        
        total += val;
    });

    const scoreEl = document.getElementById('kpiAuditScore');
    if (scoreEl) scoreEl.value = total;
}

export function switchKpiAuditTab(tabKey) {
    document.querySelectorAll('.kpi-audit-tab-panel').forEach(panel => panel.classList.add('hidden'));
    document.querySelectorAll('.kpi-audit-tab-btn').forEach(btn => {
        btn.classList.remove('bg-emerald-600', 'text-white', 'shadow-xs');
        btn.classList.add('bg-slate-100', 'text-slate-600', 'hover:bg-slate-200');
    });

    const activePanel = document.getElementById(`kpi-audit-panel-${tabKey}`);
    const activeBtn = document.getElementById(`kpi-audit-btn-${tabKey}`);

    if (activePanel) activePanel.classList.remove('hidden');
    if (activeBtn) {
        activeBtn.classList.add('bg-emerald-600', 'text-white', 'shadow-xs');
        activeBtn.classList.remove('bg-slate-100', 'text-slate-600', 'hover:bg-slate-200');
    }
}

export function closeKpiAuditModal() {
    safeCloseModal('kpiAuditModal');
}

export async function handleKpiAuditSubmit(e) {
    if (e) e.preventDefault();
    const subId = document.getElementById('kpiAuditSubId').value;
    const score = parseInt(document.getElementById('kpiAuditScore').value || 0, 10);
    const status = document.getElementById('kpiAuditStatus').value;
    const feedback = document.getElementById('kpiAuditFeedback').value.trim();

    try {
        const res = await fetchAPI(`/kpi/admin/${subId}/review`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                evaluator_score: score,
                status: status,
                evaluator_feedback: feedback
            })
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal menyimpan evaluasi");

        alert("Hasil audit KPI berhasil disimpan!");
        closeKpiAuditModal();
        await loadAdminKpiSubmissions();
    } catch (err) {
        alert("Error: " + err.message);
    }
}

export function exportKpiSubmissionsCsv() {
    const subs = adminStore.kpiSubmissions || [];
    if (subs.length === 0) return alert("Belum ada data pengajuan KPI untuk diekspor.");

    const headers = ['Chapter Name', 'Year', 'Status', 'Evaluator Score', 'Submitted At', 'Feedback'];
    const rows = subs.map(s => [
        `"${(s.chapter_name || '').replace(/"/g, '""')}"`,
        s.year || 2026,
        `"${(s.status || '').replace(/"/g, '""')}"`,
        s.evaluator_score || 0,
        `"${s.submitted_at || ''}"`,
        `"${(s.evaluator_feedback || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_KPI_Chapters_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

window.loadAdminKpiSubmissions = loadAdminKpiSubmissions;
window.openKpiAuditModal = openKpiAuditModal;
window.recalculateTotalKpiAuditScore = recalculateTotalKpiAuditScore;
window.switchKpiAuditTab = switchKpiAuditTab;
window.closeKpiAuditModal = closeKpiAuditModal;
window.handleKpiAuditSubmit = handleKpiAuditSubmit;
window.exportKpiSubmissionsCsv = exportKpiSubmissionsCsv;